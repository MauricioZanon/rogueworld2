import { Efectos } from './efectos/Efectos';
import type Entidad from './Entidad';
import { avanzarLuces } from './luces';
import { Necesidades } from './necesidades/Necesidades';
import { regenerar } from './regeneracion';
import { llenarStamina } from './stamina';

/**
 * Lo que depende del reloj de un actor, por un tiempo en que no actuó (spec `specs/archivo/52-partidas-largas.md`, PLT-2): regenera
 * (la salud, el maná, la stamina, las partes del cuerpo y el dolor: ver `regenerar`) y avanzan sus efectos, sus
 * necesidades y sus luces, en el mismo orden que al reprogramarlo. No consume números aleatorios. La usan el `EventManager`
 * al despertar a un dormido (que además descansó: `descansado`, se le llena la stamina) y con los actores que no dan
 * todos sus turnos en un paso grande.
 */
export function ponerAlDia(actor: Entidad, milisegundos: number, { descansado = false } = {}): void {
	if (milisegundos <= 0) return;
	regenerar(actor, milisegundos);
	// Descansó mientras dormía (STM-3 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`).
	if (descansado) llenarStamina(actor);
	Efectos.avanzar(actor, milisegundos);
	if (actor.aiComp?.estaActivo !== false) Necesidades.avanzar(actor, milisegundos);
	if (actor.aiComp?.estaActivo !== false) avanzarLuces(actor, milisegundos);
}
