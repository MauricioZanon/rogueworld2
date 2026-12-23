import { esquemaCantidadRecolectada } from './componentes';
import { esquemaId } from './definiciones';
import { esquemaNiveles } from './niveles';
import { z } from './zod';

/** Algo que puede salir de una tabla: un item o un sorteo en otra tabla. */
const esquemaEntradaDeBotin = z.strictObject({
	/** Un item. */
	id: esquemaId.optional(),
	/** O el id de otra tabla. */
	tabla: esquemaId.optional(),
	/** Su peso entre las entradas que aceptan el nivel. */
	peso: z.number().positive(),
	/** En qué niveles del mundo sale. Sin el campo, en todos. */
	niveles: esquemaNiveles.optional(),
	/** Cuántos, si es un item que se apila: un número o entre dos. Sin el campo, 1. */
	cantidad: esquemaCantidadRecolectada.optional(),
})
	.refine(({ id, tabla }) => (id === undefined) !== (tabla === undefined), { error: 'tiene que tener un id o una tabla, uno solo' })
	.refine(({ tabla, cantidad }) => tabla === undefined || cantidad === undefined, { error: 'es de los items: una tabla no lleva cantidad', path: ['cantidad'] });

/** Una tabla de `botin.json` (spec `specs/archivo/57-niveles-del-mundo.md`, BTN-1): lo que se encuentra, por nivel. No tiene nombre visible. */
export const esquemaTablaDeBotin = z.strictObject({
	id: esquemaId,
	entradas: z.array(esquemaEntradaDeBotin).min(1, { error: 'tiene que haber al menos una entrada' }),
});

export type DatosTablaDeBotin = z.infer<typeof esquemaTablaDeBotin>;
