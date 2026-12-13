import type Entidad from '../../../entidades/Entidad';
import { Facciones } from '../../../entidades/Facciones';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que el jugador hace en una aldea (ALDI-6 de `specs/archivo/aldeas-npc-y-comercio.md`): las compras y las ventas
 * (`You buy a short sword for 60 coins.`), las lecciones (`You pay the guard 15 coins for a lesson in short blades.`) y la
 * reputación que cae (`The villagers are now hostile to you.`). Lo de los demás actores, no. Devuelve la función que deja de
 * escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharAldea(): () => void {
	const desuscribir = [
		Eventos.suscribir('comercio', ({ actor, item, cantidad, precio, tipo }) => {
			const que = cantidad === 1 ? conArticulo(item.nombreConCantidad(1)) : item.nombreConCantidad(cantidad);
			avisarAlJugador(actor, `You ${ tipo === 'compra' ? 'buy' : 'sell' } ${ que } for ${ monedas(precio) }.`);
		}),
		Eventos.suscribir('leccion', ({ alumno, maestro, skill, precio }) => {
			avisarAlJugador(alumno, `You pay the ${ nombre(maestro) } ${ monedas(precio) } for a lesson in ${ skill.nombre }.`);
		}),
		Eventos.suscribir('reputacion', ({ actor, faccion, hostil }) => {
			if (!hostil) return;
			const deLaFaccion = Facciones.obtener(faccion)?.nombre ?? faccion;
			avisarAlJugador(actor, `The ${ deLaFaccion } are now hostile to you.`);
		}),
	];
	return () => desuscribir.forEach((dejar) => dejar());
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
