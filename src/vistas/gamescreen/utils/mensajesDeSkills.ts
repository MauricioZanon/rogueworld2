import type Entidad from '../../../entidades/Entidad';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { COLORES_CONSOLA, MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola cuándo descubre una skill el jugador (`You discover a new skill: short blades.`, MEN-4 de
 * `specs/mejoras-menores.md`) y cuándo le sube (`Your short blades skill rises to 2.`, SKI-3), en el color de lo bueno (COLC-3 de
 * `specs/archivo/mejoras-de-interfaz.md`). Las de los demás actores no se avisan. Devuelve la función que deja de escuchar (para el
 * `useEffect` de la pantalla de juego).
 */
export function escucharSkills(): () => void {
	const avisar = (actor: Entidad, texto: string): void => {
		if (actor !== useStore.getState().player) return;
		useStore.getState().agregarMensajeALaConsola(MensajeConsola.resaltado(texto, [], { color: COLORES_CONSOLA.bueno }));
	};
	const dejarDeEscuchar = [
		Eventos.suscribir('skillDescubierta', ({ actor, skill }) => avisar(actor, `You discover a new skill: ${ skill.nombre }.`)),
		Eventos.suscribir('skillSubio', ({ actor, skill, nivel }) => avisar(actor, `Your ${ skill.nombre } skill rises to ${ nivel }.`)),
	];
	return () => dejarDeEscuchar.forEach((dejar) => dejar());
}
