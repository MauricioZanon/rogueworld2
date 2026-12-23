import type { Actitud } from '../../../datos/esquemas/facciones';
import type Entidad from '../../../entidades/Entidad';
import { Facciones } from '../../../entidades/Facciones';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que el jugador hace en una aldea (ALDI-6 de `specs/archivo/32-aldeas-npc-y-comercio.md`): las compras y las ventas
 * (`You buy a short sword for 60 coins.`), las lecciones (`You pay the guard 15 coins for a lesson in short blades.`), la mercadería nueva de un mercader (`Aldric has new stock.`) y la
 * reputación cuando cambia la actitud de una facción (`The villagers are now hostile to you.`, `The goblins are now your allies.`). Lo de los demás actores, no. Devuelve la función que deja de
 * escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharAldea(): () => void {
	const desuscribir = [
		Eventos.suscribir('comercio', ({ actor, item, cantidad, precio, tipo }) => {
			const que = cantidad === 1 && !item.nombreComp.incontable ? conArticulo(item.nombreConCantidad(1)) : item.nombreConCantidad(cantidad);
			avisarAlJugador(actor, `You ${ tipo === 'compra' ? 'buy' : 'sell' } ${ que } for ${ monedas(precio) }.`);
		}),
		// RNU-2 de `specs/archivo/53-renovacion-del-mundo.md`.
		Eventos.suscribir('reponer', ({ mercader }) => {
			useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(`${ mercader.nombrePropio ?? `The ${ nombre(mercader) }` } has new stock.`));
		}),
		Eventos.suscribir('leccion', ({ alumno, maestro, skill, precio }) => {
			avisarAlJugador(alumno, `You pay the ${ nombre(maestro) } ${ monedas(precio) } for a lesson in ${ skill.nombre }.`);
		}),
		Eventos.suscribir('reputacion', ({ actor, faccion, actitudAntes, actitudDespues }) => {
			if (actitudAntes === actitudDespues || Facciones.esImplacable(faccion)) return;
			const deLaFaccion = Facciones.obtener(faccion)?.nombre ?? faccion;
			avisarAlJugador(actor, cambioDeActitud(deLaFaccion, actitudAntes, actitudDespues));
		}),
	];
	return () => desuscribir.forEach((dejar) => dejar());
}

/**
 * El aviso de que cambió la actitud de una facción (RB-10 de `specs/archivo/reputacion-bidireccional.md`): lo que empieza, si se
 * volvió hostil o aliada; si no, lo que terminó.
 */
function cambioDeActitud(faccion: string, antes: Actitud, despues: Actitud): string {
	if (despues === 'hostil') return `The ${ faccion } are now hostile to you.`;
	if (despues === 'aliado') return `The ${ faccion } are now your allies.`;
	return antes === 'hostil' ? `The ${ faccion } are no longer hostile to you.` : `The ${ faccion } are no longer your allies.`;
}

function avisarAlJugador(actor: Entidad, texto: string): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	if (actor === player) agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

function nombre(entidad: Entidad): string {
	return entidad.nombreComp?.nombre ?? entidad.id;
}

function monedas(cantidad: number): string {
	return `${ cantidad } ${ cantidad === 1 ? 'coin' : 'coins' }`;
}

function conArticulo(texto: string): string {
	return `${ /^[aeiou]/i.test(texto) ? 'an' : 'a' } ${ texto }`;
}
