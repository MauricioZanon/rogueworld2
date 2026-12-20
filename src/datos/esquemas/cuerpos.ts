import { RANURAS_DE_ARMADURA } from '../../entidades/ranuras';
import { PARTE_CABEZA, PARTE_TORSO } from '../../entidades/RegistroDeCuerpos';
import { esquemaModificador } from './componentes';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/** Los estados de una parte que tienen consecuencias, del más leve al más grave. Sin ninguno, está sana. */
export const ESTADOS_CON_CONSECUENCIAS = ['herida', 'malherida', 'inutilizada'] as const;
export type EstadoConConsecuencias = typeof ESTADOS_CON_CONSECUENCIAS[number];

/** Lo que puede impedir una parte dañada (ver `impide` en `entidades/cuerpo.ts`). */
export const IMPEDIMENTOS = ['correr', 'dosManos', 'escudo', 'descansar'] as const;
export type Impedimento = typeof IMPEDIMENTOS[number];

/** Los stats que las consecuencias no pueden cambiar: la resistencia de una parte sale de la vida máxima, y no terminaría nunca. */
const STATS_SIN_CONSECUENCIAS: readonly string[] = ['CON', 'saludMaxima'];

/** Lo que le pasa al actor mientras una parte está en un estado: modificadores de sus stats y lo que no puede hacer. */
export const esquemaConsecuencia = z.strictObject({
	modificadores: z.array(esquemaModificador.refine(({ stat }) => !STATS_SIN_CONSECUENCIAS.includes(stat), {
		error: `una consecuencia no puede cambiar ${ STATS_SIN_CONSECUENCIAS.join(' ni ') }: de ahí sale la resistencia de la parte`,
		path: ['stat'],
	})).optional(),
	impide: z.array(z.enum(IMPEDIMENTOS, {
		error: (problema) => `impedimento desconocido: ${ String(problema.input) } (se esperaba ${ IMPEDIMENTOS.join(', ') })`,
	})).min(1).optional(),
}).refine(({ modificadores, impide }) => !!modificadores?.length || !!impide, { error: 'no hace nada: tiene que tener modificadores o impide' });

/** Una parte de un cuerpo (spec `specs/archivo/50-partes-del-cuerpo.md`, PCD-1). */
export const esquemaParte = z.strictObject({
	/** Única en el cuerpo. Es la clave del daño guardado (`actor.partes`) y de los efectos de la parte. */
	id: esquemaId,
	/** Lo que se muestra ("left leg"). */
	nombre: textoNoVacio,
	/** El nombre corto del sidebar ("L. leg"). Sin el campo, el nombre. */
	corto: textoNoVacio.optional(),
	/** Una que tiene su par: cómo se llama sin el lado, una sola y las dos ("leg", "legs"). La interfaz las junta. */
	miembro: z.strictObject({ nombre: textoNoVacio, plural: textoNoVacio }).optional(),
	/** El nombre es plural ("forelegs"): `Your forelegs are broken!`. */
	enPlural: z.literal(true).optional(),
	/** El peso en la tirada de dónde pega un golpe. */
	tamaño: z.number().positive(),
	/** Cuánto daño aguanta: la fracción de la vida máxima. */
	resistencia: z.number().gt(0).max(1),
	/** Destruida, mata. */
	vital: z.literal(true).optional(),
	/** La causa de la muerte, si es vital ("a crushed skull"). */
	muerte: textoNoVacio.optional(),
	/** Las ranuras del equipo que la cubren, para las piezas sin `cubre`. */
	ranuras: z.array(z.enum(RANURAS_DE_ARMADURA, {
		error: (problema) => `ranura inválida: ${ String(problema.input) } (se esperaba ${ RANURAS_DE_ARMADURA.join(', ') })`,
	})).optional(),
	/** Lo que pasa en cada estado. Cada uno dice todo lo suyo: no se suma al de los más leves. */
	consecuencias: z.strictObject({
		herida: esquemaConsecuencia.optional(),
		malherida: esquemaConsecuencia.optional(),
		inutilizada: esquemaConsecuencia.optional(),
	}).optional(),
}).superRefine((parte, contexto) => {
	if (parte.vital && parte.muerte === undefined) {
		contexto.addIssue({ code: 'custom', path: ['muerte'], message: 'una parte vital pide muerte: la causa que se muestra' });
	}
	if (!parte.vital && parte.muerte !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['muerte'], message: 'solo una parte vital tiene muerte' });
	}
});

/** Un cuerpo de `cuerpos.json` (PCD-1). No es una definición de entidad: no tiene `tipo` ni hereda. Sin partes, un golpe solo baja la vida. */
export const esquemaCuerpo = z.strictObject({
	id: esquemaId,
	nombre: textoNoVacio,
	/** En orden: es el orden en que se muestran y en que se elige cuál tratar. */
	partes: z.array(esquemaParte),
}).superRefine(({ partes }, contexto) => {
	partes.forEach(({ id }, i) => {
		if (partes.findIndex((otra) => otra.id === id) !== i) {
			contexto.addIssue({ code: 'custom', path: ['partes', i, 'id'], message: `parte repetida: ${ id }` });
		}
	});
	if (partes.length === 0) return;
	[PARTE_CABEZA, PARTE_TORSO].forEach((id) => {
		if (!partes.some((parte) => parte.id === id && parte.vital)) {
			contexto.addIssue({ code: 'custom', path: ['partes'], message: `falta una parte vital ${ id }: todo cuerpo con partes tiene una cabeza y un torso vitales` });
		}
	});
});

export type DatosCuerpo = z.infer<typeof esquemaCuerpo>;
export type DatosParte = z.infer<typeof esquemaParte>;
export type DatosConsecuencia = z.infer<typeof esquemaConsecuencia>;
