import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/** Un umbral de una necesidad: desde cuántos minutos de carencia aplica su efecto. */
export const esquemaUmbral = z.strictObject({
	/** Minutos de carencia desde los que aplica (incluido). */
	desde: z.number().positive(),
	/** El id de un efecto permanente de `efectos.json` (sin `duracion`): lo aplica mientras dura el umbral. */
	efecto: z.string(),
	/** Lo que dice la consola al cruzarlo hacia arriba: `You are hungry. Eat something soon.` */
	aviso: textoNoVacio,
});

/** Hacia dónde mira una necesidad de temperatura: el frío crece bajo su límite; el calor, sobre él. */
export const SENTIDOS_DE_TEMPERATURA = ['frio', 'calor'] as const;

/**
 * Una necesidad que crece con la sensación térmica (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-5, TEMP-4): con `d` los grados más
 * allá de `limite` (por debajo en el frío, por encima en el calor), crece `d × porGrado` por minuto si `d` > 0; si no,
 * baja `recuperacion + (−d) × porGrado`.
 */
export const esquemaPorTemperatura = z.strictObject({
	sentido: z.enum(SENTIDOS_DE_TEMPERATURA, {
		error: (problema) => `sentido desconocido: ${ String(problema.input) } (se esperaba ${ SENTIDOS_DE_TEMPERATURA.join(' o ') })`,
	}),
	/** En °C. */
	limite: z.number(),
	porGrado: z.number().positive(),
	recuperacion: z.number().positive(),
});

/**
 * Una necesidad de `necesidades.json` (spec `specs/archivo/15-necesidades.md`): una carencia que crece con el reloj (en minutos
 * de juego), con umbrales que aplican efectos y un extremo que mata. No es una definición de entidad: no tiene `tipo`
 * ni hereda.
 */
export const esquemaNecesidad = z.strictObject({
	/** Único entre las necesidades. Es la clave de `actor.carencias` y de `usoComp.alivia`. */
	id: esquemaId,
	/** Lo que se muestra (`hunger`), en minúscula. */
	nombre: textoNoVacio,
	/** El estado sin ningún umbral, para el sidebar: `Not hungry`. */
	normal: textoNoVacio,
	/** Lo que dice la consola al volver a estar sin umbral: `You are no longer hungry.` */
	alivio: textoNoVacio,
	/** Cuánto crece por minuto de juego despierto. Sin `temperatura`, obligatorio. */
	porMinuto: z.number().positive().optional(),
	/** Cuánto cambia por minuto de juego dormido: negativo baja (el cansancio). Sin `temperatura`, obligatorio. */
	porMinutoDurmiendo: z.number().optional(),
	/**
	 * En lugar de un ritmo fijo, crece según la sensación térmica (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-5): el frío o el
	 * calor.
	 */
	temperatura: esquemaPorTemperatura.optional(),
	/** Con cuánto empieza un actor nuevo. */
	inicial: z.number().nonnegative(),
	/** De menor a mayor `desde`. */
	umbrales: z.array(esquemaUmbral).min(1, { error: 'tiene que tener al menos un umbral' }),
	/** Con la carencia en `en` minutos o más, el actor muere: `causa` es lo que dice el mensaje (`starvation`). */
	muerte: z.strictObject({
		en: z.number().positive(),
		causa: textoNoVacio,
	}),
}).superRefine((necesidad, contexto) => {
	const conRitmo = necesidad.porMinuto !== undefined || necesidad.porMinutoDurmiendo !== undefined;
	if (necesidad.temperatura && conRitmo) {
		contexto.addIssue({ code: 'custom', path: ['temperatura'], message: 'una necesidad que crece con la temperatura no lleva porMinuto ni porMinutoDurmiendo' });
	}
	if (!necesidad.temperatura) {
		if (necesidad.porMinuto === undefined) {
			contexto.addIssue({ code: 'custom', path: ['porMinuto'], message: 'falta: una necesidad sin temperatura crece porMinuto' });
		}
		if (necesidad.porMinutoDurmiendo === undefined) {
			contexto.addIssue({ code: 'custom', path: ['porMinutoDurmiendo'], message: 'falta: una necesidad sin temperatura cambia porMinutoDurmiendo' });
		}
	}
	necesidad.umbrales.forEach((umbral, i) => {
		if (i > 0 && umbral.desde <= necesidad.umbrales[i - 1].desde) {
			contexto.addIssue({ code: 'custom', path: ['umbrales', i, 'desde'], message: 'tiene que ser mayor que el del umbral anterior' });
		}
	});
	const ultimo = necesidad.umbrales[necesidad.umbrales.length - 1];
	if (ultimo && necesidad.muerte.en <= ultimo.desde) {
		contexto.addIssue({ code: 'custom', path: ['muerte', 'en'], message: 'tiene que ser mayor que el desde del último umbral' });
	}
});

export type DatosNecesidad = z.infer<typeof esquemaNecesidad>;
export type DatosUmbral = z.infer<typeof esquemaUmbral>;
export type DatosPorTemperatura = z.infer<typeof esquemaPorTemperatura>;
export type SentidoDeTemperatura = typeof SENTIDOS_DE_TEMPERATURA[number];
