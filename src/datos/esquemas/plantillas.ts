import { esquemaId } from './definiciones';
import { z } from './zod';

type Forma = Record<string, z.ZodType>;

/**
 * El esquema con todos sus campos opcionales, también los de sus componentes (en profundidad). Sigue rechazando
 * los campos desconocidos. Pierde los `refine` de los objetos, que solo tienen sentido en una definición completa.
 */
export function parcial(esquema: z.ZodObject): z.ZodObject {
	const forma: Forma = {};
	Object.entries(esquema.shape as Forma).forEach(([campo, valor]) => {
		const base = valor instanceof z.ZodOptional ? valor.unwrap() as z.ZodType : valor;
		forma[campo] = (base instanceof z.ZodObject ? parcial(base) : base).optional();
	});
	return z.strictObject(forma);
}

/** Una definición abstracta ya resuelta: cualquier parte de una definición completa, con su id. */
export function esquemaAbstracta(completo: z.ZodObject): z.ZodObject {
	return parcial(completo).extend({ id: esquemaId });
}

/**
 * Lo que puede haber en un archivo de datos (para el JSON Schema del editor): una definición completa, una que
 * hereda de otra (`copiaDe`) o una abstracta (`abstracto: true`). Las dos últimas pueden estar incompletas: lo que
 * falta viene del padre, y la definición resuelta se valida al cargar.
 */
export function esquemaEntrada(completo: z.ZodObject): z.ZodType {
	const conId = esquemaAbstracta(completo);
	return z.union([
		completo,
		conId.extend({ copiaDe: esquemaId, abstracto: z.boolean().optional() }),
		conId.extend({ copiaDe: esquemaId.optional(), abstracto: z.literal(true) }),
	]);
}
