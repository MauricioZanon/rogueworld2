import { comoSeTrata } from '../../../entidades/efectos/tratamientos';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola cuándo empieza y cuándo termina un efecto del jugador (`You are affected by: poisoned.`), con cómo
 * se trata si es perjudicial, y cuándo uno empeora solo (`You are now infected. Treat it with a sprig of yarrow.`, HERI-3 de
 * `specs/archivo/heridas-y-enfermedades.md`). Los de los demás actores no se avisan. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharEfectos(): () => void {
	// Los de las necesidades los avisa `mensajesDeNecesidades`, con sus propias frases.
	const esElJugador = (actor: unknown, id: string): boolean => actor === useStore.getState().player && !Necesidades.esEfectoDeNecesidad(id);
	const desuscribir = [
		// Renovar uno que ya tenía (seguir parado en el fuego) no se avisa de nuevo.
		Eventos.suscribir('efectoAplicado', ({ actor, efecto, renovado }) => {
			if (!renovado && esElJugador(actor, efecto.id)) {
				const tratamiento = efecto.perjudicial ? comoSeTrata(efecto.id) : undefined;
				const texto = [`You are affected by: ${ efecto.nombre }.`, tratamiento].filter(Boolean).join(' ');
				useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
			}
		}),
		Eventos.suscribir('efectoEvoluciono', ({ actor, siguiente }) => {
			if (esElJugador(actor, siguiente.id)) {
				const texto = [`You are now ${ siguiente.nombre }.`, comoSeTrata(siguiente.id)].filter(Boolean).join(' ');
				useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
			}
		}),
		Eventos.suscribir('efectoTerminado', ({ actor, efecto }) => {
			if (esElJugador(actor, efecto.id)) {
				useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(`You are no longer affected by: ${ efecto.nombre }.`));
			}
		}),
	];
	return () => desuscribir.forEach((dejar) => dejar());
}
