import Mapa from '../../mapa/Mapa';
import { peces } from '../../mapa/pesca/pesca';
import type Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import type Entidad from '../Entidad';
import { Anzuelo, encarnar, intentar, MINUTOS_POR_INTENTO, motivoParaNoPescar } from '../pesca';
import { IDS_SKILLS } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';
import { motivoPorLosEfectos } from './descansar';
import { ACELERACION_AL_ESPERAR } from './esperar';

/**
 * Pescar (spec `specs/archivo/67-pesca-y-botes.md`, PSC-4): dura las horas que se eligen, con un intento cada `MINUTOS_POR_INTENTO`. `origen` es el
 * agua. La carnada se pone en el anzuelo (se gasta) al empezar cada intento, y queda ahí si algo la interrumpe. Es larga: avanza en pasos
 * grandes.
 */

const MS_POR_MINUTO = 60_000;
const MS_POR_INTENTO = MINUTOS_POR_INTENTO * MS_POR_MINUTO;
/** Cuántos segundos de caña dan un punto de práctica, pique o no (PSC-2). */
export const SEGUNDOS_POR_PUNTO_DE_PRACTICA = 1080;
/** Las horas que ofrece la ventana para pescar. */
export const HORAS_DE_PESCA: readonly number[] = [1, 2, 4, 8, 12];
/** Lo menos y lo más que se pesca de una vez. */
export const MINIMO_DE_PESCA = MS_POR_INTENTO;
export const MAXIMO_DE_PESCA = 24 * 60 * MS_POR_MINUTO;

/** Lo que lleva la pesca: las piezas que sacó, los ms del intento en curso y lo que hay en el anzuelo. */
export type EstadoDeLaPesca = Anzuelo & { piezas: number; intento: number };

function motivo(actor: Entidad, { origen }: OpcionesDeActividad): string | undefined {
	const porLosEfectos = motivoPorLosEfectos(actor, 'fish');
	if (porLosEfectos) return porLosEfectos;
	return origen ? motivoParaNoPescar(actor, Mapa.obtenerTile(origen)) : 'There\'s no water there.';
}

/** El agua donde pesca y lo que lleva. */
function estadoDe({ origen, pesca }: Actividad): { tile: Tile; pesca: EstadoDeLaPesca } {
	return { tile: Mapa.obtenerTile(origen), pesca };
}

export const PESCAR: DefinicionDeActividad = {
	id: 'pescar',
	verbo: 'fish',
	gerundio: 'Fishing',
	larga: true,
	aceleracion: ACELERACION_AL_ESPERAR,
	motivoParaNoHacer: (actor, opciones) => {
		const { duracion } = opciones;
		if (duracion === undefined || duracion < MINIMO_DE_PESCA || duracion > MAXIMO_DE_PESCA) return 'You can fish between ten minutes and a day.';
		return motivo(actor, opciones);
	},
	alEmpezar: (actor, actividad) => {
		actividad.pesca = { piezas: 0, intento: 0 };
		encarnar(actor, Mapa.obtenerTile(actividad.origen), actividad.pesca);
	},
	// Se rompió la caña, se cerró el hoyo, los peces se fueron.
	paso: (actor, actividad) => motivo(actor, actividad),
	pasaElTiempo: (actor, actividad, milisegundos) => {
		const { tile, pesca } = estadoDe(actividad);
		pesca.intento += milisegundos;
		Skills.practicar(actor, IDS_SKILLS.pesca, milisegundos / 1000 / SEGUNDOS_POR_PUNTO_DE_PRACTICA);
		while (pesca.intento >= MS_POR_INTENTO && motivo(actor, actividad) === undefined) {
			pesca.intento -= MS_POR_INTENTO;
			if (intentar(actor, tile, pesca)) pesca.piezas++;
			// Sin peces no hay nada más que esperar: termina ahora.
			if (peces(tile.posicion) === 0) actividad.duracion = actividad.transcurrido;
			if (actividad.transcurrido < actividad.duracion) encarnar(actor, tile, pesca);
		}
	},
	alTerminar: (actor, actividad) => {
		const { tile } = estadoDe(actividad);
		if (peces(tile.posicion) === 0) Eventos.emitir('sinPeces', { actor, tile });
	},
};
