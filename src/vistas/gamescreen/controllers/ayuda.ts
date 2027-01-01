import { GRUPOS_DE_COMANDOS, comandosDelGrupo } from './comandos';
import { TECLA_SALIR, mostrarTecla, teclasDe } from './teclas';
import { consejosVistosParaLaAyuda } from '../utils/consejos';

/** Una línea de la ayuda: un nombre con sus teclas (como se muestran) y, si hace falta, qué hace. */
export type LineaDeAyuda = { nombre: string; teclas: string[]; texto?: string };

export type SeccionDeAyuda = { titulo: string; lineas: LineaDeAyuda[] };

/** Lo que hace el mouse en el mapa (MOUSE-1 a MOUSE-3) y en la pantalla. */
const MOUSE: LineaDeAyuda[] = [
	{ nombre: 'Click', teclas: [], texto: 'the obvious action in that place: walk there, attack, open a door, pick up or wait.' },
	{ nombre: 'Right click', teclas: [], texto: 'every possible action in that place, with its keys and, if it can\'t be done, why.' },
	{ nombre: 'Hover', teclas: [], texto: 'what you know about that place.' },
];

/**
 * La ayuda de la pantalla de juego (AYUDA-1): los comandos por grupo con sus teclas actuales y lo que hace el mouse.
 * Sale del registro de comandos y del mapa de teclas en uso: un comando nuevo o una tecla reasignada aparecen solos.
 */
export function seccionesDeLaAyuda(): SeccionDeAyuda[] {
	// Sin los grupos vacíos: `Debug` no tiene comandos fuera de desarrollo.
	const comandos: SeccionDeAyuda[] = GRUPOS_DE_COMANDOS.filter((grupo) => comandosDelGrupo(grupo).length > 0).map((grupo) => ({
		titulo: grupo,
		lineas: comandosDelGrupo(grupo).map((comando) => {
			const teclas = teclasDe(comando.id).map(mostrarTecla);
			return teclas.length > 0
				? { nombre: comando.nombre, teclas }
				: { nombre: comando.nombre, teclas, texto: 'no key (use the Actions menu or right click).' };
		}),
	}));
	const ventanas: SeccionDeAyuda = {
		titulo: 'Windows and modes',
		lineas: [
			{
				nombre: 'Exit',
				teclas: [mostrarTecla(TECLA_SALIR)],
				texto: 'closes the window or leaves the mode you are in; if there is none, asks whether to save the game and go back to the menu.',
			},
			{ nombre: 'In a list', teclas: ['↑', '↓', 'Enter'], texto: 'or the option\'s letter, or a click.' },
			{ nombre: 'In a window with tabs', teclas: [mostrarTecla('Tab')], texto: 'the next tab; with Shift, the previous one.' },
			{ nombre: 'Crafting', teclas: [mostrarTecla('Tab')], texto: 'changes the category; type to search (Backspace deletes).' },
			{ nombre: 'Encyclopedia', teclas: [mostrarTecla('Tab')], texto: 'changes the category; type to search. While looking, its key looks up what is under the cursor.' },
		],
	};
	// Los consejos que ya vio el jugador, para releerlos (CONS-5 de `specs/archivo/25-ayuda-en-el-juego.md`); sin ninguno, no hay sección.
	const vistos = consejosVistosParaLaAyuda();
	const consejos: SeccionDeAyuda[] = vistos.length > 0
		? [{ titulo: 'Tips', lineas: vistos.map((texto) => ({ nombre: '', teclas: [], texto: texto.replace(/^Tip: /, '') })) }]
		: [];
	return [...comandos, ventanas, { titulo: 'Mouse', lineas: MOUSE }, ...consejos];
}
