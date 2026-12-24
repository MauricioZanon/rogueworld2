import { DatosEncargo } from '../../datos/esquemas/encargos';
import { grupoDelChunk } from '../../mapa/fauna/Fauna';
import { Locacion, locacionDeLaRegion } from '../../mapa/locaciones/locaciones';
import { claveDeRegion, primerChunkDe, RegionPos, TAMAÑO_REGION } from '../../mapa/locaciones/regiones';
import { limitar, nivelDelMundo } from '../../mapa/nivelDelMundo';
import { ChunkPos, obtenerGlobal, toString } from '../../mapa/Posicion';
import { RegistroDeFauna } from '../../mapa/registroDeFauna';
import { cantidadAlAzar } from '../../utils/porPeso';
import RNG from '../../utils/RNG/RNG';
import { MS_POR_DIA_DE_JUEGO } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { vivosDeLaLocacion, vivosDelGrupo } from './progreso';
import { RegistroDeEncargos } from './RegistroDeEncargos';
import type { Encargo } from './tipos';

/**
 * Qué encargos ofrece cada aldea (spec `specs/archivo/59-encargos.md`, punto 1): salen de la aldea, la semana y lo que hay cerca, con
 * `getAleatorioDePosicion`, así que no se guardan, no consumen el `RNG` y son los mismos al cargar. No carga ni genera chunks.
 */

/** Cuántos ofrece una aldea por semana, como mucho. */
export const ENCARGOS_POR_SEMANA = 3;
/** A cuántas regiones de la aldea, como mucho, está el objetivo, si `encargos.json` no dice otra cosa. */
export const DISTANCIA_DE_ENCARGO = 3;
/** El canal de `RNG.getAleatorioDePosicion` de los encargos: independiente de los del mapa y de los rumores. */
export const CANAL_DE_ENCARGOS = 13;
/** El id del tipo de locación de las aldeas. */
export const TIPO_DE_LAS_ALDEAS = 'village';
/** El de los pueblos (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`): también dan trabajo, y de más nivel. */
export const TIPO_DE_LOS_PUEBLOS = 'town';
/** Cuántos niveles más que el del lugar tiene lo que pide traer un pueblo. */
export const NIVELES_DE_MAS_EN_UN_PUEBLO = 1;
export const MS_POR_SEMANA = 7 * MS_POR_DIA_DE_JUEGO;

/** Cuántos números distintos tiene cada semana de una aldea: uno por pregunta. */
const TIRADAS_POR_SEMANA = 1000;
/** Los primeros ordenan los tipos; después, por cada tipo, uno para ordenar cada item y otro para su cantidad. */
const TIRADAS_DE_ITEMS = 100;
const TIRADAS_POR_MODELO = 40;

/** El número de la semana de juego en ese momento, desde 0. */
export function semanaDe(transcurrido = Tiempo.obtenerTranscurrido()): number {
	return Math.floor(transcurrido / MS_POR_SEMANA);
}

/** Si la locación es una aldea o un pueblo: los dos dan trabajo. */
export function esAldea(locacion: Locacion | null | undefined): boolean {
	return locacion?.tipo.id === TIPO_DE_LAS_ALDEAS || locacion?.tipo.id === TIPO_DE_LOS_PUEBLOS;
}

/** Lo que hace falta para armar los encargos de una aldea en una semana. */
type Contexto = {
	aldea: Locacion,
	semana: number,
	/** El número `cual` de la aldea en la semana. */
	tirada: (cual: number) => number,
	/** Quién los pide: no se le ofrece un objetivo que ya tiene en otro encargo. */
	actor?: Entidad,
};

/**
 * Los encargos que ofrece la aldea de la región en esa semana (ENG-2), hasta `ENCARGOS_POR_SEMANA`: los tipos de `encargos.json` en un orden
 * al azar, uno de cada uno, y si faltan (un tipo sin un objetivo posible no se genera), más de traer con otros items. Con `actor`, sin los que
 * ya tomó esa semana, que igual cuentan para el máximo. Si en la región no hay una aldea, ninguno.
 */
export function encargosDeLaAldea(region: RegionPos, semana: number, actor?: Entidad): Encargo[] {
	const aldea = locacionDeLaRegion(region);
	if (!esAldea(aldea)) return [];
	const { x, y } = obtenerGlobal(aldea.centro);
	const tirada = (cual: number): number => RNG.getAleatorioDePosicion(x, y, (semana * TIRADAS_POR_SEMANA) + cual, CANAL_DE_ENCARGOS);
	const contexto: Contexto = { aldea, semana, tirada, actor };
	const porTipo = RegistroDeEncargos.todos()
		.map((datos, i) => ({ datos, i, orden: tirada(i) }))
		.sort((a, b) => a.orden - b.orden)
		.map(({ datos, i }) => posibles(datos, i, contexto));
	const vueltas = Math.max(0, ...porTipo.map(({ length }) => length));
	const todos = Array.from({ length: vueltas }, (_, vuelta) => porTipo.flatMap((suyos) => suyos.slice(vuelta, vuelta + 1))).flat();
	const deLaAldea = actor?.encargosTomados?.[claveDeRegion(region)];
	const tomados = deLaAldea?.semana === semana ? deLaAldea.ids : [];
	return todos.filter(({ id }) => !tomados.includes(id)).slice(0, Math.max(0, ENCARGOS_POR_SEMANA - tomados.length));
}

/** Los encargos de ese tipo que la aldea podría ofrecer: uno por item en `traer`; en los demás, uno o ninguno. */
function posibles(datos: DatosEncargo, indice: number, contexto: Contexto): Encargo[] {
	const { aldea, semana, tirada } = contexto;
	const comunes = { modelo: datos.id, aldea: { ...aldea.region }, semana };
	const id = `${ datos.id } ${ claveDeRegion(aldea.region) } ${ semana }`;
	switch (datos.tipo) {
		case 'traer': {
			// El del comienzo de la semana: el mismo aunque el mundo suba de nivel antes de que termine.
			const deMas = aldea.tipo.id === TIPO_DE_LOS_PUEBLOS ? NIVELES_DE_MAS_EN_UN_PUEBLO : 0;
			const nivel = limitar(nivelDelMundo(aldea.centro, semana * MS_POR_SEMANA) + deMas);
			const primera = TIRADAS_DE_ITEMS + (indice * TIRADAS_POR_MODELO);
			return datos.items
				.map(({ id: item, cantidad, porNivel = 0 }, i) => ({
					orden: tirada(primera + (2 * i)),
					encargo: {
						...comunes, id: `${ id } ${ item }`, nivel, tipo: 'traer' as const,
						objetivo: { item, cantidad: cantidadAlAzar(cantidad, () => tirada(primera + (2 * i) + 1)) + Math.round(porNivel * (nivel - 1)) },
					},
				}))
				.sort((a, b) => a.orden - b.orden)
				.map(({ encargo }) => encargo);
		}
		case 'cazar': {
			const grupo = grupoMasCercano(contexto, datos.faccionObjetivo, datos.distancia ?? DISTANCIA_DE_ENCARGO);
			return grupo ? [{ ...comunes, ...grupo, id, tipo: 'cazar' }] : [];
		}
		case 'despejar': {
			const guarida = locacionMasCercana(contexto, datos.distancia ?? DISTANCIA_DE_ENCARGO, (locacion) => (
				!!locacion.tipo.faccion && vivosDeLaLocacion(locacion.region) !== 0 && !yaLaDespeja(contexto.actor, locacion.region)
			));
			return guarida ? [{ ...comunes, id, tipo: 'despejar', nivel: guarida.nivel, objetivo: { region: { ...guarida.region } } }] : [];
		}
		case 'llevar': {
			const destino = locacionMasCercana(contexto, datos.distancia ?? DISTANCIA_DE_ENCARGO, esAldea);
			return destino ? [{ ...comunes, id, tipo: 'llevar', nivel: destino.nivel, objetivo: { region: { ...destino.region } } }] : [];
		}
	}
}

function yaLaDespeja(actor: Entidad | undefined, region: RegionPos): boolean {
	return (actor?.encargos ?? []).some((encargo) => encargo.tipo === 'despejar' && claveDeRegion(encargo.objetivo.region) === claveDeRegion(region));
}

function yaLoCaza(actor: Entidad | undefined, chunk: ChunkPos): boolean {
	return (actor?.encargos ?? []).some((encargo) => encargo.tipo === 'cazar' && toString(encargo.objetivo.chunk) === toString(chunk));
}

/** Las regiones a `distancia` o menos de esa (Chebyshev), sin ella. */
function regionesCerca({ rx, ry }: RegionPos, distancia: number): RegionPos[] {
	const lado = Array.from({ length: (2 * distancia) + 1 }, (_, i) => i - distancia);
	return lado.flatMap((dx) => lado.map((dy) => ({ rx: rx + dx, ry: ry + dy }))).filter((region) => region.rx !== rx || region.ry !== ry);
}

/** La locación más cercana a la aldea que cumple, a `distancia` regiones o menos, o `null`. */
function locacionMasCercana({ aldea }: Contexto, distancia: number, cumple: (locacion: Locacion) => boolean): Locacion | null {
	const desde = obtenerGlobal(aldea.centro);
	return regionesCerca(aldea.region, distancia)
		.flatMap((region) => locacionDeLaRegion(region) ?? [])
		.map((locacion) => {
			const { x, y } = obtenerGlobal(locacion.centro);
			return { locacion, lejos: Math.hypot(x - desde.x, y - desde.y) };
		})
		.sort((a, b) => a.lejos - b.lejos)
		.find(({ locacion }) => cumple(locacion))?.locacion ?? null;
}

/**
 * El grupo de fauna de esa facción más cercano a la aldea, a `distancia` regiones o menos, del que quede alguno vivo, o `null`. El de un
 * chunk ya poblado es el de esa fecha; el de los demás, el que aparecería ahora.
 */
function grupoMasCercano(
	{ aldea, actor }: Contexto, faccion: string, distancia: number
): { nivel: number, objetivo: { chunk: ChunkPos, especie: string, cantidad: number } } | null {
	for (const chunk of chunksPorCercania(aldea, distancia)) {
		const pobladoEn = RegistroDeFauna.pobladoEn(chunk);
		const grupo = grupoDelChunk(chunk, pobladoEn);
		if (!grupo || Definiciones.obtener(grupo.id).faccion !== faccion || yaLoCaza(actor, chunk)) continue;
		const cantidad = vivosDelGrupo(chunk, faccion) ?? grupo.cantidad;
		if (cantidad === 0) continue;
		return { nivel: nivelDelMundo(chunk, pobladoEn), objetivo: { chunk, especie: grupo.id, cantidad } };
	}
	return null;
}

/** Los chunks de las regiones a `distancia` o menos de la aldea, del más cercano a su centro al más lejano. */
function chunksPorCercania({ region, centro }: Locacion, distancia: number): ChunkPos[] {
	const primero = primerChunkDe({ rx: region.rx - distancia, ry: region.ry - distancia });
	const lado = Array.from({ length: ((2 * distancia) + 1) * TAMAÑO_REGION }, (_, i) => i);
	const lejos = ({ cx, cy }: ChunkPos): number => Math.hypot(cx - centro.cx, cy - centro.cy);
	return lado
		.flatMap((dx) => lado.map((dy): ChunkPos => ({ cx: primero.cx + dx, cy: primero.cy + dy, cz: 0 })))
		.sort((a, b) => lejos(a) - lejos(b));
}

