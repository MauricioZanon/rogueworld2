import { IDS_CUALIDADES } from '../../entidades/cualidades';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/**
 * Las categorías de la pantalla de crafteo, en el orden en que se muestran (spec `specs/archivo/21-recetas-y-crafteo.md`, RCD-1).
 * Sin dependencias: la vista las nombra (`NOMBRES_DE_CATEGORIAS` en `controllers/controlCrafteo.ts`).
 */
export const CATEGORIAS_DE_RECETAS = [
	'herramientas', 'armas', 'ropa', 'comida', 'medicina', 'alquimia', 'fuego', 'materiales', 'construccion', 'muebles',
] as const;

/** Un item (o, en el resultado, una feature) y cuántos: 1 por defecto. */
export const esquemaCantidadDeReceta = z.strictObject({
	id: esquemaId,
	cantidad: z.number().int().min(1).optional(),
});

/** Una herramienta que pide la receta: una cualidad con un nivel mínimo (1 por defecto). No se gasta. */
export const esquemaHerramientaDeReceta = z.strictObject({
	cualidad: z.enum(IDS_CUALIDADES, {
		error: (problema) => `cualidad desconocida: ${ String(problema.input) } (se esperaba ${ IDS_CUALIDADES.join(', ') })`,
	}),
	nivel: z.number().int().min(1).optional(),
});

/**
 * Una receta de `recetas.json` (spec `specs/archivo/21-recetas-y-crafteo.md`, RCD-1): qué da, qué gasta, qué pide y cuánto tarda. No es
 * una definición de entidad: no tiene `tipo` ni hereda. Las referencias (items, features, la skill) las valida
 * `cargarRecetas`.
 */
export const esquemaReceta = z.strictObject({
	/** Único entre las recetas. Es lo que guarda la actividad de craftear. */
	id: esquemaId,
	/** Dónde se muestra en la pantalla de crafteo. */
	categoria: z.enum(CATEGORIAS_DE_RECETAS, {
		error: (problema) => `categoría desconocida: ${ String(problema.input) } (se esperaba ${ CATEGORIAS_DE_RECETAS.join(', ') })`,
	}),
	/**
	 * Lo que da: un item (al inventario), o una feature o un terreno, que se construyen en un tile de al lado (spec
	 * `specs/archivo/23-construccion-y-muebles.md`, COND-1).
	 */
	resultado: esquemaCantidadDeReceta,
	/**
	 * Lo que gasta: cada componente es una lista de alternativas, y se usa la primera que alcanza con lo que hay cerca
	 * (la antorcha: fibra o aceite).
	 */
	componentes: z.array(
		z.array(esquemaCantidadDeReceta).min(1, { error: 'cada componente tiene que tener al menos una alternativa' })
	).min(1, { error: 'tiene que gastar algo: al menos un componente' }),
	/** Las cualidades que tiene que tener algo cerca (llevado o en el suelo). No se gastan. */
	herramientas: z.array(esquemaHerramientaDeReceta).optional(),
	/** Si hace falta algo con qué encender (un yesquero, una antorcha encendida, un fuego al lado): la fogata. */
	encender: z.literal(true).optional(),
	/** Features de las que tiene que haber una en el tile del actor o al lado (alternativas): el fuego para cocinar. */
	cerca: z.array(esquemaId).min(1, { error: 'tiene que tener al menos una feature' }).optional(),
	/** La skill de crafteo que practica y que la acelera. */
	skill: esquemaId.optional(),
	/** El nivel mínimo de la skill para hacerla (0 por defecto). */
	nivel: z.number().int().min(0).optional(),
	/**
	 * El nivel de su skill con el que se aprende practicando (spec `specs/archivo/22-aprender-recetas.md`, APD-2): al llegar a él, el
	 * actor la conoce. Sin el campo, la práctica no la enseña.
	 */
	conPractica: z.number().int().min(1).optional(),
	/** El verbo en inglés (`cook`): por defecto, `make` (o `build`, si el resultado es una feature). */
	verbo: textoNoVacio.optional(),
	/** Segundos de juego, sin práctica. */
	tiempo: z.number().positive(),
}).superRefine((receta, contexto) => {
	if (receta.nivel !== undefined && receta.skill === undefined) {
		contexto.addIssue({ code: 'custom', path: ['nivel'], message: 'pide una skill: sin skill no hay nivel' });
	}
	if (receta.conPractica !== undefined && receta.skill === undefined) {
		contexto.addIssue({ code: 'custom', path: ['conPractica'], message: 'pide una skill: se aprende practicándola' });
	}
	if (receta.conPractica !== undefined && receta.conPractica < (receta.nivel ?? 0)) {
		contexto.addIssue({ code: 'custom', path: ['conPractica'], message: `no puede ser menor que el nivel (${ receta.nivel }): se aprendería sin poder hacerla` });
	}
});

export type DatosReceta = z.infer<typeof esquemaReceta>;
export type DatosCantidadDeReceta = z.infer<typeof esquemaCantidadDeReceta>;
export type CategoriaDeReceta = typeof CATEGORIAS_DE_RECETAS[number];
