import { duerme } from './actividades/durmiendo';
import { duermeElNPC } from './AI-states/rutina';
import { curarPartes } from './cuerpo';
import { bajarDolor } from './dolor';
import Entidad from './Entidad';
import { Mana } from './magia/mana';
import { recuperarStamina } from './stamina';
import { Stats } from './stats/stats';

const MS_POR_MINUTO = 60_000;

/** Por cuánto se multiplica la regeneración de la vida durmiendo (CUR-3 de `specs/archivo/50-partes-del-cuerpo.md`). */
export const REGENERACION_DURMIENDO = 3;

/**
 * Suma la salud que el actor regenera en `milisegundos` de juego: `salud.regeneracion` puntos por minuto, sin pasar
 * de la máxima efectiva (`saludMaxima`). Depende del reloj y no de los turnos: una acción que cuesta el doble regenera el doble. La salud
 * puede quedar con decimales (la vista la redondea). Un actor muerto o sin salud no cambia. También recupera el maná
 * (MAN-3 de `specs/archivo/34-mana-y-hechizos.md`) y la stamina (STM-3 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`), aunque la vida esté llena, cura sus
 * partes (CUR-1 de `specs/archivo/50-partes-del-cuerpo.md`) y le baja el dolor (DLR-2). Durmiendo, la vida y las partes se curan más rápido.
 */
export function regenerar(actor: Entidad, milisegundos: number): void {
	const salud = actor.statsComp?.salud;
	if (!salud || salud.actual <= 0) return;
	Mana.recuperar(actor, milisegundos);
	recuperarStamina(actor, milisegundos);
	const durmiendo = duerme(actor) || duermeElNPC(actor);
	curarPartes(actor, milisegundos, durmiendo);
	bajarDolor(actor, milisegundos);
	if (!salud.regeneracion) return;
	const maxima = Stats.valor(actor, 'saludMaxima');
	if (salud.actual >= maxima) return;
	salud.actual = Math.min(maxima, salud.actual + (salud.regeneracion * (durmiendo ? REGENERACION_DURMIENDO : 1) * milisegundos / MS_POR_MINUTO));
}
