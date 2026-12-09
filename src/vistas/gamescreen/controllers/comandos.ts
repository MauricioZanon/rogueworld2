import { VentanaAbierta, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { cerrarPuerta, intentarAqui, mirar, moverse, retomarActividad } from './accionesDelJugador';
import { abrirEquipo } from './controlEquipo';
import { abrirInventario } from './controlInventario';
import { DIRECCION_DE_COMANDO, IDS_COMANDOS, IdComando } from './teclas';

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
	descansar: { id: 'descansar', nombre: 'Descansar', grupo: 'Acciones', ejecutar: abrirDescansar },
	retomar: { id: 'retomar', nombre: 'Retomar', grupo: 'Acciones', ejecutar: retomarActividad },
	recoger: { id: 'recoger', nombre: 'Recoger', grupo: 'Acciones', ejecutar: () => intentarAqui('recoger') },
	usar: { id: 'usar', nombre: 'Usar', grupo: 'Acciones', ejecutar: () => abrirInventario('usar') },
	comer: { id: 'comer', nombre: 'Comer o beber', grupo: 'Acciones', ejecutar: () => abrirInventario('comer') },
	soltar: { id: 'soltar', nombre: 'Soltar', grupo: 'Acciones', ejecutar: () => abrirInventario('soltar') },
	cerrar: { id: 'cerrar', nombre: 'Cerrar una puerta', grupo: 'Acciones', ejecutar: cerrarPuerta },
	subir: { id: 'subir', nombre: 'Subir', grupo: 'Acciones', ejecutar: () => intentarAqui('subir') },
	bajar: { id: 'bajar', nombre: 'Bajar', grupo: 'Acciones', ejecutar: () => intentarAqui('bajar') },
	inventario: { id: 'inventario', nombre: 'Inventario', grupo: 'Interfaz', ejecutar: () => abrirInventario('ver') },
	equipo: { id: 'equipo', nombre: 'Equipo', grupo: 'Interfaz', ejecutar: abrirEquipo },
	personaje: { id: 'personaje', nombre: 'Personaje', grupo: 'Interfaz', ejecutar: () => abrirVentana({ tipo: 'personaje' }) },
	mirar: { id: 'mirar', nombre: 'Mirar', grupo: 'Interfaz', ejecutar: mirarDesdeElJugador },
	ayuda: { id: 'ayuda', nombre: 'Ayuda', grupo: 'Interfaz', ejecutar: () => abrirVentana({ tipo: 'ayuda' }) },
	opciones: { id: 'opciones', nombre: 'Opciones', grupo: 'Interfaz', ejecutar: () => abrirVentana({ tipo: 'opciones' }) },
};

/** Los grupos en el orden en que se muestran (la ayuda, las opciones). */
export const GRUPOS_DE_COMANDOS: readonly GrupoDeComandos[] = ['Moverse', 'Acciones', 'Interfaz'];

/** Los comandos del grupo, en el orden del registro (`IDS_COMANDOS`). */
export function comandosDelGrupo(grupo: GrupoDeComandos): Comando[] {
	return IDS_COMANDOS.map((id) => COMANDOS[id]).filter((comando) => comando.grupo === grupo);
}

/** Entra en el modo mirar con el cursor sobre el jugador. Con la partida terminada, no. */
function mirarDesdeElJugador(): void {
	if (EventManager.partidaTerminada()) return;
	mirar(useStore.getState().player.posicion);
}

/** La ventana para elegir cuánto descansar (ACTI-4). Con la partida terminada, no. */
function abrirDescansar(): void {
	if (EventManager.partidaTerminada()) return;
	abrirVentana({ tipo: 'descansar' });
}

/** La ayuda, las opciones y el personaje se abren también con la partida terminada (PANT-4): solo muestran. */
function abrirVentana(ventana: VentanaAbierta): void {
	useStore.getState().setVentana(ventana);
}
