import { Tipo } from '../../entidades/Tipos';
import { FLAGS } from '../../types/types';
import {
	esquemaArma, esquemaArmadura, esquemaArrojadizo, esquemaCombate, esquemaIA, esquemaInventario, esquemaMovimiento, esquemaNombre, esquemaRender, esquemaStats, esquemaUso,
	esquemaVision
} from './componentes';
import { z } from './zod';

/** Formato de los ids de las definiciones: minúsculas, dígitos y guiones bajos, empezando por una letra. */
export const FORMATO_ID = /^[a-z][a-z0-9_]*$/;

export const esquemaId = z.string().regex(FORMATO_ID, { error: `formato inválido (se esperaba ${ FORMATO_ID.source })` });

const esquemaFlags = z.array(z.enum(FLAGS, {
	error: (problema) => `flag desconocido: ${ String(problema.input) }`,
}));

/** Los campos que tiene toda definición. */
const camposComunes = {
	/** Identifica a la definición: lo usan `crearEntidad`, `obtenerDefinicion` y las referencias entre definiciones. */
	id: esquemaId,
	nombreComp: esquemaNombre,
	renderComp: esquemaRender,
	/** Sin flags equivale a `[]`. */
	flags: esquemaFlags.optional(),
};

export const esquemaTerreno = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.TERRENO),
	/** Id del terreno en que se convierte al excavarlo: tiene que ser un terreno con el flag `PISO`. */
	pisoEquivalente: esquemaId.optional(),
	/** Una puerta cerrada: el id del terreno en que se convierte al abrirla (la puerta abierta). */
	abrir: esquemaId.optional(),
	/** Una puerta abierta: el id del terreno en que se convierte al cerrarla (la puerta cerrada). */
	cerrar: esquemaId.optional(),
	/**
	 * Cuánto más tarda el próximo turno de un actor que entra en este terreno (por ejemplo, 2 en el agua poco
	 * profunda). Sin el campo, 1. No puede ser menor que 1: el A* supone que ningún paso cuesta menos.
	 */
	costoMovimiento: z.number().min(1).optional(),
});

export const esquemaFeature = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.FEATURE),
});

export const esquemaActor = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.ACTOR),
	/** El id de su facción (`facciones.json`): decide a quién ataca. Sin facción, es neutral con quien no le sea hostil. */
	faccion: esquemaId.optional(),
	statsComp: esquemaStats.optional(),
	visionComp: esquemaVision.optional(),
	/** Su ataque natural y su armadura natural; sin él, pelea con `DAÑO_DESARMADO_POR_DEFECTO` y sin armadura. */
	combateComp: esquemaCombate.optional(),
	aiComp: esquemaIA.optional(),
	movimientoComp: esquemaMovimiento.optional(),
	/** Puede cargar items (y empieza con los de `inicial`). */
	inventarioComp: esquemaInventario.optional(),
}).superRefine((actor, contexto) => {
	// La salud máxima y el peso máximo se derivan de los atributos (ver `entidades/stats/derivados.ts`).
	if (actor.statsComp?.base) return;
	if (actor.statsComp?.salud) {
		contexto.addIssue({ code: 'custom', path: ['statsComp', 'base'], message: 'falta: la salud máxima se deriva de CON' });
	}
	if (actor.inventarioComp) {
		contexto.addIssue({ code: 'custom', path: ['statsComp', 'base'], message: 'falta: el peso máximo que puede cargar se deriva de STR' });
	}
});

export const esquemaItem = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.ITEM),
	/** En kg: el de una unidad (una pila pesa esto por su cantidad). */
	peso: z.number().nonnegative(),
	/** Varias unidades forman una pila: un solo item con `cantidad`. Sin el campo, no. */
	apilable: z.boolean().optional(),
	/** Se empuña en la mano principal (ver `entidades/equipo.ts`). */
	armaComp: esquemaArma.optional(),
	/** Se lleva puesto en su ranura (ver `entidades/equipo.ts`). */
	armaduraComp: esquemaArmadura.optional(),
	/** Se come, se bebe o se usa, y se gasta (ver `acciones/Usar.ts`). */
	usoComp: esquemaUso.optional(),
	/** Se arroja bien: su daño al arrojarlo (ver `entidades/distancia.ts`). */
	arrojadizoComp: esquemaArrojadizo.optional(),
}).superRefine((item, contexto) => {
	if (item.armaComp && item.armaduraComp) {
		contexto.addIssue({ code: 'custom', path: ['armaduraComp'], message: 'un item no puede tener armaComp y armaduraComp: va en una sola ranura' });
	}
	if (item.apilable && (item.armaComp || item.armaduraComp)) {
		contexto.addIssue({ code: 'custom', path: ['apilable'], message: 'un item apilable no se puede equipar (no puede tener armaComp ni armaduraComp)' });
	}
});

const TIPOS_DEFINIDOS = [Tipo.TERRENO, Tipo.FEATURE, Tipo.ACTOR, Tipo.ITEM];

/** Cualquier definición: el campo `tipo` decide con qué esquema se valida el resto. */
export const esquemaDefinicion = z.discriminatedUnion('tipo', [esquemaTerreno, esquemaFeature, esquemaActor, esquemaItem], {
	error: (problema) => problema.code === 'invalid_union'
		? `inválido: se esperaba ${ TIPOS_DEFINIDOS.join(', ') }`
		: undefined,
});

export type DefinicionTerreno = z.infer<typeof esquemaTerreno>;
export type DefinicionFeature = z.infer<typeof esquemaFeature>;
export type DefinicionActor = z.infer<typeof esquemaActor>;
export type DefinicionItem = z.infer<typeof esquemaItem>;
export type Definicion = z.infer<typeof esquemaDefinicion>;
