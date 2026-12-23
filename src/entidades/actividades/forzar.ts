import Mapa from '../../mapa/Mapa';
import {
	CUALIDAD_DEL_METODO, MetodoDeForzar, TIEMPO_CON_GANZUA, TIEMPO_CON_PALANCA, intentarForzar, motivoParaNoForzar, queTieneLaCerradura
} from '../acciones/Cerraduras';
import { gastar } from '../desgaste';
import type Entidad from '../Entidad';
import { herramientaPara, lentitudDe } from '../herramientas';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, NombresDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Forzar una cerradura (spec `specs/archivo/20-cerraduras-y-barreras.md`, CER-4) con una ganzúa o con una pata de cabra (`metodo`). Cada
 * intento dura `TIEMPO_CON_GANZUA` o `TIEMPO_CON_PALANCA`; al cumplirse, `intentarForzar` tira la chance: si lo logra, la
 * actividad termina; si no, vuelve a empezar el intento. Se pausa sola si deja de poder (sin ganzúas, la puerta ya no
 * está cerrada con llave). No importa `Actividades` (sería un ciclo): solo sus tipos.
 */

const NOMBRES: Record<MetodoDeForzar, NombresDeActividad> = {
	ganzua: { verbo: 'pick the lock', gerundio: 'Picking the lock' },
	palanca: { verbo: 'pry the door open', gerundio: 'Prying the door open' },
};

const DURACIONES: Record<MetodoDeForzar, number> = { ganzua: TIEMPO_CON_GANZUA, palanca: TIEMPO_CON_PALANCA };

/**
 * Los nombres de la actividad: con la pata de cabra, los de lo que se abre (`Prying the wooden chest open`: CTC-3 de
 * `specs/archivo/24-contenedores.md`); si ya no tiene cerradura, los de una puerta.
 */
function nombresDe({ metodo, origen }: Actividad): NombresDeActividad | undefined {
	if (!metodo) return undefined;
	const cosa = metodo === 'palanca' && origen ? queTieneLaCerradura(Mapa.obtenerTile(origen)) : null;
	if (!cosa || cosa === 'door') return NOMBRES[metodo];
	return { verbo: `pry the ${ cosa } open`, gerundio: `Prying the ${ cosa } open` };
}

function motivo(actor: Entidad, { origen, metodo }: OpcionesDeActividad): string | undefined {
	if (!origen || !metodo) return 'There\'s no lock there.';
	return motivoParaNoForzar(actor, Mapa.obtenerTile(origen), metodo);
}

export const FORZAR: DefinicionDeActividad = {
	id: 'forzar',
	verbo: NOMBRES.ganzua.verbo,
	gerundio: NOMBRES.ganzua.gerundio,
	nombresDe,
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { metodo }) => (metodo ? DURACIONES[metodo] * lentitudDe(herramientaPara(actor, CUALIDAD_DEL_METODO[metodo], 1)) : undefined),
	paso: (actor, actividad) => motivo(actor, actividad),
	pasaElTiempo: (actor: Entidad, actividad: Actividad) => {
		if (actividad.transcurrido < actividad.duracion || motivo(actor, actividad) !== undefined) return;
		const usada = herramientaPara(actor, CUALIDAD_DEL_METODO[actividad.metodo], 1);
		if (!intentarForzar(actor, Mapa.obtenerTile(actividad.origen), actividad.metodo)) {
			// Falló: el intento siguiente empieza de cero.
			actividad.transcurrido = 0;
		} else if (usada) {
			// La pata de cabra se gasta (DUD-3 de `specs/archivo/54-desgaste-y-reparacion.md`); la ganzúa no tiene durabilidad: se rompe al fallar.
			gastar(usada, actor);
		}
	},
	silenciosaAlTerminar: true,
};
