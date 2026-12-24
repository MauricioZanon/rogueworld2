import { DatosLocacion, DatosVariante } from '../../datos/esquemas/locaciones';
import { aceptaNivel } from '../../datos/esquemas/niveles';
import { porPeso } from '../../utils/porPeso';
import RNG from '../../utils/RNG/RNG';
import { biomaDeLaZona, estaEnElNivel } from '../biomas/biomas';
import { RegistroDeBiomas } from '../biomas/RegistroDeBiomas';
import { TAMAÑO_CHUNK } from '../Chunk';
import { distanciaAlInicio, NIVEL_MAXIMO, nivelDelMundo, nivelPorDistancia } from '../nivelDelMundo';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../Posicion';
import { RegionesConstruidas } from '../regionesConstruidas';
import { escalerasDeLaRegion } from '../subsuelo/descensos';
import { LOCACIONES_DEL_INICIO } from './locacionesDelInicio';
import { claveDeRegion, copiaDeRegion, primerChunkDe, regionDe, regionDelSubsuelo, RegionPos, TAMAÑO_REGION } from './regiones';
import { RegistroDeLocaciones } from './RegistroDeLocaciones';

/**
 * Qué locación tiene cada región (spec `specs/archivo/30-locaciones-procedurales.md`): sale de la semilla, sin consumir el `RNG` ni cargar nada.
 * Cuándo se construye está en `locaciones.ts`; aparte, porque la generación de los chunks también lo mira (`subsuelo/descensos.ts`) y no puede
 * depender de las fábricas.
 */

/** El canal de `RNG.getAleatorioDePosicion` de las locaciones: independiente del fondo (0), los recursos (1) y la fauna (2). */
export const CANAL_DE_LOCACIONES = 3;
/** La chance de que una región (que no es la del inicio ni una de las fijas) tenga una locación. */
export const CHANCE_DE_LOCACION = 0.7;
/** La chance de que una región del subsuelo profundo tenga una (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`). */
export const CHANCE_DE_LOCACION_DEL_SUBSUELO = 0.5;
/** El canal de los centros de las del subsuelo. */
const CANAL_DE_CENTROS_DEL_SUBSUELO = 16;
/** Cuántos lugares se prueban para cada una. */
const INTENTOS_DE_CENTRO = 24;
/** Hasta dónde llega lo que construye una fábrica del subsuelo profundo, en tiles desde el centro. */
export const ALCANCE_EN_EL_SUBSUELO = 16;
/** Cuántos tiles quedan libres, como mínimo, entre una de ellas y una escalera natural. */
const LUGAR_JUNTO_A_LA_ESCALERA = 3;
/** Las de la superficie que llegan al segundo subsuelo o desde las que se puede bajar a él (SUD-2). */
const FABRICAS_QUE_BAJAN: readonly string[] = ['salon_enano', 'fortaleza', 'mina', 'cueva'];
/** La chance de que una locación cuyo tipo tiene variantes sea una de ellas (VAR-1 de `specs/archivo/47-variantes-de-locaciones.md`). */
export const CHANCE_DE_VARIANTE = 0.25;
export const NIVEL_MAXIMO_DE_LOCACION = NIVEL_MAXIMO;
/** El nivel máximo de las que construyó una partida de antes de los niveles del mundo, que no lo guardaba. */
const NIVEL_MAXIMO_DE_ANTES = 5;
/** Hasta dónde llega lo que una fábrica construye en la superficie, en tiles desde el centro (LOCG-4). */
export const ALCANCE_EN_SUPERFICIE = 15;
/** Hasta dónde llegan las más grandes (LPB-4 y LPD-3 de `specs/archivo/62-locaciones-por-nivel.md`): también menos de un chunk. */
export const ALCANCE_DE_LAS_GRANDES = 24;
const FABRICAS_GRANDES: readonly string[] = ['pueblo', 'ciudadela'];

/** Hasta dónde llega en la superficie lo que construye esa fábrica, en tiles desde el centro. */
export function alcanceDe(fabrica: string): number {
	return FABRICAS_GRANDES.includes(fabrica) ? ALCANCE_DE_LAS_GRANDES : ALCANCE_EN_SUPERFICIE;
}

/** Entre qué tiles de su chunk está el centro de una locación: lejos del borde. */
const TILE_MINIMO_DEL_CENTRO = 6;
const TILE_MAXIMO_DEL_CENTRO = 18;

/**
 * Lo que era cada tipo en las partidas de antes de las variantes (VAR-4): una región construida que no dice con cuál es eso, y los demás
 * tipos, normales.
 */
const VARIANTES_DE_ANTES: Readonly<Record<string, string>> = { cave: 'goblin_cave' };

/** La locación de una región: qué tipo, dónde está su centro (en la superficie o, si es del subsuelo, en su nivel), a cuántos chunks del inicio y con qué nivel. */
export type Locacion = Readonly<{
	region: RegionPos,
	tipo: DatosLocacion,
	/** La variante de su tipo que le tocó, o `null` si es normal (VAR-1 de `specs/archivo/47-variantes-de-locaciones.md`). */
	variante: DatosVariante | null,
	centro: PosicionLocal,
	distancia: number,
	/** El nivel del mundo en su centro (NVM-2 de `specs/archivo/57-niveles-del-mundo.md`): el de ahora o, si ya se construyó, el de ese momento. */
	nivel: number,
	/** Si es una de `LOCACIONES_DEL_INICIO`. */
	fija: boolean,
}>;

/** Los números de la región, uno por pregunta. */
enum Tirada { HAY, TIPO, CHUNK_X, CHUNK_Y, TILE_X, TILE_Y, HAY_VARIANTE, VARIANTE }

function tirada({ rx, ry, cz }: RegionPos, cual: Tirada): number {
	// El 1 es del orden en que se reparten (`esSuRegion`); el subsuelo profundo empieza en el 2.
	return RNG.getAleatorioDePosicion((rx * 8) + cual, ry, cz ?? 0, CANAL_DE_LOCACIONES);
}

/** Lo ya calculado, por región: vale mientras no cambien la semilla ni los datos. */
let cache = new Map<string, Locacion | null>();
let claveDeCache = '';
/** La región de cada cuadrado de las que se reparten (`esSuRegion`), o `null` si no hay ninguna: vale lo mismo que `cache`. */
let repartidas = new Map<string, string | null>();
/** La variante de cada tipo que fijó un test, o `null` si se sortean. */
let variantesFijas: Readonly<Record<string, string>> | null = null;

/**
 * Solo para los tests (VAR-6 de `specs/archivo/47-variantes-de-locaciones.md`): todas las locaciones de cada tipo tienen esa variante (las de los que
 * no nombra, ninguna), hasta `usarVariantes(null)`. `{ cave: 'goblin_cave' }` es el mundo de antes de las variantes.
 */
export function usarVariantes(variantes: Record<string, string> | null): void {
	Object.entries(variantes ?? {}).forEach(([tipo, id]) => buscarVariante(RegistroDeLocaciones.obtener(tipo), id));
	variantesFijas = variantes && { ...variantes };
	cache = new Map();
}

/**
 * La locación de la región (LOCR-2), o `null`: la del inicio no tiene; las fijas, la suya; las demás, con la chance
 * `CHANCE_DE_LOCACION`, un tipo por su peso entre los que aceptan el bioma de la zona de su centro y su distancia. No consume
 * el `RNG` y da siempre lo mismo. Su variante sale de la semilla (VAR-1 de `specs/archivo/47-variantes-de-locaciones.md`) o, si la región ya se construyó,
 * es la que se construyó (VAR-3); lo mismo su nivel (NVM-2 de `specs/archivo/57-niveles-del-mundo.md`), que si no es el del mundo en este momento.
 */
export function locacionDeLaRegion(region: RegionPos): Locacion | null {
	const vigente = `${ RNG.obtenerSemilla() }|${ RegistroDeLocaciones.version }|${ RegistroDeBiomas.version }`;
	if (vigente !== claveDeCache) {
		cache = new Map();
		repartidas = new Map();
		claveDeCache = vigente;
	}
	const clave = claveDeRegion(region);
	if (!cache.has(clave)) cache.set(clave, calcular(region));
	const sorteada = cache.get(clave);
	if (!sorteada) return null;
	const construida = RegionesConstruidas.estaConstruida(region);
	const variante = construida ? varianteConstruida(sorteada) : sorteada.variante;
	const nivel = construida ? nivelConstruido(sorteada) : nivelDeAhora(sorteada);
	if (variante === sorteada.variante && nivel === sorteada.nivel) return sorteada;
	// Con la clave completa, siempre el mismo objeto mientras no cambie nada.
	const claveCompleta = `${ clave } ${ variante?.id ?? '' } ${ nivel }`;
	if (!cache.has(claveCompleta)) cache.set(claveCompleta, Object.freeze({ ...sorteada, variante, nivel }));
	return cache.get(claveCompleta);
}

/** El nivel que tendría si se construyera en este momento: el del mundo en su centro (las del inicio, 1). */
function nivelDeAhora({ centro, fija }: Pick<Locacion, 'centro' | 'fija'>): number {
	return fija ? 1 : nivelDelMundo(centro);
}

/** El nivel con que se construyó la región; si no se sabe (una partida de antes), el que le daba su distancia. */
function nivelConstruido({ region, distancia, fija }: Locacion): number {
	return RegionesConstruidas.nivelDe(region) ?? (fija ? 1 : Math.min(NIVEL_MAXIMO_DE_ANTES, nivelPorDistancia(distancia)));
}

/** La variante con que se construyó la región: ninguna si se construyó normal o si ya no está en los datos. */
function varianteConstruida({ region, tipo }: Locacion): DatosVariante | null {
	const id = RegionesConstruidas.varianteDe(region);
	const construida = id === undefined ? VARIANTES_DE_ANTES[tipo.id] : id;
	return (tipo.variantes ?? []).find((variante) => variante.id === construida) ?? null;
}

/** Lanza un error que la nombra si no es una variante del tipo. */
export function buscarVariante(tipo: DatosLocacion, id: string): DatosVariante {
	const variante = (tipo.variantes ?? []).find((otra) => otra.id === id);
	if (!variante) {
		throw new Error(`La locación ${ tipo.id } no tiene la variante: ${ id }`);
	}
	return variante;
}

/**
 * La que le toca a una locación de ese tipo en esa región, a esa distancia del inicio, o `null` si es normal (VAR-1). Entre las que aceptan el
 * nivel de esa distancia (SUD-2 de `specs/archivo/63-subsuelo-profundo.md`), sin lo que suma el tiempo: así no cambia mientras no se construye.
 */
function sortearVariante(region: RegionPos, tipo: DatosLocacion, distancia: number): DatosVariante | null {
	if (variantesFijas) return variantesFijas[tipo.id] ? buscarVariante(tipo, variantesFijas[tipo.id]) : null;
	const posibles = (tipo.variantes ?? []).filter(({ niveles }) => aceptaNivel(niveles, nivelPorDistancia(distancia)));
	if (!posibles.length || tirada(region, Tirada.HAY_VARIANTE) >= CHANCE_DE_VARIANTE) return null;
	return porPeso(posibles, tirada(region, Tirada.VARIANTE));
}

function calcular(region: RegionPos): Locacion | null {
	const { rx, ry } = region;
	if (region.cz) return calcularDelSubsuelo(region, region.cz);
	if (rx === 0 && ry === 0) return null;
	const fija = LOCACIONES_DEL_INICIO.find(({ centro }) => {
		const suya = regionDe(centro);
		return suya.rx === rx && suya.ry === ry;
	});
	if (fija) return crear(region, RegistroDeLocaciones.obtener(fija.tipo), fija.centro, true);
	const centro = centroSorteado(region);
	// Las que se reparten (el pueblo, LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`) no dependen de la chance ni del peso.
	const repartida = RegistroDeLocaciones.deLaSuperficie().find((tipo) => tipo.cadaRegiones && esSuRegion(region, tipo, tipo.cadaRegiones));
	if (repartida) return crear(region, repartida, centro, false);
	if (tirada(region, Tirada.HAY) >= CHANCE_DE_LOCACION) return null;
	const candidatos = RegistroDeLocaciones.deLaSuperficie().filter((tipo) => !tipo.cadaRegiones && aceptaElLugar(tipo, centro));
	if (!candidatos.length) return null;
	return crear(region, porPeso(candidatos, tirada(region, Tirada.TIPO)), centro, false);
}

/**
 * La locación de una región del subsuelo profundo (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`), o `null`: con la chance
 * `CHANCE_DE_LOCACION_DEL_SUBSUELO`, un tipo por su peso entre los de su nivel que tienen lugar. Bajo la locación que dice su `debajoDe`, en su
 * primer nivel, un tipo está siempre (las ruinas enanas, bajo el salón). En el nivel 2 no hay ninguna bajo una que llega hasta ahí o desde la que se baja.
 */
function calcularDelSubsuelo(region: RegionPos, cz: number): Locacion | null {
	const arriba = locacionDeLaRegion({ rx: region.rx, ry: region.ry });
	if (cz === 2 && arriba && FABRICAS_QUE_BAJAN.includes(arriba.tipo.fabrica)) return null;
	const delNivel = RegistroDeLocaciones.delSubsuelo().filter((tipo) => estaEnElNivel(tipo, cz));
	const asegurada = arriba && delNivel.find((tipo) => tipo.debajoDe === arriba.tipo.id && tipo.profundidad.min === cz);
	if (asegurada) return crear(region, asegurada, centroDelSubsuelo(region, cz, asegurada) ?? centroDelSubsuelo(region, cz, null), false);
	if (tirada(region, Tirada.HAY) >= CHANCE_DE_LOCACION_DEL_SUBSUELO) return null;
	const candidatos = delNivel.flatMap((tipo) => {
		const centro = centroDelSubsuelo(region, cz, tipo);
		return centro ? [{ tipo, centro, peso: tipo.peso }] : [];
	});
	if (!candidatos.length) return null;
	const { tipo, centro } = porPeso(candidatos, tirada(region, Tirada.TIPO));
	return crear(region, tipo, centro, false);
}

/**
 * Dónde va una locación en esa región del subsuelo: el primero de unos lugares que salen de la semilla que está en uno de los biomas del tipo (con
 * `null`, en cualquiera) y no pisa las escaleras naturales, o `null` si ninguno sirve. Entera adentro de su región.
 */
function centroDelSubsuelo(region: RegionPos, cz: number, tipo: DatosLocacion | null): PosicionLocal | null {
	const primero = obtenerGlobal({ ...primerChunkDe(region), cz, tx: 0, ty: 0 });
	const lugares = (TAMAÑO_REGION * TAMAÑO_CHUNK) - (2 * ALCANCE_EN_EL_SUBSUELO);
	const escaleras = escalerasDeLaRegion(region, cz);
	for (let intento = 0; intento < INTENTOS_DE_CENTRO; intento++) {
		const sorteo = (eje: number): number => ALCANCE_EN_EL_SUBSUELO + Math.floor(
			RNG.getAleatorioDePosicion((region.rx * INTENTOS_DE_CENTRO * 2) + (intento * 2) + eje, region.ry, cz, CANAL_DE_CENTROS_DEL_SUBSUELO) * lugares
		);
		const x = primero.x + sorteo(0);
		const y = primero.y + sorteo(1);
		const libre = escaleras.every((escalera) => Math.max(Math.abs(escalera.x - x), Math.abs(escalera.y - y)) > ALCANCE_EN_EL_SUBSUELO + LUGAR_JUNTO_A_LA_ESCALERA);
		if (!libre) continue;
		const centro = obtenerLocal({ x, y, z: cz });
		if (!tipo?.biomas || tipo.biomas.includes(biomaDeLaZona(centro).id)) return centro;
	}
	return null;
}

/** Dónde estaría el centro de una locación de esa región: sale de la semilla. */
function centroSorteado(region: RegionPos): PosicionLocal {
	const primero = primerChunkDe(region);
	const entre = (minimo: number, cantidad: number, valor: number): number => minimo + Math.floor(valor * cantidad);
	return {
		cx: primero.cx + entre(1, 2, tirada(region, Tirada.CHUNK_X)),
		cy: primero.cy + entre(1, 2, tirada(region, Tirada.CHUNK_Y)),
		cz: 0,
		tx: entre(TILE_MINIMO_DEL_CENTRO, TILE_MAXIMO_DEL_CENTRO - TILE_MINIMO_DEL_CENTRO + 1, tirada(region, Tirada.TILE_X)),
		ty: entre(TILE_MINIMO_DEL_CENTRO, TILE_MAXIMO_DEL_CENTRO - TILE_MINIMO_DEL_CENTRO + 1, tirada(region, Tirada.TILE_Y)),
	};
}

/** Si el tipo acepta el bioma de la zona de ese centro y su distancia al inicio (LOCR-2). */
function aceptaElLugar(tipo: DatosLocacion, centro: PosicionLocal): boolean {
	const distancia = distanciaAlInicio(centro);
	return distancia >= (tipo.distancia?.min ?? 0) && distancia <= (tipo.distancia?.max ?? Infinity)
		&& (!tipo.biomas || tipo.biomas.includes(biomaDeLaZona(centro).id));
}

/**
 * Si a esa región le toca la locación de ese tipo, una por cada cuadrado de `lado` × `lado` regiones (`cadaRegiones`, LPB-4 de
 * `specs/archivo/62-locaciones-por-nivel.md`): la primera, en un orden que sale de la semilla, en la que el tipo acepta el lugar. En un
 * cuadrado sin ninguna, no hay. La del inicio y las fijas no cuentan.
 */
function esSuRegion({ rx, ry }: RegionPos, tipo: DatosLocacion, lado: number): boolean {
	const bx = Math.floor(rx / lado);
	const by = Math.floor(ry / lado);
	const clave = `${ tipo.id }|${ bx },${ by }`;
	if (!repartidas.has(clave)) {
		const regiones = Array.from({ length: lado * lado }, (_, i) => ({ rx: (bx * lado) + (i % lado), ry: (by * lado) + Math.floor(i / lado) }));
		const suya = regiones
			.map((region) => ({ region, orden: RNG.getAleatorioDePosicion(region.rx, region.ry, 1, CANAL_DE_LOCACIONES) }))
			.sort((a, b) => a.orden - b.orden)
			.find(({ region }) => !esDelInicio(region) && aceptaElLugar(tipo, centroSorteado(region)));
		repartidas.set(clave, suya ? claveDeRegion(suya.region) : null);
	}
	return repartidas.get(clave) === claveDeRegion({ rx, ry });
}

/** Si la región es la del inicio o la de una de las fijas. */
function esDelInicio(region: RegionPos): boolean {
	return (region.rx === 0 && region.ry === 0) || LOCACIONES_DEL_INICIO.some(({ centro }) => claveDeRegion(regionDe(centro)) === claveDeRegion(region));
}

function crear(region: RegionPos, tipo: DatosLocacion, centro: PosicionLocal, fija: boolean): Locacion {
	const distancia = distanciaAlInicio(centro);
	return Object.freeze({
		region: Object.freeze(copiaDeRegion(region)),
		tipo,
		variante: sortearVariante(region, tipo, distancia),
		centro: Object.freeze({ ...centro }),
		distancia,
		nivel: nivelDeAhora({ centro, fija }),
		fija,
	});
}

/**
 * La locación en cuyo `radio` está la posición (LOCI-1): de su región o de una vecina, con el centro a `radio` tiles o menos
 * (Chebyshev, en x e y); si hay varias, la más cercana. `null` si no hay ninguna. En la superficie y en el primer subsuelo, las de la superficie;
 * más abajo, las de ese nivel y, en el segundo, las de la superficie que llegan hasta ahí (`llegaAlSegundoSubsuelo`).
 */
export function locacionEn(posicion: PosicionLocal): Locacion | null {
	const { x, y } = obtenerGlobal(posicion);
	const region = regionDe(posicion);
	let mejor: Locacion | null = null;
	let distanciaMejor = Infinity;
	for (let rx = region.rx - 1; rx <= region.rx + 1; rx++) {
		for (let ry = region.ry - 1; ry <= region.ry + 1; ry++) {
			for (const locacion of locacionesDelNivel({ rx, ry }, posicion.cz)) {
				const centro = obtenerGlobal(locacion.centro);
				const distancia = Math.max(Math.abs(centro.x - x), Math.abs(centro.y - y));
				if (distancia <= locacion.tipo.radio && distancia < distanciaMejor) {
					mejor = locacion;
					distanciaMejor = distancia;
				}
			}
		}
	}
	return mejor;
}

/** Las locaciones de la columna de esa región que están en ese nivel. */
function locacionesDelNivel({ rx, ry }: RegionPos, cz: number): Locacion[] {
	const arriba = locacionDeLaRegion({ rx, ry });
	if (cz < 2) return arriba ? [arriba] : [];
	const suya = locacionDeLaRegion({ rx, ry, cz });
	return [...(suya ? [suya] : []), ...(arriba && cz === 2 && llegaAlSegundoSubsuelo(arriba) ? [arriba] : [])];
}

/** Las fábricas que construyen también en el segundo subsuelo. */
const FABRICAS_DE_DOS_NIVELES: readonly string[] = ['salon_enano', 'fortaleza'];

/** Si la locación, de la superficie, tiene un segundo nivel bajo tierra. */
export function llegaAlSegundoSubsuelo({ tipo }: Locacion): boolean {
	return FABRICAS_DE_DOS_NIVELES.includes(tipo.fabrica);
}

/** La locación de la región del subsuelo profundo en que está el chunk. */
export function locacionDelSubsuelo(chunk: Parameters<typeof regionDelSubsuelo>[0]): Locacion | null {
	return locacionDeLaRegion(regionDelSubsuelo(chunk));
}
