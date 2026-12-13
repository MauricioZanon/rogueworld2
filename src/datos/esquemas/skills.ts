import { ATRIBUTOS, STATS_DERIVADOS } from '../../entidades/stats/tipos';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

const STATS = [...ATRIBUTOS, ...STATS_DERIVADOS] as const;

/**
 * Cuándo da una skill su bonificación (ver `entidades/skills/bonificaciones.ts`):
 * - `ataque`: si es la skill con la que ataca (la del arma de la mano principal o, sin arma, `desarmado`).
 * - `equipo`: si tiene puesto un item de esa skill (un escudo).
 * - `siempre`: siempre (la esquiva).
 * - `crafteo`: si craftea una receta de esa skill (ver `vistaDelCrafteo` en `entidades/crafteo/crafteo.ts`).
 * - `hechizo`: si lanza un hechizo de esa escuela (ver `vistaDelLanzamiento` en `entidades/magia/hechizos.ts`).
 */
export const APLICA_DE_SKILL = ['ataque', 'equipo', 'siempre', 'crafteo', 'hechizo'] as const;

/** Lo que suma una skill a un stat por cada nivel. */
export const esquemaBonificacionPorNivel = z.strictObject({
	stat: z.enum(STATS, {
		error: (problema) => `stat desconocido: ${ String(problema.input) } (se esperaba ${ STATS.join(', ') })`,
	}),
	valor: z.number().refine((valor) => valor !== 0, { error: 'no puede ser 0' }),
});

/** Una skill de `skills.json`. No es una definición de entidad: no tiene `tipo` ni hereda. */
export const esquemaSkill = z.strictObject({
	/** Único entre las skills. La fuente de sus bonificaciones es `skill:<id>`. */
	id: esquemaId,
	/** Lo que se muestra ("armas cortas"), en minúscula: la interfaz la pone en mayúscula al principio de una línea. */
	nombre: textoNoVacio,
	/** Qué es y cómo se practica, en una frase para el jugador. */
	descripcion: textoNoVacio,
	aplica: z.enum(APLICA_DE_SKILL, {
		error: (problema) => `aplica desconocido: ${ String(problema.input) } (se esperaba ${ APLICA_DE_SKILL.join(', ') })`,
	}),
	/** Lo que suma a cada stat por nivel, mientras aplica. */
	porNivel: z.array(esquemaBonificacionPorNivel).min(1, { error: 'tiene que dar algo: al menos una bonificación' }),
});

export type DatosSkill = z.infer<typeof esquemaSkill>;
export type AplicaDeSkill = typeof APLICA_DE_SKILL[number];
