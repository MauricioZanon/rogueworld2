import { ATRIBUTOS, STATS_DERIVADOS } from '../../entidades/stats/tipos';
import { esquemaId } from './definiciones';
import { z } from './zod';

const STATS = [...ATRIBUTOS, ...STATS_DERIVADOS] as const;

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/** Un modificador que aplica el efecto mientras dura: la fuente y el nombre son los del efecto. */
export const esquemaModificadorDeEfecto = z.strictObject({
	stat: z.enum(STATS, {
		error: (problema) => `stat desconocido: ${ String(problema.input) } (se esperaba ${ STATS.join(', ') })`,
	}),
	/** Las sumas se aplican antes que los multiplicadores (ver `Stats`). */
	tipo: z.enum(['suma', 'multiplicador']),
	valor: z.number(),
}).superRefine((modificador, contexto) => {
	if (modificador.tipo === 'multiplicador' && modificador.valor < 0) {
		contexto.addIssue({ code: 'custom', path: ['valor'], message: 'un multiplicador no puede ser negativo' });
	}
});

/** Lo que hace el efecto cada `cada` segundos de juego: daño o curación, uno de los dos. */
export const esquemaPeriodico = z.strictObject({
	/** Segundos de juego entre un pulso y el siguiente. */
	cada: z.number().positive(),
	/** Vida que quita en cada pulso. */
	daño: z.number().positive().optional(),
	/** Vida que devuelve en cada pulso, sin pasar de la máxima. */
	curacion: z.number().positive().optional(),
}).superRefine((periodico, contexto) => {
	if ((periodico.daño === undefined) === (periodico.curacion === undefined)) {
		contexto.addIssue({ code: 'custom', message: 'tiene que tener daño o curacion (uno de los dos)' });
	}
});

/** Un efecto de `efectos.json`. No es una definición de entidad: no tiene `tipo` ni hereda. */
export const esquemaEfecto = z.strictObject({
	/** Único entre los efectos. La fuente de sus modificadores es `efecto:<id>`. */
	id: esquemaId,
	/** Lo que se muestra ("envenenado"). */
	nombre: textoNoVacio,
	/** Una frase corta para el jugador, que se muestra al pasar el mouse. */
	descripcion: textoNoVacio,
	/** Si es malo para quien lo tiene (sin el campo, no). */
	perjudicial: z.boolean().optional(),
	/** Segundos de juego. Sin el campo, es permanente: dura hasta que su fuente lo quita. */
	duracion: z.number().positive().optional(),
	modificadores: z.array(esquemaModificadorDeEfecto).optional(),
	periodico: esquemaPeriodico.optional(),
});

export type DatosEfecto = z.infer<typeof esquemaEfecto>;
