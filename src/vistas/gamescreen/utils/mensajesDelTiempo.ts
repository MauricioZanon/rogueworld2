import { IdTiempo } from '../../../mapa/meteorologia/meteorologia';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/** Lo que dice la consola cuando empieza cada tiempo (CLII-2 de `specs/archivo/31-clima-y-temperatura.md`). */
const AL_EMPEZAR: Record<IdTiempo, string> = {
	despejado: 'The sky clears.',
	nublado: 'Clouds gather.',
	niebla: 'Fog rolls in.',
	lluvia: 'It starts to rain.',
	tormenta: 'A storm breaks out.',
	nieve: 'It starts to snow.',
	ventisca: 'A blizzard sets in.',
};

/** Lo que dice cuando termina, si lo que sigue es más tranquilo (despejado o nublado). */
const AL_TERMINAR: Partial<Record<IdTiempo, string>> = {
	niebla: 'The fog lifts.',
	lluvia: 'The rain stops.',
	tormenta: 'The storm passes.',
	nieve: 'It stops snowing.',
	ventisca: 'The blizzard dies down.',
};

/** Lo que pasa a ser más tranquilo: con estos, se avisa que terminó lo anterior. */
const TRANQUILOS: readonly IdTiempo[] = ['despejado', 'nublado'];

/** La frase de la consola para un cambio del tiempo. */
export function textoDelCambioDelTiempo(anterior: IdTiempo, actual: IdTiempo): string {
	if (TRANQUILOS.includes(actual) && AL_TERMINAR[anterior]) return AL_TERMINAR[anterior];
	return AL_EMPEZAR[actual];
}

/**
 * Publica en la consola cada cambio del tiempo donde está el jugador (`cambioDelTiempo`): `It starts to rain.`, `The fog lifts.`.
 * Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharElTiempo(): () => void {
	return Eventos.suscribir('cambioDelTiempo', ({ actor, anterior, actual }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor === player) agregarMensajeALaConsola(MensajeConsola.aviso(textoDelCambioDelTiempo(anterior, actual)));
	});
}
