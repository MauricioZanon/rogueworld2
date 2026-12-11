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

/**
 * Una necesidad de `necesidades.json` (spec `specs/archivo/necesidades.md`): una carencia que crece con el reloj (en minutos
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
	/** Cuánto crece por minuto de juego despierto. */
	porMinuto: z.number().positive(),
	/** Cuánto cambia por minuto de juego dormido: negativo baja (el cansancio). */
	porMinutoDurmiendo: z.number(),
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
