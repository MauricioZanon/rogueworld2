import type Entidad from '../Entidad';
import { Stats } from '../stats/stats';

const MS_POR_MINUTO = 60_000;

/**
 * El maná (spec `specs/archivo/34-mana-y-hechizos.md`, punto 1): el máximo y la recuperación son stats derivados (`manaMaximo`,
 * `regeneracionDeMana`); el actual es estado del actor (`mana`), que sin el campo está lleno y se lee recortado al máximo:
 * si el máximo baja, el actual baja con él sin guardar nada.
 */
export const Mana = {

	maximo(actor: Entidad): number {
		return Stats.valor(actor, 'manaMaximo');
	},

	/** El maná que tiene, con decimales: el guardado, sin pasar del máximo, o el máximo sin el campo. */
	actual(actor: Entidad): number {
		const maximo = Mana.maximo(actor);
		return actor.mana === undefined ? maximo : Math.min(actor.mana, maximo);
	},

	/** Le resta maná, sin bajar de 0. */
	gastar(actor: Entidad, cantidad: number): void {
		actor.mana = Math.max(0, Mana.actual(actor) - cantidad);
	},

	/** Le suma lo que recupera en `milisegundos` de juego (`regeneracionDeMana` por minuto), sin pasar del máximo. */
	recuperar(actor: Entidad, milisegundos: number): void {
		if (actor.mana === undefined) return;
		const recuperado = Mana.actual(actor) + (Stats.valor(actor, 'regeneracionDeMana') * milisegundos / MS_POR_MINUTO);
		if (recuperado >= Mana.maximo(actor)) {
			Mana.llenar(actor);
		} else {
			actor.mana = recuperado;
		}
	},

	/** Le suma maná, sin pasar del máximo (la poción de maná). */
	sumar(actor: Entidad, cantidad: number): void {
		const total = Mana.actual(actor) + cantidad;
		if (total >= Mana.maximo(actor)) {
			Mana.llenar(actor);
		} else {
			actor.mana = total;
		}
	},

	llenar(actor: Entidad): void {
		delete actor.mana;
	},

};
