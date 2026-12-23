import { RADIO_MAXIMO_DE_LUZ } from '../../mapa/fuentesDeLuz';
import { esquemaModificador, esquemaTipoDeDaño } from './componentes';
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
	/** De qué tipo es el daño (CRR-1 de `specs/archivo/61-criaturas.md`): la quemadura, `fuego`. Sin el campo, de ninguno: nada lo resiste. */
	tipo: esquemaTipoDeDaño.optional(),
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
	/** Es de una parte del cuerpo (PCE-1 de `specs/archivo/50-partes-del-cuerpo.md`): un corte en el brazo y otro en la pierna son dos. */
	porParte: z.literal(true).optional(),
	/** Deja la parte inutilizada mientras dura (PCE-3 de la misma spec): una fractura, entablillada o no. Pide `porParte`. */
	inutiliza: z.literal(true).optional(),
	/** El piso de dolor: mientras lo tiene, el dolor no baja de ahí (DLR-2 de la misma spec). Los de varios efectos se suman. */
	dolor: z.number().positive().max(100).optional(),
	/** Cuánto dolor deja de sentir mientras dura (DLR-1 de la misma spec). Los de varios efectos se suman. */
	calmante: z.number().positive().max(100).optional(),
	/**
	 * Por cuánto multiplica lo que crece cada necesidad, por id (HRV-5 de `specs/archivo/55-agricultura-y-conservacion.md`): enfermo del
	 * estómago, el hambre y la sed, 1,5. Los ids se validan al cargar.
	 */
	necesidades: z.record(z.string(), z.number().positive()).optional(),
	/** Por cuánto multiplica lo que se descansa durmiendo (HRV-5): menos de 1, se duerme mal. */
	descanso: z.number().positive().optional(),
	/** Por cuánto multiplica lo que se curan solas las partes del cuerpo (COCI-3 de la misma spec): bien alimentado, 1,1. */
	curacionDePartes: z.number().positive().optional(),
}).refine((efecto) => !efecto.inutiliza || !!efecto.porParte, {
	error: 'inutiliza pide porParte: lo que se inutiliza es una parte',
	path: ['inutiliza'],
}).refine((efecto) => efecto.alVencer === undefined || efecto.duracion !== undefined, {
	error: 'alVencer pide duracion: un efecto permanente no vence',
	path: ['alVencer'],
});

export type DatosEfecto = z.infer<typeof esquemaEfecto>;
