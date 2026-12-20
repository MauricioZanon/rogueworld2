import Entidad from './Entidad';
import { Mana } from './magia/mana';
import { recuperarStamina } from './stamina';
import { Stats } from './stats/stats';

const MS_POR_MINUTO = 60_000;

/**
 * Suma la salud que el actor regenera en `milisegundos` de juego: `salud.regeneracion` puntos por minuto, sin pasar
 * de la máxima efectiva (`saludMaxima`). Depende del reloj y no de los turnos: una acción que cuesta el doble regenera el doble. La salud
 * puede quedar con decimales (la vista la redondea). Un actor muerto o sin salud no cambia. También recupera el maná
 * (MAN-3 de `specs/archivo/34-mana-y-hechizos.md`) y la stamina (STM-3 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`), aunque la vida esté llena.
 */
export function regenerar(actor: Entidad, milisegundos: number): void {
	const salud = actor.statsComp?.salud;
	if (!salud || salud.actual <= 0) return;
	Mana.recuperar(actor, milisegundos);
	recuperarStamina(actor, milisegundos);
	if (!salud.regeneracion) return;
	const maxima = Stats.valor(actor, 'saludMaxima');
	if (salud.actual >= maxima) return;
	salud.actual = Math.min(maxima, salud.actual + (salud.regeneracion * milisegundos / MS_POR_MINUTO));
}
