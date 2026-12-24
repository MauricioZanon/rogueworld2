import type Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { Facciones } from '../../entidades/Facciones';
import type Item from '../../entidades/Item';
import { aprenderLaVariante } from '../../entidades/mapaDelMundo/variantes';
import { PROFUNDIDAD_MAXIMA } from '../../datos/esquemas/biomas';
import { EventManager } from '../../utils/event-manager/eventManager';
import RNG from '../../utils/RNG/RNG';
import { poblar } from '../fauna/Fauna';
import { ChunkPos } from '../Posicion';
import { RADIO_DE_SIMULACION } from '../radioDeSimulacion';
import { RegionesConstruidas } from '../regionesConstruidas';
import { aplicarContenido } from './aplicarContenido';
import { gastarBotin } from './botin';
import { FABRICAS } from './fabricas';
import { buscarVariante, locacionDeLaRegion, locacionEn } from './locacionDeLaRegion';
import { LOCACIONES_DEL_INICIO } from './locacionesDelInicio';
import { claveDeRegion, copiaDeRegion, regionDe, RegionPos } from './regiones';

export * from './locacionDeLaRegion';

/**
 * Las locaciones del mundo (spec `specs/archivo/30-locaciones-procedurales.md`): cuándo se construyen (al acercarse el jugador, con una secuencia
 * de azar propia de la región). Qué locación tiene cada región está en `locacionDeLaRegion.ts`, que se exporta también desde acá.
 */

/**
 * Las regiones cuyo centro está a esta distancia o menos del chunk del jugador (Chebyshev, en x e y) se construyen: dos más
 * que la zona activa, así que la superficie de una locación (a `ALCANCE_EN_SUPERFICIE` tiles de su centro, menos de un chunk)
 * queda fuera de ella al construirse (LOCG-3).
 */
export const RADIO_DE_LOCACIONES = RADIO_DE_SIMULACION + 2;
/** Con quién se mira si uno de los que puso una fábrica es un enemigo. */
const FACCION_DEL_JUGADOR = 'player';
/** Las fábricas de los lugares donde se vive en paz: lo que hay y lo que se vende ahí está entero (DUG-4 de `specs/archivo/54-desgaste-y-reparacion.md`). */
const FABRICAS_CON_TODO_ENTERO: readonly string[] = ['aldea', 'ermita', 'pueblo', 'torre_del_hechicero'];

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
			actor.locacion = copiaDeRegion(region);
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
 * Construye las regiones cuyo centro está a `RADIO_DE_LOCACIONES` chunks o menos de ese (en x e y): las de la superficie, desde cualquier nivel,
 * y, en el subsuelo profundo, las de ese nivel y las del de abajo, para que ya estén al bajar (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`).
 * Marca las que no tienen locación (LOCG-3).
 */
export function construirCerca(centro: ChunkPos): void {
	construirLasDelNivel(centro);
	if (centro.cz < 2) return;
	for (let cz = centro.cz; cz <= Math.min(centro.cz + 1, PROFUNDIDAD_MAXIMA); cz++) construirLasDelNivel(centro, cz);
}

/** Las de la superficie o, con `cz`, las de ese nivel del subsuelo. */
function construirLasDelNivel(centro: ChunkPos, cz?: number): void {
	const desde = regionDe({ cx: centro.cx - RADIO_DE_LOCACIONES, cy: centro.cy - RADIO_DE_LOCACIONES });
	const hasta = regionDe({ cx: centro.cx + RADIO_DE_LOCACIONES, cy: centro.cy + RADIO_DE_LOCACIONES });
	for (let rx = desde.rx; rx <= hasta.rx; rx++) {
		for (let ry = desde.ry; ry <= hasta.ry; ry++) {
			const region = copiaDeRegion({ rx, ry, cz });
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
