import Mapa from '../../mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import RNG from '../../utils/RNG/RNG';
import { DEMASIADO_DOLOR_PARA_DORMIR, leDuele } from '../dolor';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import { sonEnemigos } from '../Facciones';
import { Necesidades } from '../necesidades/Necesidades';
import { Stats } from '../stats/stats';
import { boteDe } from '../transitabilidad';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { DefinicionDeActividad, Progreso } from './Actividades';
import { motivoPorLosEfectos } from './descansar';

/**
 * Dormir (spec `specs/archivo/15-necesidades.md`, punto 4): una actividad larga que baja el cansancio (`porMinutoDurmiendo`, ver
 * `Necesidades.avanzar`) hasta 0. Dormido no se ve: un enemigo a la vista no la interrumpe (`sinVista`), pero un
 * enemigo cerca lo puede despertar (una chance por paso igual a su `alerta` en %, TRA-5 de `specs/archivo/27-traits.md`), y lo despiertan el daño y los gritos
 * (`aviso.ts`).
 */

/** Con cuánto cansancio (minutos) se puede dormir (DOR-1). */
export const CANSANCIO_PARA_DORMIR = 480;
/** A cuántos tiles (Chebyshev, en su nivel) un enemigo lo puede despertar (DOR-3). */
export const DISTANCIA_PARA_DESPERTAR = 6;
/** Cuántas veces más pasos por llamada a `EventManager.avanzar` que las demás actividades (DOR-4). */
export const ACELERACION_AL_DORMIR = 10;

/** Por qué no se duerme en la cama de una posada. */
export const SIN_PAGAR_LA_CAMA = 'You haven\'t paid for this bed. Talk to the innkeeper.';

const MS_POR_MINUTO = 60_000;

/** Cuántos minutos de cansancio baja por minuto dormido donde está (en la superficie, menos; en una cama, más). */
function recuperacionPorMinuto(actor: Entidad): number {
	const { porMinutoDurmiendo } = Necesidades.obtener('fatigue');
	const ritmo = Math.max(0, -(porMinutoDurmiendo ?? 0));
	return ritmo * Necesidades.eficaciaDelDescanso(actor);
}

/** Si hay un enemigo activo a `DISTANCIA_PARA_DESPERTAR` tiles o menos, en su nivel. */
function hayEnemigoCerca(actor: Entidad): boolean {
	if (!actor.posicion) return false;
	const centro = obtenerGlobal(actor.posicion);
	for (let dx = -DISTANCIA_PARA_DESPERTAR; dx <= DISTANCIA_PARA_DESPERTAR; dx++) {
		for (let dy = -DISTANCIA_PARA_DESPERTAR; dy <= DISTANCIA_PARA_DESPERTAR; dy++) {
			const otro = Mapa.obtenerTile(obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z })).actorVisible;
			if (otro && otro !== actor && otro.aiComp?.estaActivo !== false && sonEnemigos(actor, otro)) return true;
		}
	}
	return false;
}

export const DORMIR: DefinicionDeActividad = {
	id: 'dormir',
	verbo: 'sleep',
	gerundio: 'Sleeping',
	motivoParaNoHacer: (actor) => {
		const cansancio = Necesidades.carencia(actor, 'fatigue');
		if (cansancio === undefined) return 'You don\'t need to sleep.';
		if (cansancio < CANSANCIO_PARA_DORMIR) return 'You aren\'t tired enough to sleep.';
		// La cama de una posada hay que pagarla (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`).
		const pide = actor.posicion && Mapa.obtenerTile(actor.posicion).feature?.cama?.pide;
		if (pide && !Efectos.tiene(actor, pide)) return SIN_PAGAR_LA_CAMA;
		// Montado no se duerme (MONM-6 de `specs/archivo/43-monturas-y-carros.md`).
		if (actor.montando) return 'Dismount first.';
		// Ni en un bote (BOT-4 de `specs/archivo/67-pesca-y-botes.md`).
		if (boteDe(actor)) return 'You can\'t sleep on a raft.';
		// DLR-3 de `specs/archivo/50-partes-del-cuerpo.md`.
		return motivoPorLosEfectos(actor) ?? (leDuele(actor, 'muyFuerte') ? DEMASIADO_DOLOR_PARA_DORMIR : undefined);
	},
	terminada: (actor) => (Necesidades.carencia(actor, 'fatigue') ?? 0) <= 0,
	progreso: (actor, actividad): Progreso => {
		const ritmo = recuperacionPorMinuto(actor);
		const cansancio = Necesidades.carencia(actor, 'fatigue') ?? 0;
		const restante = ritmo > 0 ? (cansancio / ritmo) * MS_POR_MINUTO : 0;
		const total = actividad.transcurrido + restante;
		return { tipo: 'tiempo', fraccion: total > 0 ? actividad.transcurrido / total : 1, transcurrido: actividad.transcurrido, total };
	},
	// Con un enemigo cerca, se despierta con una chance de su alerta en %: solo entonces usa el RNG.
	paso: (actor) => {
		if (!hayEnemigoCerca(actor)) return undefined;
		return RNG.getRandomHasta(100) < Stats.valor(actor, 'alerta') ? 'something woke you up' : undefined;
	},
	sinVista: true,
	aceleracion: ACELERACION_AL_DORMIR,
	larga: true,
};
