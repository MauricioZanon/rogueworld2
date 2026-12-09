import { GRUPOS_DE_COMANDOS, comandosDelGrupo } from './comandos';
import { TECLA_SALIR, mostrarTecla, teclasDe } from './teclas';

/** Una línea de la ayuda: un nombre con sus teclas (como se muestran) y, si hace falta, qué hace. */
export type LineaDeAyuda = { nombre: string; teclas: string[]; texto?: string };

export type SeccionDeAyuda = { titulo: string; lineas: LineaDeAyuda[] };

/** Lo que hace el mouse en el mapa (MOUSE-1 a MOUSE-3) y en la pantalla. */
const MOUSE: LineaDeAyuda[] = [
	{ nombre: 'Clic', teclas: [], texto: 'la acción obvia en ese lugar: caminar hasta ahí, atacar, abrir una puerta, recoger o esperar.' },
	{ nombre: 'Clic derecho', teclas: [], texto: 'todas las acciones posibles en ese lugar, con sus teclas y, si no se pueden, por qué.' },
	{ nombre: 'Pasar el mouse', teclas: [], texto: 'qué sabes de ese lugar.' },
	{ nombre: 'Botones debajo del mapa', teclas: [], texto: 'las acciones comunes; si una no se puede, el botón dice por qué.' },
];

/**
 * La ayuda de la pantalla de juego (AYUDA-1): los comandos por grupo con sus teclas actuales y lo que hace el mouse.
 * Sale del registro de comandos y del mapa de teclas en uso: un comando nuevo o una tecla reasignada aparecen solos.
 */
export function seccionesDeLaAyuda(): SeccionDeAyuda[] {
	const comandos: SeccionDeAyuda[] = GRUPOS_DE_COMANDOS.map((grupo) => ({
		titulo: grupo,
		lineas: comandosDelGrupo(grupo).map((comando) => {
			const teclas = teclasDe(comando.id).map(mostrarTecla);
			return teclas.length > 0
				? { nombre: comando.nombre, teclas }
				: { nombre: comando.nombre, teclas, texto: 'sin tecla (usa los botones o el clic derecho).' };
		}),
	}));
	const ventanas: SeccionDeAyuda = {
		titulo: 'Ventanas y modos',
		lineas: [
			{
				nombre: 'Salir',
				teclas: [mostrarTecla(TECLA_SALIR)],
				texto: 'cierra la ventana o sale del modo en que estás; si no hay ninguno, pregunta si guardar la partida y volver al menú.',
			},
			{ nombre: 'En una lista', teclas: ['↑', '↓', 'Enter'], texto: 'o la letra de la opción, o un clic.' },
		],
	};
	return [...comandos, ventanas, { titulo: 'Mouse', lineas: MOUSE }];
}
