import type { NovedadDelGanado } from '../../../mapa/corrales';
import Definiciones from '../../../entidades/Definiciones';
import type Entidad from '../../../entidades/Entidad';
import { unidadDe } from '../../../entidades/herramientas';
import { nombreDe } from '../../../entidades/monturas';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { COLORES_CONSOLA, MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo de los animales que se amansan (GNI-3 de `specs/archivo/68-domar-y-criar.md`): lo que comieron, el que quedó manso, lo que
 * dieron y los que nacieron, murieron o se fueron. Devuelve la función que deja de escuchar.
 */
export function escucharGanado(): () => void {
	const dejarDeEscuchar = [
		Eventos.suscribir('alimentado', ({ actor, animal, item, enElSuelo }) => {
			if (!esElJugador(actor)) return;
			const que = unidadDe(item.nombreComp);
			if (!enElSuelo) publicar(`The ${ nombreDe(animal) } eats ${ que } from your hand.`);
			else if (actor.visionComp?.tilesVisibles && [...actor.visionComp.tilesVisibles].some((tile) => tile.actor === animal)) {
				publicar(`The ${ nombreDe(animal) } eats ${ que } off the ground.`);
			}
		}),
		Eventos.suscribir('amansado', ({ actor, jefe }) => {
			if (esElJugador(jefe)) publicar(`The ${ nombreDe(actor) } is no longer afraid of you.`, COLORES_CONSOLA.bueno);
		}),
		Eventos.suscribir('ganadoComprado', ({ actor, animal, precio }) => {
			if (esElJugador(actor)) publicar(`You buy a ${ nombreDe(animal) } for ${ precio } coins.`);
		}),
		Eventos.suscribir('sacado', ({ actor, animal, id, cantidad, enElSuelo }) => {
			if (!esElJugador(actor)) return;
			const { nombre, plural } = Definiciones.obtener(id).nombreComp;
			publicar(`You ${ animal.produce.accion.verbo.toLowerCase() } the ${ nombreDe(animal) }: ${ cantidad } ${ cantidad === 1 ? nombre : plural ?? nombre }${ enElSuelo ? ', part of it on the ground' : '' }.`);
		}),
		Eventos.suscribir('faenado', ({ actor, animal }) => {
			if (esElJugador(actor)) publicar(`You slaughter the ${ nombreDe(animal) }.`);
		}),
		Eventos.suscribir('novedadesDelGanado', ({ jefe, novedades, ausente }) => {
			if (esElJugador(jefe)) novedades.forEach((novedad) => publicar(textoDeLaNovedad(novedad, ausente), novedad.tipo === 'nacio' ? COLORES_CONSOLA.bueno : COLORES_CONSOLA.malo));
		}),
	];
	return () => dejarDeEscuchar.forEach((dejar) => dejar());
}

const NUMEROS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** `Your sheep had a lamb while you were away.`, `Two hens starved.`, `A goat left the open pen, looking for food.` */
export function textoDeLaNovedad({ tipo, especie, cantidad }: NovedadDelGanado, ausente: boolean): string {
	const { nombre, plural } = especie.nombreComp;
	const mientras = ausente ? ' while you were away' : '';
	if (tipo === 'nacio') {
		const { cria } = especie.ganado;
		return `Your ${ plural ?? `${ nombre }s` } had ${ cantidad === 1 ? `a ${ cria.nombre }` : `${ cantidad } ${ cria.plural }` }${ mientras }.`;
	}
	const quienes = cantidad === 1 ? `A ${ nombre }` : `${ NUMEROS[cantidad] ?? cantidad } ${ plural ?? `${ nombre }s` }`;
	return tipo === 'murio' ? `${ quienes } starved.` : `${ quienes } left the open pen, looking for food.`;
}

function esElJugador(actor: Entidad): boolean {
	return actor === useStore.getState().player;
}

function publicar(texto: string, color?: string): void {
	useStore.getState().agregarMensajeALaConsola(color ? MensajeConsola.resaltado(texto, [], { color }) : MensajeConsola.aviso(texto));
}
