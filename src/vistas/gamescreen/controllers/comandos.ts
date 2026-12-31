import { abrirOrdenes } from './controlOrdenes';
import { VentanaAbierta, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import {
	alternarCorrer, alternarLuz, alternarSigilo, beberAgua, cerrarPuerta, desarmarCerca, dormir, intentarAqui, mirar, moverse, prenderFuego, recogerAqui, recolectarCerca, retomarActividad
} from './accionesDelJugador';
import { empezarADisparar } from './apuntar';
import { abrirContenedores } from './controlContenedores';
import { abrirConstruccion, abrirCrafteo } from './controlCrafteo';
import { abrirEquipo } from './controlEquipo';
import { abrirInventario } from './controlInventario';
import { abrirHechizos, lanzarDeLaBarra } from './lanzar';
import { interactuarCerca } from './menuContextual';
import { abrirDebug } from './controlDebug';
import { abrirEnciclopedia } from './controlEnciclopedia';
import { DIRECCION_DE_COMANDO, IDS_COMANDOS, IdComando, comandoDisponible } from './teclas';

export type GrupoDeComandos = 'Movement' | 'Actions' | 'Interface' | 'Debug';

/** Algo que el jugador puede pedir. El teclado, los botones, los menús y la ayuda usan este mismo registro. */
export type Comando = {
	id: IdComando;
	/** Cómo se muestra en botones, menús y la ayuda. */
	nombre: string;
	grupo: GrupoDeComandos;
	ejecutar: () => void;
};

/** El hechizo en ese lugar de la barra de hechizos (HEZI-2 de `specs/archivo/34-mana-y-hechizos.md`), del 1 al 9. */
function hechizoDeLaBarra(numero: number): Comando {
	const id = `hechizo_${ numero }` as IdComando;
	return { id, nombre: `Spell ${ numero }`, grupo: 'Actions', ejecutar: () => lanzarDeLaBarra(numero) };
}

function moverseCon(id: IdComando): () => void {
	return () => moverse(DIRECCION_DE_COMANDO[id]);
}

export const COMANDOS: Readonly<Record<IdComando, Comando>> = {
	mover_norte: { id: 'mover_norte', nombre: 'North', grupo: 'Movement', ejecutar: moverseCon('mover_norte') },
	mover_noreste: { id: 'mover_noreste', nombre: 'Northeast', grupo: 'Movement', ejecutar: moverseCon('mover_noreste') },
	mover_este: { id: 'mover_este', nombre: 'East', grupo: 'Movement', ejecutar: moverseCon('mover_este') },
	mover_sudeste: { id: 'mover_sudeste', nombre: 'Southeast', grupo: 'Movement', ejecutar: moverseCon('mover_sudeste') },
	mover_sur: { id: 'mover_sur', nombre: 'South', grupo: 'Movement', ejecutar: moverseCon('mover_sur') },
	mover_sudoeste: { id: 'mover_sudoeste', nombre: 'Southwest', grupo: 'Movement', ejecutar: moverseCon('mover_sudoeste') },
	mover_oeste: { id: 'mover_oeste', nombre: 'West', grupo: 'Movement', ejecutar: moverseCon('mover_oeste') },
	mover_noroeste: { id: 'mover_noroeste', nombre: 'Northwest', grupo: 'Movement', ejecutar: moverseCon('mover_noroeste') },
	esperar: { id: 'esperar', nombre: 'Wait a turn', grupo: 'Actions', ejecutar: () => intentarAqui('esperar') },
	// Esperar un rato o hasta el amanecer (PLW-2 de `specs/archivo/52-partidas-largas.md`).
	esperarUnRato: { id: 'esperarUnRato', nombre: 'Wait', grupo: 'Actions', ejecutar: abrirEsperar },
	descansar: { id: 'descansar', nombre: 'Rest', grupo: 'Actions', ejecutar: abrirDescansar },
	dormir: { id: 'dormir', nombre: 'Sleep', grupo: 'Actions', ejecutar: dormir },
	retomar: { id: 'retomar', nombre: 'Resume', grupo: 'Actions', ejecutar: retomarActividad },
	recoger: { id: 'recoger', nombre: 'Pick up', grupo: 'Actions', ejecutar: recogerAqui },
	transferir: { id: 'transferir', nombre: 'Move items', grupo: 'Actions', ejecutar: () => abrirContenedores() },
	disparar: { id: 'disparar', nombre: 'Fire', grupo: 'Actions', ejecutar: empezarADisparar },
	arrojar: { id: 'arrojar', nombre: 'Throw', grupo: 'Actions', ejecutar: () => abrirInventario('arrojar') },
	lanzar: { id: 'lanzar', nombre: 'Cast', grupo: 'Actions', ejecutar: abrirHechizos },
	usar: { id: 'usar', nombre: 'Use', grupo: 'Actions', ejecutar: () => abrirInventario('usar') },
	comer: { id: 'comer', nombre: 'Eat or drink', grupo: 'Actions', ejecutar: () => abrirInventario('comer') },
	beber: { id: 'beber', nombre: 'Drink water', grupo: 'Actions', ejecutar: beberAgua },
	luz: { id: 'luz', nombre: 'Light / put out', grupo: 'Actions', ejecutar: alternarLuz },
	incendiar: { id: 'incendiar', nombre: 'Set fire', grupo: 'Actions', ejecutar: prenderFuego },
	recolectar: { id: 'recolectar', nombre: 'Gather', grupo: 'Actions', ejecutar: recolectarCerca },
	craftear: { id: 'craftear', nombre: 'Craft', grupo: 'Actions', ejecutar: abrirCrafteo },
	construir: { id: 'construir', nombre: 'Build', grupo: 'Actions', ejecutar: abrirConstruccion },
	desarmar: { id: 'desarmar', nombre: 'Take apart', grupo: 'Actions', ejecutar: desarmarCerca },
	interactuar: { id: 'interactuar', nombre: 'Interact', grupo: 'Actions', ejecutar: interactuarCerca },
	soltar: { id: 'soltar', nombre: 'Drop', grupo: 'Actions', ejecutar: () => abrirInventario('soltar') },
	cerrar: { id: 'cerrar', nombre: 'Close a door', grupo: 'Actions', ejecutar: cerrarPuerta },
	subir: { id: 'subir', nombre: 'Go up', grupo: 'Actions', ejecutar: () => intentarAqui('subir') },
	bajar: { id: 'bajar', nombre: 'Go down', grupo: 'Actions', ejecutar: () => intentarAqui('bajar') },
	// El modo sigiloso (SIGI-1 de `specs/archivo/39-sigilo.md`): andando sigiloso, el menú de acciones lo llama `Stop sneaking` (`nombreEnElMenu`).
	sigilo: { id: 'sigilo', nombre: 'Sneak', grupo: 'Actions', ejecutar: alternarSigilo },
	// El modo correr (STMI-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`), también en el sidebar (`BotonDeCorrer`).
	correr: { id: 'correr', nombre: 'Run', grupo: 'Actions', ejecutar: alternarCorrer },
	// Las órdenes a los seguidores (SEI-1 de `specs/archivo/66-seguidores.md`): no gastan el turno.
	ordenes: { id: 'ordenes', nombre: 'Orders', grupo: 'Actions', ejecutar: abrirOrdenes },
	hechizo_1: hechizoDeLaBarra(1),
	hechizo_2: hechizoDeLaBarra(2),
	hechizo_3: hechizoDeLaBarra(3),
	hechizo_4: hechizoDeLaBarra(4),
	hechizo_5: hechizoDeLaBarra(5),
	hechizo_6: hechizoDeLaBarra(6),
	hechizo_7: hechizoDeLaBarra(7),
	hechizo_8: hechizoDeLaBarra(8),
	hechizo_9: hechizoDeLaBarra(9),
	inventario: { id: 'inventario', nombre: 'Inventory', grupo: 'Interface', ejecutar: () => abrirInventario('ver') },
	equipo: { id: 'equipo', nombre: 'Equipment', grupo: 'Interface', ejecutar: abrirEquipo },
	personaje: { id: 'personaje', nombre: 'Character', grupo: 'Interface', ejecutar: () => abrirVentana({ tipo: 'personaje' }) },
	// El mapa del mundo (MAPI-1 de `specs/archivo/33-mapa-del-mundo.md`): se abre también con la partida terminada (solo mira).
	mapa: { id: 'mapa', nombre: 'Map', grupo: 'Interface', ejecutar: () => abrirVentana({ tipo: 'mapa' }) },
	// La enciclopedia (ENCV-3 de `specs/archivo/25-ayuda-en-el-juego.md`): también con la partida terminada (solo muestra).
	enciclopedia: { id: 'enciclopedia', nombre: 'Encyclopedia', grupo: 'Interface', ejecutar: () => abrirEnciclopedia() },
	// Los encargos activos (ENI-2 de `specs/archivo/59-encargos.md`): también con la partida terminada (abandonar, no).
	encargos: { id: 'encargos', nombre: 'Jobs', grupo: 'Interface', ejecutar: () => abrirVentana({ tipo: 'encargos' }) },
	mirar: { id: 'mirar', nombre: 'Look', grupo: 'Interface', ejecutar: mirarDesdeElJugador },
	acciones: { id: 'acciones', nombre: 'Actions', grupo: 'Interface', ejecutar: () => abrirVentana({ tipo: 'acciones' }) },
	ayuda: { id: 'ayuda', nombre: 'Help', grupo: 'Interface', ejecutar: () => abrirVentana({ tipo: 'ayuda' }) },
	opciones: { id: 'opciones', nombre: 'Options', grupo: 'Interface', ejecutar: () => abrirVentana({ tipo: 'opciones' }) },
	// Solo en desarrollo (DBG-2 de `specs/archivo/menu-de-debug.md`): también con la partida terminada.
	debug: { id: 'debug', nombre: 'Debug menu', grupo: 'Debug', ejecutar: abrirDebug },
};

/** Los grupos en el orden en que se muestran (la ayuda, las opciones). `Debug` solo tiene comandos en desarrollo. */
export const GRUPOS_DE_COMANDOS: readonly GrupoDeComandos[] = ['Movement', 'Actions', 'Interface', 'Debug'];

/** Los comandos del grupo que están en este build (`comandoDisponible`), en el orden del registro (`IDS_COMANDOS`). */
export function comandosDelGrupo(grupo: GrupoDeComandos): Comando[] {
	return IDS_COMANDOS.filter(comandoDisponible).map((id) => COMANDOS[id]).filter((comando) => comando.grupo === grupo);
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

/** La ventana para elegir cuánto esperar (PLW-2). Con la partida terminada, no. */
function abrirEsperar(): void {
	if (EventManager.partidaTerminada()) return;
	abrirVentana({ tipo: 'esperar' });
}

/** La ayuda, las opciones y el personaje se abren también con la partida terminada (PANT-4): solo muestran. */
function abrirVentana(ventana: VentanaAbierta): void {
	useStore.getState().setVentana(ventana);
}
