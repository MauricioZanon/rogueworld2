import { Opciones } from '../../../utils/opciones/Opciones';
import { COMANDOS } from './comandos';
import {
	IdComando, MapaDeTeclas, TECLAS_POR_DEFECTO, TECLA_SALIR, Tecla, comandoDeTecla, esComandoFijo, esTeclaFija,
	mapaDeTeclasEnUso, mostrarTecla, teclasDe
} from './teclas';

/**
 * Cambiar las teclas de los comandos desde las opciones (AYUDA-2, AYUDA-3 de `specs/archivo/02-interfaz-accesible.md`). Cada
 * cambio se usa enseguida y se guarda (`Opciones.guardarTeclas`). La ayuda y Escape no se pueden cambiar.
 */

/**
 * Qué hacer con la tecla que pulsó el jugador cuando se le pidió una para un comando: `esperar` otra (pulsó solo un
 * modificador), `cancelar` (Escape), `rechazar` con el motivo, `confirmar` que se la saca a su `duenio` o `asignar`.
 */
export type RespuestaATecla =
	| { tipo: 'esperar' }
	| { tipo: 'cancelar' }
	| { tipo: 'rechazar'; motivo: string }
	| { tipo: 'confirmar'; duenio: IdComando }
	| { tipo: 'asignar' };

/** Las teclas que solas no son una tecla para un comando: se pulsan junto con otra. */
const MODIFICADORES = new Set([
	'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'OS', 'CapsLock', 'NumLock', 'ScrollLock', 'Fn', 'FnLock',
	'Hyper', 'Super', 'Symbol', 'SymbolLock', 'Dead', 'Process', 'Unidentified',
]);

export function evaluarTecla(id: IdComando, tecla: Tecla): RespuestaATecla {
	if (tecla === TECLA_SALIR) return { tipo: 'cancelar' };
	if (MODIFICADORES.has(tecla)) return { tipo: 'esperar' };
	const duenio = comandoDeTecla(tecla);
	if (esTeclaFija(tecla)) {
		return { tipo: 'rechazar', motivo: `${ mostrarTecla(tecla) } is the key for ${ COMANDOS[duenio].nombre }: it can't be changed.` };
	}
	if (duenio === id) return { tipo: 'rechazar', motivo: `It's already a key for ${ COMANDOS[id].nombre }.` };
	if (duenio) return { tipo: 'confirmar', duenio };
	return { tipo: 'asignar' };
}

function exigirQueSeaReasignable(id: IdComando, tecla?: Tecla): void {
	if (esComandoFijo(id)) throw new Error(`Las teclas de ${ id } no se pueden cambiar.`);
	if (tecla !== undefined && esTeclaFija(tecla)) throw new Error(`La tecla ${ tecla } no se puede reasignar.`);
}

/** Suma la tecla al final de las del comando (la principal no cambia) y, si era de otro comando, se la saca. */
export function asignarTecla(id: IdComando, tecla: Tecla): void {
	exigirQueSeaReasignable(id, tecla);
	if (teclasDe(id).includes(tecla)) return;
	const mapa = { ...mapaDeTeclasEnUso() } as Record<IdComando, readonly Tecla[]>;
	const duenio = comandoDeTecla(tecla);
	if (duenio) mapa[duenio] = mapa[duenio].filter((otra) => otra !== tecla);
	mapa[id] = [...mapa[id], tecla];
	Opciones.guardarTeclas(mapa);
}

/** Le saca la tecla al comando, que puede quedarse sin ninguna: todos se pueden usar desde los botones o los menús. */
export function quitarTecla(id: IdComando, tecla: Tecla): void {
	exigirQueSeaReasignable(id);
	const mapa: MapaDeTeclas = { ...mapaDeTeclasEnUso(), [id]: teclasDe(id).filter((otra) => otra !== tecla) };
	Opciones.guardarTeclas(mapa);
}

/** Vuelve al mapa de teclas por defecto, y lo guardado queda vacío. */
export function restaurarTeclas(): void {
	Opciones.guardarTeclas(TECLAS_POR_DEFECTO);
}
