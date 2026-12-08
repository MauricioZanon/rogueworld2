import { z } from '../../datos/esquemas/zod';
import {
	IDS_COMANDOS, IdComando, MapaDeTeclas, TECLAS_POR_DEFECTO, Tecla, esComandoFijo, esTeclaFija, mapaDeTeclasEnUso, usarTeclas
} from '../../vistas/gamescreen/controllers/teclas';

/**
 * Las opciones del jugador (AYUDA-4 y TAM-4 de `specs/archivo/interfaz-accesible.md`): sus teclas y el tamaño del texto. Se
 * guardan en `localStorage`, separadas de la partida, y se cargan al iniciar el juego (`App.tsx`). Solo se guardan las
 * diferencias con los valores por defecto: así un comando nuevo o una tecla por defecto nueva llegan solos en la
 * próxima versión.
 */

export const CLAVE_OPCIONES = 'rogueworld2.opciones';

/** Cambia si el formato de lo guardado deja de ser compatible: lo guardado con otra versión se ignora. */
const VERSION = 1;

/**
 * Las teclas de cada comando y cada opción de la pantalla se validan por separado: una entrada inválida no descarta las
 * demás. `pantalla` llegó después que las teclas: lo guardado sin ella sigue siendo de la versión 1.
 */
const esquemaOpciones = z.object({
	version: z.literal(VERSION),
	teclas: z.record(z.string(), z.unknown()).optional(),
	pantalla: z.unknown().optional(),
});

/** Los tamaños del texto de la interfaz que se pueden elegir (TAM-1), en porcentaje del de por defecto. */
export const TAMAÑOS_DEL_TEXTO = [75, 100, 125, 150] as const;
export type TamañoDelTexto = typeof TAMAÑOS_DEL_TEXTO[number];
const TAMAÑO_DEL_TEXTO_POR_DEFECTO: TamañoDelTexto = 100;

const esquemaPantalla = z.object({ tamañoTexto: z.unknown().optional() });

/** Las opciones de la pantalla que difieren de las de por defecto. */
type PantallaGuardada = { tamañoTexto?: TamañoDelTexto };

/** El tamaño del texto en uso. */
let tamañoDelTexto: TamañoDelTexto = TAMAÑO_DEL_TEXTO_POR_DEFECTO;

function esTamañoDelTexto(valor: unknown): valor is TamañoDelTexto {
	return (TAMAÑOS_DEL_TEXTO as readonly unknown[]).includes(valor);
}

/**
 * Escala la interfaz (TAM-3): las hojas de estilo están en `rem`, así que basta con el tamaño de la raíz del documento.
 * El mapa no cambia: lo dibuja PIXI.
 */
function usarTamañoDelTexto(tamaño: TamañoDelTexto): void {
	tamañoDelTexto = tamaño;
	document.documentElement.style.fontSize = `${ tamaño }%`;
}

/** El tamaño del texto de lo guardado, o el de por defecto (con un aviso) si no sirve. */
function tamañoDesdeGuardado(pantalla: unknown): TamañoDelTexto {
	if (pantalla === undefined) return TAMAÑO_DEL_TEXTO_POR_DEFECTO;
	const datos = esquemaPantalla.safeParse(pantalla);
	if (!datos.success) {
		avisar('las opciones de pantalla no tienen el formato esperado: se usan las de por defecto.');
		return TAMAÑO_DEL_TEXTO_POR_DEFECTO;
	}
	const { tamañoTexto } = datos.data;
	if (tamañoTexto === undefined) return TAMAÑO_DEL_TEXTO_POR_DEFECTO;
	if (!esTamañoDelTexto(tamañoTexto)) {
		avisar(`el tamaño del texto ${ JSON.stringify(tamañoTexto) } no es uno de ${ TAMAÑOS_DEL_TEXTO.join(', ') }: se usa ${ TAMAÑO_DEL_TEXTO_POR_DEFECTO }.`);
		return TAMAÑO_DEL_TEXTO_POR_DEFECTO;
	}
	return tamañoTexto;
}

function pantallaParaGuardar(): PantallaGuardada {
	return tamañoDelTexto === TAMAÑO_DEL_TEXTO_POR_DEFECTO ? {} : { tamañoTexto: tamañoDelTexto };
}

const esquemaTeclas = z.array(z.string().min(1));

/** Las teclas que difieren del mapa por defecto, por comando. */
export type TeclasGuardadas = Partial<Record<IdComando, Tecla[]>>;

/** Lo guardado inválido no es un error del juego: se ignora, avisando en la consola del desarrollador. */
function avisar(mensaje: string): void {
	console.warn(`Opciones (${ CLAVE_OPCIONES }): ${ mensaje }`);
}

function esComando(id: string): id is IdComando {
	return (IDS_COMANDOS as readonly string[]).includes(id);
}

/**
 * El mapa de teclas que resulta de lo guardado: el de por defecto con las teclas del usuario encima. Se ignoran, con un
 * aviso, los comandos que no existen, los fijos (la ayuda), las teclas fijas (Escape, `?`) y una tecla que ya tenía
 * otro comando de lo guardado (queda en el primero). A los comandos sin teclas guardadas se les quitan las que el
 * usuario les dio a otros.
 */
export function mapaDesdeGuardado(guardado: Record<string, unknown>): MapaDeTeclas {
	const mapa = { ...TECLAS_POR_DEFECTO } as Record<IdComando, readonly Tecla[]>;
	const delUsuario = new Set<IdComando>();
	const usadas = new Map<Tecla, IdComando>();

	for (const [id, valor] of Object.entries(guardado)) {
		if (!esComando(id)) {
			avisar(`el comando "${ id }" no existe: se ignora.`);
			continue;
		}
		if (esComandoFijo(id)) {
			avisar(`las teclas de "${ id }" no se pueden cambiar: se ignoran.`);
			continue;
		}
		const teclas = esquemaTeclas.safeParse(valor);
		if (!teclas.success) {
			avisar(`las teclas de "${ id }" no son una lista de teclas: se usan las de por defecto.`);
			continue;
		}
		const validas: Tecla[] = [];
		for (const tecla of teclas.data) {
			if (esTeclaFija(tecla)) {
				avisar(`la tecla "${ tecla }" no se puede asignar a "${ id }": se ignora.`);
			} else if (usadas.has(tecla)) {
				if (usadas.get(tecla) !== id) avisar(`la tecla "${ tecla }" ya es de "${ usadas.get(tecla) }": se ignora en "${ id }".`);
			} else {
				usadas.set(tecla, id);
				validas.push(tecla);
			}
		}
		mapa[id] = validas;
		delUsuario.add(id);
	}

	for (const id of IDS_COMANDOS) {
		if (!delUsuario.has(id)) mapa[id] = TECLAS_POR_DEFECTO[id].filter((tecla) => !usadas.has(tecla));
	}
	return mapa;
}

/** Los comandos cuyas teclas difieren de las de por defecto (en cuáles o en su orden), con sus teclas. */
export function diferenciasConElDefecto(mapa: MapaDeTeclas): TeclasGuardadas {
	const diferencias: TeclasGuardadas = {};
	for (const id of IDS_COMANDOS) {
		const porDefecto = TECLAS_POR_DEFECTO[id];
		const iguales = mapa[id].length === porDefecto.length && mapa[id].every((tecla, i) => tecla === porDefecto[i]);
		if (!iguales) diferencias[id] = [...mapa[id]];
	}
	return diferencias;
}

type Guardado = { teclas: Record<string, unknown>; pantalla: unknown };

/** Lo guardado, ya validado en su forma general, o `null` si no hay nada o no sirve. */
function leer(): Guardado | null {
	let texto: string | null;
	try {
		texto = localStorage.getItem(CLAVE_OPCIONES);
	} catch (error) {
		avisar(`no se pudo leer: ${ error }`);
		return null;
	}
	if (texto === null) return null;

	let datos: unknown;
	try {
		datos = JSON.parse(texto);
	} catch {
		avisar('no es un JSON válido: se usan los valores por defecto.');
		return null;
	}
	const opciones = esquemaOpciones.safeParse(datos);
	if (!opciones.success) {
		avisar(`no tienen el formato de la versión ${ VERSION }: se usan los valores por defecto. ${ z.prettifyError(opciones.error) }`);
		return null;
	}
	return { teclas: opciones.data.teclas ?? {}, pantalla: opciones.data.pantalla };
}

/** Guarda todas las opciones en uso (solo sus diferencias con las de por defecto). */
function escribir(): void {
	const teclas: TeclasGuardadas = diferenciasConElDefecto(mapaDeTeclasEnUso());
	const pantalla = pantallaParaGuardar();
	const opciones = Object.keys(pantalla).length ? { version: VERSION, teclas, pantalla } : { version: VERSION, teclas };
	try {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify(opciones));
	} catch (error) {
		avisar(`no se pudieron guardar: ${ error }`);
	}
}

export const Opciones = {

	/** Carga las opciones guardadas y empieza a usarlas. Nunca lanza: lo que no sirve se reemplaza por lo de por defecto. */
	cargar(): void {
		const guardado = leer();
		usarTeclas(mapaDesdeGuardado(guardado?.teclas ?? {}));
		usarTamañoDelTexto(tamañoDesdeGuardado(guardado?.pantalla));
	},

	/** Empieza a usar este mapa de teclas y lo guarda. El mapa tiene que ser válido (ver `reasignarTeclas.ts`). */
	guardarTeclas(mapa: MapaDeTeclas): void {
		usarTeclas(mapa);
		escribir();
	},

	/** El tamaño del texto de la interfaz en uso, en porcentaje (TAM-1). */
	tamañoDelTexto(): TamañoDelTexto {
		return tamañoDelTexto;
	},

	/** Empieza a usar este tamaño del texto y lo guarda. Lanza un error si no es uno de `TAMAÑOS_DEL_TEXTO`. */
	cambiarTamañoDelTexto(tamaño: number): void {
		if (!esTamañoDelTexto(tamaño)) {
			throw new Error(`Tamaño del texto inválido: ${ tamaño }. Tiene que ser uno de ${ TAMAÑOS_DEL_TEXTO.join(', ') }.`);
		}
		usarTamañoDelTexto(tamaño);
		escribir();
	},

};
