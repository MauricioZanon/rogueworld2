import { Direccion, ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../../mapa/Direcciones';
import { esDesarrollo } from '../../../utils/desarrollo';

/**
 * Los comandos que el jugador puede pedir con una tecla, un botón o un menú. Lo que hace cada uno está en
 * `comandos.ts`; acá, solo los ids y sus teclas, para que el registro y el teclado no dependan uno del otro.
 */
export const IDS_COMANDOS = [
	'mover_norte', 'mover_noreste', 'mover_este', 'mover_sudeste',
	'mover_sur', 'mover_sudoeste', 'mover_oeste', 'mover_noroeste',
	'esperar', 'esperarUnRato', 'descansar', 'dormir', 'retomar', 'recoger', 'transferir', 'disparar', 'arrojar', 'lanzar', 'usar', 'comer', 'beber', 'luz', 'incendiar', 'recolectar', 'craftear', 'construir', 'desarmar', 'interactuar', 'inventario', 'equipo', 'personaje', 'mapa', 'enciclopedia', 'encargos', 'ordenes', 'soltar', 'mirar', 'cerrar', 'subir', 'bajar', 'sigilo', 'correr',
	'hechizo_1', 'hechizo_2', 'hechizo_3', 'hechizo_4', 'hechizo_5', 'hechizo_6', 'hechizo_7', 'hechizo_8', 'hechizo_9',
	'acciones', 'ayuda', 'opciones',
	// Solo en desarrollo (ver `comandoDisponible`).
	'debug',
] as const;

export type IdComando = typeof IDS_COMANDOS[number];

/**
 * Una tecla: `evento.key` (lo que dice la tecla en el layout del usuario: `g`, `<`, `?`, `ArrowUp`), salvo las del
 * numpad, que son `evento.code` (`Numpad8`): con Bloq Num apagado, `key` no distingue los números. Ver `teclaDeEvento`.
 */
export type Tecla = string;

/** Las teclas de cada comando, la principal primero. */
export type MapaDeTeclas = Readonly<Record<IdComando, readonly Tecla[]>>;

/** La dirección de cada comando de movimiento. */
export const DIRECCION_DE_COMANDO: Partial<Record<IdComando, Direccion>> = {
	mover_norte: NORTE,
	mover_noreste: NORESTE,
	mover_este: ESTE,
	mover_sudeste: SUDESTE,
	mover_sur: SUR,
	mover_sudoeste: SUDOESTE,
	mover_oeste: OESTE,
	mover_noroeste: NOROESTE,
};

/**
 * Las teclas de cada comando; la primera es la que se muestra en botones y menús (`teclaVisible`). Para moverse:
 * el numpad, las flechas (solo las cuatro direcciones) y las vi-keys (`h j k l y u b n`), porque muchas notebooks no
 * tienen numpad. Las escaleras usan `key` y no `code`: `<` es una tecla en un teclado español y shift + coma en uno de
 * EE. UU.
 */
export const TECLAS_POR_DEFECTO: MapaDeTeclas = {
	mover_norte: ['Numpad8', 'ArrowUp', 'k'],
	mover_noreste: ['Numpad9', 'u'],
	mover_este: ['Numpad6', 'ArrowRight', 'l'],
	mover_sudeste: ['Numpad3', 'n'],
	mover_sur: ['Numpad2', 'ArrowDown', 'j'],
	mover_sudoeste: ['Numpad1', 'b'],
	mover_oeste: ['Numpad4', 'ArrowLeft', 'h'],
	mover_noroeste: ['Numpad7', 'y'],
	esperar: ['Numpad5', 's'],
	// Esperar un rato, hasta el amanecer... (PLW-2 de `specs/archivo/52-partidas-largas.md`).
	esperarUnRato: ['W'],
	descansar: ['z'],
	dormir: ['Z'],
	retomar: ['r'],
	recoger: ['g'],
	transferir: ['v', '/'],
	disparar: ['f'],
	arrojar: ['t'],
	lanzar: ['p'],
	usar: ['a'],
	comer: ['E'],
	beber: ['q'],
	luz: ['L'],
	incendiar: ['F'],
	recolectar: ['G'],
	craftear: ['m', '&'],
	construir: ['B'],
	desarmar: ['D'],
	interactuar: ['I'],
	inventario: ['i'],
	equipo: ['e'],
	personaje: ['C'],
	mapa: ['M'],
	// La enciclopedia (ENCV-3 de `specs/archivo/25-ayuda-en-el-juego.md`); en el modo mirar, examina lo que está bajo el cursor (ENCV-4).
	enciclopedia: ['K'],
	// Los encargos activos (ENI-2 de `specs/archivo/59-encargos.md`).
	encargos: ['J'],
	// Las órdenes a los seguidores (SEI-1 de `specs/archivo/66-seguidores.md`).
	ordenes: ['O'],
	soltar: ['d'],
	mirar: ['x'],
	cerrar: ['c'],
	subir: ['<', ','],
	bajar: ['>', '.'],
	sigilo: ['S'],
	correr: ['R'],
	// Los hechizos de la barra de hechizos (HEZI-2 de `specs/archivo/34-mana-y-hechizos.md`), por su lugar: con `key`, no con `code` (el numpad es para moverse).
	hechizo_1: ['1'],
	hechizo_2: ['2'],
	hechizo_3: ['3'],
	hechizo_4: ['4'],
	hechizo_5: ['5'],
	hechizo_6: ['6'],
	hechizo_7: ['7'],
	hechizo_8: ['8'],
	hechizo_9: ['9'],
	// El menú de acciones (PANT-3): la barra espaciadora, la tecla más fácil de encontrar.
	acciones: [' '],
	ayuda: ['?'],
	opciones: ['o'],
	// El menú de debug (DBG-2 de `specs/archivo/menu-de-debug.md`): una tecla que no escribe nada ni usa el juego.
	debug: ['F9'],
};

/**
 * Los comandos que solo existen en desarrollo (DBG-2 de `specs/archivo/menu-de-debug.md`): en el build empaquetado ninguna tecla los
 * hace, y la ayuda y las opciones no los muestran.
 */
const SOLO_EN_DESARROLLO: readonly IdComando[] = ['debug'];

/** Si el comando se puede usar en este build. */
export function comandoDisponible(id: IdComando): boolean {
	return !SOLO_EN_DESARROLLO.includes(id) || esDesarrollo();
}

/** Escape no es de ningún comando: siempre sale del modo o de la ventana en que se está. */
export const TECLA_SALIR: Tecla = 'Escape';

/**
 * Los comandos cuyas teclas no se pueden cambiar (AYUDA-3): así siempre hay una ayuda conocida. Tampoco Escape
 * (`TECLA_SALIR`), que no es de ningún comando: así siempre hay una salida.
 */
export const COMANDOS_FIJOS: readonly IdComando[] = ['ayuda'];

export function esComandoFijo(id: IdComando): boolean {
	return COMANDOS_FIJOS.includes(id);
}

/** Si la tecla es Escape o de un comando fijo: no se le puede dar a otro comando. */
export function esTeclaFija(tecla: Tecla): boolean {
	return tecla === TECLA_SALIR || COMANDOS_FIJOS.some((id) => TECLAS_POR_DEFECTO[id].includes(tecla));
}

/**
 * La tecla de un `keydown`: `code` para los números del numpad y `key` para el resto. Una letra sin shift va en
 * minúscula, aunque esté activado Bloq Mayús.
 */
export function teclaDeEvento(evento: Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey'>): Tecla {
	if (/^Numpad\d$/.test(evento.code ?? '')) return evento.code;
	const { key } = evento;
	return key?.length === 1 && !evento.shiftKey ? key.toLowerCase() : key;
}

/** El mapa de teclas en uso: el de por defecto con las teclas del usuario (`utils/opciones/Opciones.ts`). */
let mapaDeTeclas: MapaDeTeclas = TECLAS_POR_DEFECTO;

const oyentes = new Set<() => void>();

/**
 * Cambia el mapa de teclas en uso y avisa a los suscriptores (`suscribirseATeclas`). No lo valida ni lo guarda: para
 * eso están `Opciones.guardarTeclas` y las funciones de `reasignarTeclas.ts`.
 */
export function usarTeclas(mapa: MapaDeTeclas): void {
	mapaDeTeclas = mapa;
	oyentes.forEach((oyente) => oyente());
}

/** El mapa de teclas en uso. Es otro objeto después de cada `usarTeclas`. */
export function mapaDeTeclasEnUso(): MapaDeTeclas {
	return mapaDeTeclas;
}

/**
 * Avisa cada vez que cambia el mapa de teclas en uso; devuelve la función para desuscribirse. Los componentes que
 * muestran teclas fuera de una ventana (la barra de hechizos) se re-renderizan con `useMapaDeTeclas`.
 */
export function suscribirseATeclas(oyente: () => void): () => void {
	oyentes.add(oyente);
	return () => {
		oyentes.delete(oyente);
	};
}

/** Las teclas del comando, la principal primero. */
export function teclasDe(id: IdComando): readonly Tecla[] {
	return mapaDeTeclas[id];
}

/** El comando de la tecla, o `null` si no tiene (o si es de un comando que no está en este build). */
export function comandoDeTecla(tecla: Tecla): IdComando | null {
	return IDS_COMANDOS.find((id) => teclasDe(id).includes(tecla) && comandoDisponible(id)) ?? null;
}

/** La dirección de una tecla de movimiento, o `null` si no lo es. Para los modos que piden una dirección. */
export function direccionDeTecla(tecla: Tecla): Direccion | null {
	const comando = comandoDeTecla(tecla);
	return (comando && DIRECCION_DE_COMANDO[comando]) ?? null;
}

const NOMBRES_DE_TECLAS: Record<string, string> = {
	ArrowUp: '↑',
	ArrowDown: '↓',
	ArrowLeft: '←',
	ArrowRight: '→',
	Escape: 'Esc',
	' ': 'Space',
	Home: 'Home',
	End: 'End',
	Backspace: 'Backspace',
};

/** Cómo se muestra una tecla: `Num 8`, `↑`, `Esc`, `g`. */
export function mostrarTecla(tecla: Tecla): string {
	const numpad = /^Numpad(\d)$/.exec(tecla);
	if (numpad) return `Num ${ numpad[1] }`;
	return NOMBRES_DE_TECLAS[tecla] ?? tecla;
}

/** La tecla principal del comando como se muestra en botones y menús, o `''` si no tiene. */
export function teclaVisible(id: IdComando): string {
	const [principal] = teclasDe(id);
	return principal === undefined ? '' : mostrarTecla(principal);
}
