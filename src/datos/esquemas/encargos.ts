import { esquemaCantidadRecolectada } from './componentes';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/** Los huecos que puede tener el `nombre` de cada tipo de encargo: los llena `nombreDelEncargo` con su objetivo. */
export const HUECOS_DEL_NOMBRE = {
	traer: ['cantidad', 'item'],
	cazar: ['presa'],
	despejar: ['lugar'],
	llevar: [],
} as const satisfies Record<string, readonly string[]>;

/** Lo que se cobra al cumplirlo. */
const esquemaRecompensa = z.strictObject({
	/** Por cuánto se multiplican las monedas del nivel de su objetivo (`MONEDAS_POR_NIVEL`). */
	monedas: z.number().positive(),
	/** Cuánto sube la reputación con la facción de la aldea. */
	reputacion: z.number().int().min(1),
	/** Una tabla de `botin.json`: además, un item de ella del nivel de su objetivo. */
	botin: esquemaId.optional(),
});

/** Uno de los items que se pueden pedir. */
const esquemaItemPedido = z.strictObject({
	id: esquemaId,
	/** Cuántos, en el nivel 1: un número o entre dos. */
	cantidad: esquemaCantidadRecolectada,
	/** Cuántos más por cada nivel después del primero, redondeando la suma. */
	porNivel: z.number().min(0).optional(),
});

const comunes = {
	id: esquemaId,
	/** Lo que se pide, con huecos para su objetivo: `Bring {cantidad} {item}`. */
	nombre: textoNoVacio,
	descripcion: textoNoVacio,
	/** Cuántos días hay para cumplirlo, desde que se acepta. */
	plazo: z.number().positive(),
	recompensa: esquemaRecompensa,
};

/** A cuántas regiones de la aldea se busca el objetivo. Sin el campo, `DISTANCIA_DE_ENCARGO`. */
const distancia = z.number().int().min(1).optional();

/**
 * Un tipo de encargo de `encargos.json` (spec `specs/archivo/59-encargos.md`, ENG-1): lo que pide una aldea, su plazo y lo que paga. Qué
 * se pide exactamente (el item, el grupo de animales, la locación o la aldea) sale de lo que hay cerca (`encargos/generacion.ts`).
 */
export const esquemaEncargo = z.discriminatedUnion('tipo', [
	/** Traer una cantidad de uno de los `items`. */
	z.strictObject({ ...comunes, tipo: z.literal('traer'), items: z.array(esquemaItemPedido).min(1, { error: 'tiene que haber al menos un item' }) }),
	/** Matar a un grupo de la fauna de esa facción. */
	z.strictObject({ ...comunes, tipo: z.literal('cazar'), faccionObjetivo: esquemaId, distancia }),
	/** Matar a los enemigos de una locación. */
	z.strictObject({ ...comunes, tipo: z.literal('despejar'), distancia }),
	/** Llevar un paquete a otra aldea. */
	z.strictObject({ ...comunes, tipo: z.literal('llevar'), distancia }),
]).superRefine(({ tipo, nombre }, contexto) => {
	const huecos: readonly string[] = HUECOS_DEL_NOMBRE[tipo];
	[...nombre.matchAll(/\{([^}]*)\}/g)].filter(([, hueco]) => !huecos.includes(hueco)).forEach(([texto]) => {
		contexto.addIssue({ code: 'custom', path: ['nombre'], message: `un encargo de ${ tipo } no tiene el hueco ${ texto }` });
	});
});

export type DatosEncargo = z.infer<typeof esquemaEncargo>;
export type TipoDeEncargo = DatosEncargo['tipo'];
