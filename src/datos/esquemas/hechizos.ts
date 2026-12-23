import { NIVEL_MAXIMO_DE_SKILL } from '../../entidades/skills/niveles';
import { esquemaTipoDeDaño, esquemaTiradaDeDaño } from './componentes';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/**
 * A qué apunta un hechizo (spec `specs/archivo/34-mana-y-hechizos.md`, HEZD-2; lo que alcanza cada uno, en `entidades/magia/hechizos.ts`):
 * - `propio`: el que lo lanza y su tile.
 * - `actor`: un actor que ve, a su alcance.
 * - `tile`: un tile que ve, a su alcance, y quien esté en él.
 * - `area`: los tiles a `radio` de un tile que ve a su alcance, y quienes estén en ellos (salvo el que lo lanza).
 * - `direccion`: los tiles de la línea hacia un tile que ve, hasta su alcance, y quienes estén en ellos.
 */
export const OBJETIVOS_DE_HECHIZO = ['propio', 'actor', 'tile', 'area', 'direccion'] as const;

/** El radio más grande de un hechizo de área. */
export const RADIO_MAXIMO_DE_HECHIZO = 3;

const idsDeEfectos = z.array(z.string()).min(1, { error: 'tiene que tener al menos un efecto' });

/**
 * Lo que hace un hechizo que sale bien (HEZD-3): a los actores alcanzados, quitarles efectos, dañarlos (sin armadura),
 * curarlos y aplicarles efectos; a los tiles alcanzados, cambiarles el terreno o prenderles fuego. Los ids se validan al cargar.
 */
export const esquemaHaceHechizo = z.strictObject({
	daño: esquemaTiradaDeDaño.optional(),
	curacion: z.number().int().positive().optional(),
	aplica: idsDeEfectos.optional(),
	quita: idsDeEfectos.optional(),
	/** Los terrenos que cambia: el de un tile alcanzado que es `de` queda en `a`. */
	transforma: z.array(z.strictObject({ de: esquemaId, a: esquemaId })).min(1, { error: 'tiene que tener al menos un cambio' }).optional(),
	/** Le prende fuego a los tiles alcanzados que pueden arder (ver `entidades/fuego/Fuego.ts`). */
	incendia: z.literal(true).optional(),
	/** De qué tipo es el daño (CRR-1 de `specs/archivo/61-criaturas.md`): `fuego`, `frio`... Sin el campo, `magia`. */
	tipo: esquemaTipoDeDaño.optional(),
}).refine((hace) => Object.keys(hace).some((campo) => campo !== 'tipo'), { error: 'tiene que hacer algo' });

/** Lo que le pasa al que lo lanza si falla con contragolpe (HEZD-3). */
export const esquemaContragolpe = z.strictObject({
	daño: esquemaTiradaDeDaño.optional(),
	aplica: idsDeEfectos.optional(),
}).refine((contragolpe) => Object.keys(contragolpe).length > 0, { error: 'tiene que hacer algo: daño o efectos' });

/**
 * Un hechizo de `hechizos.json` (spec `specs/archivo/34-mana-y-hechizos.md`, HEZD-2). No es una definición de entidad: no tiene `tipo` ni
 * hereda. La escuela, los efectos y los terrenos los valida `cargarHechizos`.
 */
export const esquemaHechizo = z.strictObject({
	id: esquemaId,
	/** Lo que se muestra, en minúscula (`fire dart`). */
	nombre: textoNoVacio,
	/** Qué hace, en una frase para el jugador. */
	descripcion: textoNoVacio,
	/** El id de su escuela: una skill con `aplica: 'hechizo'`. */
	escuela: esquemaId,
	/** El maná que gasta al salir bien (al fallar, la mitad). */
	costo: z.number().int().nonnegative(),
	/** Se resta de `lanzarHechizos`, en %. */
	dificultad: z.number().int().min(0).max(100),
	/**
	 * El nivel de su escuela que hace falta para aprenderlo (spec `specs/archivo/35-aprender-hechizos.md`, CONH-1), de un grimorio, un
	 * pergamino, un maestro o un santuario. Sin el campo, ninguno. Para lanzarlo desde un pergamino no hace falta.
	 */
	nivel: z.number().int().min(1).max(NIVEL_MAXIMO_DE_SKILL).optional(),
	/** Segundos de juego que tarda: multiplica el costo del turno. Sin el campo, 1. */
	tiempo: z.number().int().min(1).optional(),
	objetivo: z.enum(OBJETIVOS_DE_HECHIZO, {
		error: (problema) => `objetivo desconocido: ${ String(problema.input) } (se esperaba ${ OBJETIVOS_DE_HECHIZO.join(', ') })`,
	}),
	/** Hasta cuántos tiles llega: todos menos `propio`, que no lo lleva. */
	alcance: z.number().int().min(1).optional(),
	/** Solo en `area`, y ahí obligatorio. */
	radio: z.number().int().min(1).max(RADIO_MAXIMO_DE_HECHIZO).optional(),
	hace: esquemaHaceHechizo,
	contragolpe: esquemaContragolpe,
}).superRefine((hechizo, contexto) => {
	if (hechizo.objetivo === 'propio' && hechizo.alcance !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['alcance'], message: 'un hechizo propio no tiene alcance' });
	}
	if (hechizo.objetivo !== 'propio' && hechizo.alcance === undefined) {
		contexto.addIssue({ code: 'custom', path: ['alcance'], message: `un hechizo de objetivo ${ hechizo.objetivo } tiene que tener alcance` });
	}
	if (hechizo.objetivo === 'area' && hechizo.radio === undefined) {
		contexto.addIssue({ code: 'custom', path: ['radio'], message: 'un hechizo de área tiene que tener radio' });
	}
	if (hechizo.objetivo !== 'area' && hechizo.radio !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['radio'], message: 'solo un hechizo de área tiene radio' });
	}
});

export type DatosHechizo = z.infer<typeof esquemaHechizo>;
export type ObjetivoDeHechizo = typeof OBJETIVOS_DE_HECHIZO[number];
