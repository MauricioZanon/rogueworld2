import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { cerrarPuerta, avisar, intentarAqui, mirar, moverse } from './accionesDelJugador';
import { abrirInventario } from './controlInventario';
import { DIRECCION_DE_COMANDO, IDS_COMANDOS, IdComando, mostrarTecla, teclasDe } from './teclas';

export type GrupoDeComandos = 'Moverse' | 'Acciones' | 'Interfaz';

/** Algo que el jugador puede pedir. El teclado, los botones, los menús y la ayuda usan este mismo registro. */
export type Comando = {
	id: IdComando;
	/** Cómo se muestra en botones, menús y la ayuda. */
	nombre: string;
	grupo: GrupoDeComandos;
	ejecutar: () => void;
};

function moverseCon(id: IdComando): () => void {
	return () => moverse(DIRECCION_DE_COMANDO[id]);
}

export const COMANDOS: Readonly<Record<IdComando, Comando>> = {
	mover_norte: { id: 'mover_norte', nombre: 'Norte', grupo: 'Moverse', ejecutar: moverseCon('mover_norte') },
	mover_noreste: { id: 'mover_noreste', nombre: 'Noreste', grupo: 'Moverse', ejecutar: moverseCon('mover_noreste') },
	mover_este: { id: 'mover_este', nombre: 'Este', grupo: 'Moverse', ejecutar: moverseCon('mover_este') },
	mover_sudeste: { id: 'mover_sudeste', nombre: 'Sudeste', grupo: 'Moverse', ejecutar: moverseCon('mover_sudeste') },
	mover_sur: { id: 'mover_sur', nombre: 'Sur', grupo: 'Moverse', ejecutar: moverseCon('mover_sur') },
	mover_sudoeste: { id: 'mover_sudoeste', nombre: 'Sudoeste', grupo: 'Moverse', ejecutar: moverseCon('mover_sudoeste') },
	mover_oeste: { id: 'mover_oeste', nombre: 'Oeste', grupo: 'Moverse', ejecutar: moverseCon('mover_oeste') },
	mover_noroeste: { id: 'mover_noroeste', nombre: 'Noroeste', grupo: 'Moverse', ejecutar: moverseCon('mover_noroeste') },
	esperar: { id: 'esperar', nombre: 'Esperar', grupo: 'Acciones', ejecutar: () => intentarAqui('esperar') },
	recoger: { id: 'recoger', nombre: 'Recoger', grupo: 'Acciones', ejecutar: () => intentarAqui('recoger') },
	soltar: { id: 'soltar', nombre: 'Soltar', grupo: 'Acciones', ejecutar: () => abrirInventario('soltar') },
	cerrar: { id: 'cerrar', nombre: 'Cerrar una puerta', grupo: 'Acciones', ejecutar: cerrarPuerta },
	subir: { id: 'subir', nombre: 'Subir', grupo: 'Acciones', ejecutar: () => intentarAqui('subir') },
	bajar: { id: 'bajar', nombre: 'Bajar', grupo: 'Acciones', ejecutar: () => intentarAqui('bajar') },
	inventario: { id: 'inventario', nombre: 'Inventario', grupo: 'Interfaz', ejecutar: () => abrirInventario('ver') },
	mirar: { id: 'mirar', nombre: 'Mirar', grupo: 'Interfaz', ejecutar: mirarDesdeElJugador },
	ayuda: { id: 'ayuda', nombre: 'Ayuda', grupo: 'Interfaz', ejecutar: mostrarAyuda },
};

/** Entra en el modo mirar con el cursor sobre el jugador. Con la partida terminada, no. */
function mirarDesdeElJugador(): void {
	if (EventManager.partidaTerminada()) return;
	mirar(useStore.getState().player.posicion);
}

const GRUPOS: GrupoDeComandos[] = ['Moverse', 'Acciones', 'Interfaz'];

/**
 * Por ahora, la ayuda escribe las teclas en la consola, un mensaje por grupo (la ventana de ayuda llega con la
 * especificación 6 de `specs/interfaz-accesible.md`). Sale del registro: un comando nuevo aparece solo.
 */
function mostrarAyuda(): void {
	const lineas = GRUPOS.map((grupo) => {
		const comandos = IDS_COMANDOS.map((id) => COMANDOS[id]).filter((comando) => comando.grupo === grupo);
		return `${ grupo }: ${ comandos.map((c) => `${ c.nombre }: ${ teclasDe(c.id).map(mostrarTecla).join(' ') }`).join(' · ') }`;
	});
	lineas.unshift('Teclas (con el mouse: clic en el mapa para caminar; Esc sale de cualquier modo o ventana y, si no hay ninguno, abandona la partida):');
	// Los mensajes nuevos van arriba: se agregan al revés para que se lean en orden.
	[...lineas].reverse().forEach(avisar);
}
