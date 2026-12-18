import { RADIO_MAXIMO_DE_LUZ } from '../../mapa/fuentesDeLuz';
import { esquemaModificador } from './componentes';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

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
	/** Los que aplica mientras dura: su fuente es `efecto:<id>` y su nombre, el del efecto. */
	modificadores: z.array(esquemaModificador).optional(),
	periodico: esquemaPeriodico.optional(),
	/**
	 * El efecto en que se convierte al vencer sin que nadie lo quite (spec `specs/archivo/19-heridas-y-enfermedades.md`, HERD-1): la
	 * herida sin limpiar se infecta. Pide `duracion`; el id se valida al cargar.
	 */
	alVencer: z.string().optional(),
	/**
	 * Quien lo tiene ilumina como si llevara una luz encendida, con ese radio (spec `specs/archivo/34-mana-y-hechizos.md`, HEZD-5): la luz
	 * mágica, sin ocupar una mano.
	 */
	luz: z.strictObject({ radio: z.number().int().min(1).max(RADIO_MAXIMO_DE_LUZ) }).optional(),
}).refine((efecto) => efecto.alVencer === undefined || efecto.duracion !== undefined, {
	error: 'alVencer pide duracion: un efecto permanente no vence',
	path: ['alVencer'],
});

export type DatosEfecto = z.infer<typeof esquemaEfecto>;
