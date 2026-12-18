import type Entidad from '../Entidad';

/**
 * Si el actor está durmiendo: tiene la actividad `dormir` en curso (spec `specs/archivo/15-necesidades.md`, DOR-2). No es lo
 * mismo que estar dormido para la simulación (`EventManager.estaDormido`: lejos del jugador, sin actuar). Sin
 * dependencias: lo usan `Necesidades`, la vista y la IA sin ciclos con `Actividades`.
 */
export function duerme(actor: Entidad): boolean {
	return actor.actividad?.id === 'dormir' && actor.actividad.pausa === undefined;
}
