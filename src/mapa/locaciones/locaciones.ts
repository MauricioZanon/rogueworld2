import { DatosLocacion, DatosVariante } from '../../datos/esquemas/locaciones';
import type Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { Facciones } from '../../entidades/Facciones';
import type Item from '../../entidades/Item';
import { aprenderLaVariante } from '../../entidades/mapaDelMundo/variantes';
import { EventManager } from '../../utils/event-manager/eventManager';
import { porPeso } from '../../utils/porPeso';
import RNG from '../../utils/RNG/RNG';
import { biomaDeLaZona } from '../biomas/biomas';
import { RegistroDeBiomas } from '../biomas/RegistroDeBiomas';
import { poblar } from '../fauna/Fauna';
import { distanciaAlInicio, NIVEL_MAXIMO, nivelDelMundo, nivelPorDistancia } from '../nivelDelMundo';
import { ChunkPos, obtenerGlobal, PosicionLocal } from '../Posicion';
import { RADIO_DE_SIMULACION } from '../radioDeSimulacion';
import { RegionesConstruidas } from '../regionesConstruidas';
import { aplicarContenido } from './aplicarContenido';
import { gastarBotin } from './botin';
import { FABRICAS } from './fabricas';
import { LOCACIONES_DEL_INICIO } from './locacionesDelInicio';
import { claveDeRegion, primerChunkDe, regionDe, RegionPos } from './regiones';
import { RegistroDeLocaciones } from './RegistroDeLocaciones';

/**
 * Las locaciones del mundo (spec `specs/archivo/30-locaciones-procedurales.md`): qué locación tiene cada región (sale de la semilla, sin consumir el
 * `RNG`) y cuándo se construye (al acercarse el jugador, con una secuencia de azar propia de la región).
 */

/** El canal de `RNG.getAleatorioDePosicion` de las locaciones: independiente del fondo (0), los recursos (1) y la fauna (2). */
export const CANAL_DE_LOCACIONES = 3;
/** La chance de que una región (que no es la del inicio ni una de las fijas) tenga una locación. */
export const CHANCE_DE_LOCACION = 0.7;
/** La chance de que una locación cuyo tipo tiene variantes sea una de ellas (VAR-1 de `specs/archivo/47-variantes-de-locaciones.md`). */
export const CHANCE_DE_VARIANTE = 0.25;
export const NIVEL_MAXIMO_DE_LOCACION = NIVEL_MAXIMO;
/** El nivel máximo de las que construyó una partida de antes de los niveles del mundo, que no lo guardaba. */
const NIVEL_MAXIMO_DE_ANTES = 5;
/**
 * Las regiones cuyo centro está a esta distancia o menos del chunk del jugador (Chebyshev, en x e y) se construyen: dos más
 * que la zona activa, así que la superficie de una locación (a `ALCANCE_EN_SUPERFICIE` tiles de su centro, menos de un chunk)
 * queda fuera de ella al construirse (LOCG-3).
 */
export const RADIO_DE_LOCACIONES = RADIO_DE_SIMULACION + 2;
/** Hasta dónde llega lo que una fábrica construye en la superficie, en tiles desde el centro (LOCG-4). */
export const ALCANCE_EN_SUPERFICIE = 15;
/** Hasta dónde llegan las más grandes (LPB-4 y LPD-3 de `specs/archivo/62-locaciones-por-nivel.md`): también menos de un chunk. */
export const ALCANCE_DE_LAS_GRANDES = 24;
const FABRICAS_GRANDES: readonly string[] = ['pueblo', 'ciudadela'];

/** Hasta dónde llega en la superficie lo que construye esa fábrica, en tiles desde el centro. */
export function alcanceDe(fabrica: string): number {
	return FABRICAS_GRANDES.includes(fabrica) ? ALCANCE_DE_LAS_GRANDES : ALCANCE_EN_SUPERFICIE;
}

/** Con quién se mira si uno de los que puso una fábrica es un enemigo. */
const FACCION_DEL_JUGADOR = 'player';
/** Las fábricas de los lugares donde se vive en paz: lo que hay y lo que se vende ahí está entero (DUG-4 de `specs/archivo/54-desgaste-y-reparacion.md`). */
const FABRICAS_CON_TODO_ENTERO: readonly string[] = ['aldea', 'ermita', 'pueblo', 'torre_del_hechicero'];
/** Entre qué tiles de su chunk está el centro de una locación: lejos del borde. */
const TILE_MINIMO_DEL_CENTRO = 6;
const TILE_MAXIMO_DEL_CENTRO = 18;

/**
 * Lo que era cada tipo en las partidas de antes de las variantes (VAR-4): una región construida que no dice con cuál es eso, y los demás
 * tipos, normales.
 */
const VARIANTES_DE_ANTES: Readonly<Record<string, string>> = { cave: 'goblin_cave' };

/** La locación de una región: qué tipo, dónde está su centro (en la superficie), a cuántos chunks del inicio y con qué nivel. */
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

function tirada({ rx, ry }: RegionPos, cual: Tirada): number {
	return RNG.getAleatorioDePosicion((rx * 8) + cual, ry, 0, CANAL_DE_LOCACIONES);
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
function buscarVariante(tipo: DatosLocacion, id: string): DatosVariante {
	const variante = (tipo.variantes ?? []).find((otra) => otra.id === id);
	if (!variante) {
		throw new Error(`La locación ${ tipo.id } no tiene la variante: ${ id }`);
	}
	return variante;
}

/** La que le toca a una locación de ese tipo en esa región, o `null` si es normal (VAR-1). */
function sortearVariante(region: RegionPos, tipo: DatosLocacion): DatosVariante | null {
	if (variantesFijas) return variantesFijas[tipo.id] ? buscarVariante(tipo, variantesFijas[tipo.id]) : null;
	if (!tipo.variantes || tirada(region, Tirada.HAY_VARIANTE) >= CHANCE_DE_VARIANTE) return null;
	return porPeso(tipo.variantes, tirada(region, Tirada.VARIANTE));
}

function calcular(region: RegionPos): Locacion | null {
	const { rx, ry } = region;
	if (rx === 0 && ry === 0) return null;
	const fija = LOCACIONES_DEL_INICIO.find(({ centro }) => {
		const suya = regionDe(centro);
		return suya.rx === rx && suya.ry === ry;
	});
	if (fija) return crear(region, RegistroDeLocaciones.obtener(fija.tipo), fija.centro, true);
	const centro = centroSorteado(region);
	// Las que se reparten (el pueblo, LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`) no dependen de la chance ni del peso.
	const repartida = RegistroDeLocaciones.todos().find((tipo) => tipo.cadaRegiones && esSuRegion(region, tipo, tipo.cadaRegiones));
	if (repartida) return crear(region, repartida, centro, false);
	if (tirada(region, Tirada.HAY) >= CHANCE_DE_LOCACION) return null;
	const candidatos = RegistroDeLocaciones.todos().filter((tipo) => !tipo.cadaRegiones && aceptaElLugar(tipo, centro));
	if (!candidatos.length) return null;
	return crear(region, porPeso(candidatos, tirada(region, Tirada.TIPO)), centro, false);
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
		region: Object.freeze({ ...region }),
		tipo,
		variante: sortearVariante(region, tipo),
		centro: Object.freeze({ ...centro }),
		distancia,
		nivel: nivelDeAhora({ centro, fija }),
		fija,
	});
}

/**
 * Construye la locación de la región, si no se construyó ya (LOCG-2): la marca antes (también si no tiene) y llama a la
 * fábrica de su tipo con una copia del centro y su nivel, dentro de la secuencia de azar de la región; después, aplica lo de su
 * variante o, si es normal, lo de su tipo (VARE-3 de `specs/archivo/47-variantes-de-locaciones.md`). Con `variante` (un id, o `null` para la normal),
 * construye esa en lugar de la sorteada: si no es de su tipo, lanza un error y no marca la región (VAR-5). Lo que se encuentra en ella (y lo que
 * llevan sus enemigos) viene gastado (`gastarBotin`). Sus enemigos quedan marcados con la región (`actor.locacion`).
 */
export function construirRegion(region: RegionPos, variante?: string | null): void {
	if (RegionesConstruidas.estaConstruida(region)) return;
	const locacion = locacionDeLaRegion(region);
	if (!locacion) {
		if (variante) throw new Error(`La región ${ claveDeRegion(region) } no tiene una locación: no puede tener la variante ${ variante }`);
		RegionesConstruidas.marcar(region, null);
		return;
	}
	const { tipo, centro, nivel } = locacion;
	let elegida = locacion.variante;
	if (variante !== undefined) elegida = variante === null ? null : buscarVariante(tipo, variante);
	RegionesConstruidas.marcar(region, elegida?.id ?? null, nivel);
	const contenido = elegida ?? tipo;
	RNG.conSecuencia(`locacion ${ claveDeRegion(region) }`, () => {
		let items: Item[] = [];
		const actores = EntidadFactory.actoresCreadosEn(() => {
			items = EntidadFactory.itemsCreadosEn(() => {
				const estructura = FABRICAS[tipo.fabrica]({
					centro: { ...centro }, nivel, factor: contenido.habitantes?.factor, faccion: tipo.faccion, botin: tipo.botin,
				});
				if (estructura) aplicarContenido(estructura, contenido, nivel);
			});
		});
		// Sus enemigos son de esta locación, vayan a donde vayan: despejarla es matarlos (ENG-3 de `specs/archivo/59-encargos.md`).
		actores.filter(({ faccion }) => Facciones.relacion(faccion, FACCION_DEL_JUGADOR) === 'hostil').forEach((actor) => {
			actor.locacion = { rx: region.rx, ry: region.ry };
		});
		// Al final de la secuencia: lo que tira no cambia lo que se construyó.
		if (!FABRICAS_CON_TODO_ENTERO.includes(tipo.fabrica)) gastarBotin(items);
	});
}

/** Construye las regiones de las locaciones del inicio. */
export function construirLasDelInicio(): void {
	LOCACIONES_DEL_INICIO.forEach(({ centro }) => construirRegion(regionDe(centro)));
}

/**
 * Construye las regiones cuyo centro está a `RADIO_DE_LOCACIONES` chunks o menos de ese (en x e y, de cualquier nivel), y
 * marca las que no tienen locación (LOCG-3).
 */
export function construirCerca(centro: ChunkPos): void {
	const desde = regionDe({ cx: centro.cx - RADIO_DE_LOCACIONES, cy: centro.cy - RADIO_DE_LOCACIONES });
	const hasta = regionDe({ cx: centro.cx + RADIO_DE_LOCACIONES, cy: centro.cy + RADIO_DE_LOCACIONES });
	for (let rx = desde.rx; rx <= hasta.rx; rx++) {
		for (let ry = desde.ry; ry <= hasta.ry; ry++) {
			const region = { rx, ry };
			if (RegionesConstruidas.estaConstruida(region)) continue;
			const locacion = locacionDeLaRegion(region);
			const cerca = locacion && Math.max(Math.abs(locacion.centro.cx - centro.cx), Math.abs(locacion.centro.cy - centro.cy)) <= RADIO_DE_LOCACIONES;
			if (!locacion || cerca) construirRegion(region);
		}
	}
}

/**
 * El poblador de la partida (LOCG-3, que usa el `EventManager`): primero construye las locaciones cercanas al jugador y después
 * puebla la fauna de los chunks de la zona activa (así ningún animal queda adentro de una pared nueva). Corre al cambiar el jugador de
 * chunk o de nivel: también anota la variante de la locación a la que entró (VARI-1b de `specs/archivo/47-variantes-de-locaciones.md`).
 */
export function poblarMundo(chunks: ChunkPos[], centro: ChunkPos): void {
	construirCerca(centro);
	poblar(chunks);
	descubrirLaVariante(EventManager.obtenerJugador());
}

/** Si el actor está bajo tierra en una locación, aprende su variante. Verla desde afuera no alcanza. */
export function descubrirLaVariante(actor: Entidad | null): void {
	if (!actor?.posicion || actor.posicion.cz === 0) return;
	const locacion = locacionEn(actor.posicion);
	if (locacion?.variante) aprenderLaVariante(actor, locacion.region);
}

/**
 * La locación en cuyo `radio` está la posición (LOCI-1): de su región o de una vecina, con el centro a `radio` tiles o menos
 * (Chebyshev, en x e y, en cualquier nivel); si hay varias, la más cercana. `null` si no hay ninguna.
 */
export function locacionEn(posicion: PosicionLocal): Locacion | null {
	const { x, y } = obtenerGlobal(posicion);
	const region = regionDe(posicion);
	let mejor: Locacion | null = null;
	let distanciaMejor = Infinity;
	for (let rx = region.rx - 1; rx <= region.rx + 1; rx++) {
		for (let ry = region.ry - 1; ry <= region.ry + 1; ry++) {
			const locacion = locacionDeLaRegion({ rx, ry });
			if (!locacion) continue;
			const centro = obtenerGlobal(locacion.centro);
			const distancia = Math.max(Math.abs(centro.x - x), Math.abs(centro.y - y));
			if (distancia <= locacion.tipo.radio && distancia < distanciaMejor) {
				mejor = locacion;
				distanciaMejor = distancia;
			}
		}
	}
	return mejor;
}
