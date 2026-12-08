import Entidad from './Entidad';

const MS_POR_MINUTO = 60_000;

/**
 * Suma la salud que el actor regenera en `milisegundos` de juego: `salud.regeneracion` puntos por minuto, sin pasar
 * de la máxima. Depende del reloj y no de los turnos: una acción que cuesta el doble regenera el doble. La salud
 * puede quedar con decimales (la vista la redondea). Un actor muerto o sin salud no cambia.
 */
export function regenerar(actor: Entidad, milisegundos: number): void {
	const salud = actor.statsComp?.salud;
	if (!salud || !salud.regeneracion || salud.actual <= 0 || salud.actual >= salud.max) return;
	salud.actual = Math.min(salud.max, salud.actual + (salud.regeneracion * milisegundos / MS_POR_MINUTO));
}
