import { nombreDelDesarmable } from '../../../entidades/construccion/desarmar';
import type Entidad from '../../../entidades/Entidad';
import type Item from '../../../entidades/Item';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';
import { enumerar } from './mensajesDeRecoleccion';

/**
 * Publica en la consola lo que desarma el jugador (`specs/archivo/23-construccion-y-muebles.md`): `You take apart the straw
 * bed: a log.` y, si algo no le entró, dónde quedó. Lo construido ya lo avisa `mensajesDeCrafteo`. Devuelve la función
 * que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharDesarmados(): () => void {
	return Eventos.suscribir('desarmar', ({ actor, definicion, obtenidos, enElSuelo }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		agregarMensajeALaConsola(MensajeConsola.aviso(mensajeDeDesarmar(definicion, obtenidos, enElSuelo)));
	});
}

/** El mensaje de lo que desarmó el jugador: qué, lo que recibió y lo que quedó en el suelo. */
export function mensajeDeDesarmar(definicion: Entidad, obtenidos: Item[], enElSuelo: Item[]): string {
	const accion = `You take apart the ${ nombreDelDesarmable(definicion.id) }`;
	const recibido = obtenidos.length ? `${ accion }: ${ enumerar(obtenidos) }.` : `${ accion }.`;
	return enElSuelo.length ? `${ recibido } You can't carry ${ enumerar(enElSuelo) }: it's on the ground.` : recibido;
}
