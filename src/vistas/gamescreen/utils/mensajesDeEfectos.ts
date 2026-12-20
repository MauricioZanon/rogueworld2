import { comoSeTrata } from '../../../entidades/efectos/tratamientos';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { esEfectoDeStamina } from '../../../entidades/stamina';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import type { DatosEfecto } from '../../../datos/esquemas/efectos';
import { COLORES_CONSOLA, MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola cuándo empieza y cuándo termina un efecto del jugador (`You are affected by: poisoned.`), con cómo
 * se trata si es perjudicial, y cuándo uno empeora solo (`You are now infected. Treat it with a sprig of yarrow.`, HERI-3 de
 * `specs/archivo/19-heridas-y-enfermedades.md`). Los de los demás actores no se avisan. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharEfectos(): () => void {
	// Los de las necesidades los avisa `mensajesDeNecesidades`, con sus propias frases; los de la stamina van y vienen en cada pelea: los
	// muestra el sidebar.
	const esElJugador = (actor: unknown, id: string): boolean => actor === useStore.getState().player && !Necesidades.esEfectoDeNecesidad(id) && !esEfectoDeStamina(id);
	const desuscribir = [
		// Renovar uno que ya tenía (seguir parado en el fuego) no se avisa de nuevo.
		Eventos.suscribir('efectoAplicado', ({ actor, efecto, renovado }) => {
			if (!renovado && esElJugador(actor, efecto.id)) {
				const tratamiento = efecto.perjudicial ? comoSeTrata(efecto.id) : undefined;
				const texto = [`You are affected by: ${ efecto.nombre }.`, tratamiento].filter(Boolean).join(' ');
				useStore.getState().agregarMensajeALaConsola(conElEfecto(texto, efecto, efecto.perjudicial ? COLORES_CONSOLA.malo : COLORES_CONSOLA.bueno));
			}
		}),
		Eventos.suscribir('efectoEvoluciono', ({ actor, siguiente }) => {
			if (esElJugador(actor, siguiente.id)) {
				const texto = [`You are now ${ siguiente.nombre }.`, comoSeTrata(siguiente.id)].filter(Boolean).join(' ');
				useStore.getState().agregarMensajeALaConsola(conElEfecto(texto, siguiente, siguiente.perjudicial ? COLORES_CONSOLA.malo : COLORES_CONSOLA.bueno));
			}
		}),
		Eventos.suscribir('efectoTerminado', ({ actor, efecto }) => {
			if (esElJugador(actor, efecto.id)) {
				// Que se le pase uno perjudicial es bueno; uno beneficioso, se dice sin color.
				const texto = `You are no longer affected by: ${ efecto.nombre }.`;
				useStore.getState().agregarMensajeALaConsola(efecto.perjudicial ? conElEfecto(texto, efecto, COLORES_CONSOLA.bueno) : MensajeConsola.aviso(texto));
			}
		}),
	];
	return () => desuscribir.forEach((dejar) => dejar());
}

/** El nombre del efecto resaltado en ese color: el de lo malo si es perjudicial, el de lo bueno si no (COLC-3 de `specs/archivo/mejoras-de-interfaz.md`). */
function conElEfecto(texto: string, efecto: DatosEfecto, color: string): MensajeConsola {
	return MensajeConsola.resaltado(texto, [{ texto: efecto.nombre, estilos: { color } }]);
}
