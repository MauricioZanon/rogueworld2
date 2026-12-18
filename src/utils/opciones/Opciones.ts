import { z } from '../../datos/esquemas/zod';
import {
	IDS_COMANDOS, IdComando, MapaDeTeclas, TECLAS_POR_DEFECTO, Tecla, esComandoFijo, esTeclaFija, mapaDeTeclasEnUso, usarTeclas
} from '../../vistas/gamescreen/controllers/teclas';
import { IdConsejo, esIdDeConsejo } from '../../vistas/gamescreen/utils/idsDeConsejos';

/**
 * Las opciones del jugador (AYUDA-4 y TAM-4 de `specs/archivo/02-interfaz-accesible.md`, RIT-4 de
 * `specs/archivo/06-acciones-de-varios-turnos.md`, CONS-4 de `specs/archivo/25-ayuda-en-el-juego.md`): sus teclas, el tamaño del texto, la
 * velocidad de las actividades, si el mapa muestra los efectos del tiempo, si se muestran los consejos y cuáles ya vio. Se guardan en `localStorage`, separadas de la partida, y se cargan al iniciar el juego (`App.tsx`). Solo se guardan las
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
	consejos: z.unknown().optional(),
});

/** Los tamaños del texto de la interfaz que se pueden elegir (TAM-1), en porcentaje del de por defecto. */
export const TAMAÑOS_DEL_TEXTO = [75, 100, 125, 150] as const;
export type TamañoDelTexto = typeof TAMAÑOS_DEL_TEXTO[number];
const TAMAÑO_DEL_TEXTO_POR_DEFECTO: TamañoDelTexto = 100;

/**
 * Las velocidades de las acciones de varios turnos (RIT-4 de `specs/archivo/06-acciones-de-varios-turnos.md`): cuántos pasos da el
 * jugador por frame. A 15 frames por segundo, 1, 5 y hasta 25 minutos de juego por segundo (la rápida, si la máquina
 * llega: el game loop también tiene un tope de tiempo real por frame).
 */
export const PASOS_POR_VELOCIDAD = { lenta: 4, normal: 20, rapida: 100 } as const;
export type VelocidadDeActividades = keyof typeof PASOS_POR_VELOCIDAD;
export const VELOCIDADES_DE_ACTIVIDADES = Object.keys(PASOS_POR_VELOCIDAD) as VelocidadDeActividades[];
const VELOCIDAD_POR_DEFECTO: VelocidadDeActividades = 'normal';

const esquemaPantalla = z.object({
	tamañoTexto: z.unknown().optional(),
	velocidadActividades: z.unknown().optional(),
	efectosDelTiempo: z.unknown().optional(),
});

/** Las opciones de la pantalla que difieren de las de por defecto. */
type PantallaGuardada = { tamañoTexto?: TamañoDelTexto; velocidadActividades?: VelocidadDeActividades; efectosDelTiempo?: boolean };

/** Si el mapa muestra la lluvia, la nieve, la niebla y los relámpagos (ver `efectosDelTiempo.ts`); por defecto, sí. */
const EFECTOS_DEL_TIEMPO_POR_DEFECTO = true;

const esquemaConsejos = z.object({
	activos: z.unknown().optional(),
	vistos: z.unknown().optional(),
});

/** Los consejos de primera vez (CONS-4): si se muestran (por defecto, sí) y los que ya se vieron, en el orden en que se vieron. */
const CONSEJOS_POR_DEFECTO = true;
let consejosActivos = CONSEJOS_POR_DEFECTO;
let consejosVistos: IdConsejo[] = [];

/** El tamaño del texto en uso. */
let tamañoDelTexto: TamañoDelTexto = TAMAÑO_DEL_TEXTO_POR_DEFECTO;
/** La velocidad de las actividades en uso. */
let velocidadDeActividades: VelocidadDeActividades = VELOCIDAD_POR_DEFECTO;
/** Si se ven los efectos del tiempo en uso. */
let efectosDelTiempo = EFECTOS_DEL_TIEMPO_POR_DEFECTO;

function esVelocidad(valor: unknown): valor is VelocidadDeActividades {
	return (VELOCIDADES_DE_ACTIVIDADES as unknown[]).includes(valor);
}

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

/**
 * Las opciones de la pantalla de lo guardado: cada una, o la de por defecto (con un aviso) si no sirve. Se validan por
 * separado: una inválida no descarta las demás.
 */
function pantallaDesdeGuardado(pantalla: unknown): { tamañoTexto: TamañoDelTexto; velocidad: VelocidadDeActividades; efectosDelTiempo: boolean } {
	const porDefecto = { tamañoTexto: TAMAÑO_DEL_TEXTO_POR_DEFECTO, velocidad: VELOCIDAD_POR_DEFECTO, efectosDelTiempo: EFECTOS_DEL_TIEMPO_POR_DEFECTO };
	if (pantalla === undefined) return porDefecto;
	const datos = esquemaPantalla.safeParse(pantalla);
	if (!datos.success) {
		avisar('las opciones de pantalla no tienen el formato esperado: se usan las de por defecto.');
		return porDefecto;
	}
	const { tamañoTexto, velocidadActividades, efectosDelTiempo: efectos } = datos.data;
	const resultado = { ...porDefecto };
	if (tamañoTexto !== undefined) {
		if (esTamañoDelTexto(tamañoTexto)) {
			resultado.tamañoTexto = tamañoTexto;
		} else {
			avisar(`el tamaño del texto ${ JSON.stringify(tamañoTexto) } no es uno de ${ TAMAÑOS_DEL_TEXTO.join(', ') }: se usa ${ TAMAÑO_DEL_TEXTO_POR_DEFECTO }.`);
		}
	}
	if (velocidadActividades !== undefined) {
		if (esVelocidad(velocidadActividades)) {
			resultado.velocidad = velocidadActividades;
		} else {
			avisar(`la velocidad de las actividades ${ JSON.stringify(velocidadActividades) } no es una de ${ VELOCIDADES_DE_ACTIVIDADES.join(', ') }: se usa ${ VELOCIDAD_POR_DEFECTO }.`);
		}
	}
	if (efectos !== undefined) {
		if (typeof efectos === 'boolean') {
			resultado.efectosDelTiempo = efectos;
		} else {
			avisar(`los efectos del tiempo ${ JSON.stringify(efectos) } no son true ni false: se usa ${ EFECTOS_DEL_TIEMPO_POR_DEFECTO }.`);
		}
	}
	return resultado;
}

function pantallaParaGuardar(): PantallaGuardada {
	const pantalla: PantallaGuardada = {};
	if (tamañoDelTexto !== TAMAÑO_DEL_TEXTO_POR_DEFECTO) pantalla.tamañoTexto = tamañoDelTexto;
	if (velocidadDeActividades !== VELOCIDAD_POR_DEFECTO) pantalla.velocidadActividades = velocidadDeActividades;
	if (efectosDelTiempo !== EFECTOS_DEL_TIEMPO_POR_DEFECTO) pantalla.efectosDelTiempo = efectosDelTiempo;
	return pantalla;
}

/**
 * Los consejos de lo guardado: si se muestran y los que ya se vieron. Cada parte, y cada id visto, se valida por separado: lo
 * inválido se ignora con un aviso y no descarta lo demás.
 */
function consejosDesdeGuardado(consejos: unknown): { activos: boolean; vistos: IdConsejo[] } {
	const resultado = { activos: CONSEJOS_POR_DEFECTO, vistos: [] as IdConsejo[] };
	if (consejos === undefined) return resultado;
	const datos = esquemaConsejos.safeParse(consejos);
	if (!datos.success) {
		avisar('los consejos no tienen el formato esperado: se muestran todos.');
		return resultado;
	}
	const { activos, vistos } = datos.data;
	if (activos !== undefined) {
		if (typeof activos === 'boolean') {
			resultado.activos = activos;
		} else {
			avisar(`si se muestran los consejos, ${ JSON.stringify(activos) }, no es true ni false: se muestran.`);
		}
	}
	if (vistos !== undefined) {
		if (!Array.isArray(vistos)) {
			avisar('los consejos vistos no son una lista: se olvidan.');
		} else {
			vistos.forEach((id) => {
				if (!esIdDeConsejo(id)) {
					avisar(`el consejo ${ JSON.stringify(id) } no existe: se ignora.`);
				} else if (!resultado.vistos.includes(id)) {
					resultado.vistos.push(id);
				}
			});
		}
	}
	return resultado;
}

/** Los consejos para guardar: solo lo que difiere de lo de por defecto. */
function consejosParaGuardar(): { activos?: boolean; vistos?: IdConsejo[] } {
	const consejos: { activos?: boolean; vistos?: IdConsejo[] } = {};
	if (consejosActivos !== CONSEJOS_POR_DEFECTO) consejos.activos = consejosActivos;
	if (consejosVistos.length > 0) consejos.vistos = [...consejosVistos];
	return consejos;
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

type Guardado = { teclas: Record<string, unknown>; pantalla: unknown; consejos: unknown };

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
	return { teclas: opciones.data.teclas ?? {}, pantalla: opciones.data.pantalla, consejos: opciones.data.consejos };
}

/** Guarda todas las opciones en uso (solo sus diferencias con las de por defecto). */
function escribir(): void {
	const teclas: TeclasGuardadas = diferenciasConElDefecto(mapaDeTeclasEnUso());
	const pantalla = pantallaParaGuardar();
	const consejos = consejosParaGuardar();
	const opciones = {
		version: VERSION,
		teclas,
		...(Object.keys(pantalla).length ? { pantalla } : {}),
		...(Object.keys(consejos).length ? { consejos } : {}),
	};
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
		const pantalla = pantallaDesdeGuardado(guardado?.pantalla);
		usarTamañoDelTexto(pantalla.tamañoTexto);
		velocidadDeActividades = pantalla.velocidad;
		efectosDelTiempo = pantalla.efectosDelTiempo;
		const consejos = consejosDesdeGuardado(guardado?.consejos);
		consejosActivos = consejos.activos;
		consejosVistos = consejos.vistos;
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

	/** La velocidad de las acciones de varios turnos en uso (RIT-4). */
	velocidadDeActividades(): VelocidadDeActividades {
		return velocidadDeActividades;
	},

	/** Empieza a usar esta velocidad y la guarda. Lanza un error si no es una de `VELOCIDADES_DE_ACTIVIDADES`. */
	cambiarVelocidadDeActividades(velocidad: string): void {
		if (!esVelocidad(velocidad)) {
			throw new Error(`Velocidad de las actividades inválida: ${ velocidad }. Tiene que ser una de ${ VELOCIDADES_DE_ACTIVIDADES.join(', ') }.`);
		}
		velocidadDeActividades = velocidad;
		escribir();
	},

	/** Si el mapa muestra los efectos del tiempo (la lluvia, la nieve, la niebla, los relámpagos). */
	efectosDelTiempo(): boolean {
		return efectosDelTiempo;
	},

	/** Muestra u oculta los efectos del tiempo, y lo guarda. */
	cambiarEfectosDelTiempo(activos: boolean): void {
		efectosDelTiempo = activos;
		escribir();
	},

	/** Si se muestran los consejos de primera vez (CONS-4 de `specs/archivo/25-ayuda-en-el-juego.md`, `Show tips`). */
	consejos(): boolean {
		return consejosActivos;
	},

	/** Muestra u oculta los consejos, y lo guarda. Los que no se vieron vuelven a poder salir al prenderlos. */
	cambiarConsejos(activos: boolean): void {
		consejosActivos = activos;
		escribir();
	},

	/** Los consejos que ya vio el jugador, en cualquier partida, en el orden en que los vio. */
	consejosVistos(): readonly IdConsejo[] {
		return consejosVistos;
	},

	/** Si ya vio el consejo. */
	vioElConsejo(id: IdConsejo): boolean {
		return consejosVistos.includes(id);
	},

	/** Marca el consejo como visto, y lo guarda. */
	marcarConsejoVisto(id: IdConsejo): void {
		if (consejosVistos.includes(id)) return;
		consejosVistos = [...consejosVistos, id];
		escribir();
	},

	/** Olvida los consejos vistos (`Show all tips again`): todos pueden volver a salir. Lo guarda. */
	olvidarConsejos(): void {
		consejosVistos = [];
		escribir();
	},

};
