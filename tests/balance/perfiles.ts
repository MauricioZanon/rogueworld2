import { z } from 'zod';
import Actor from '../../src/entidades/Actor';
import { DEFINICION_DEL_PERSONAJE, eleccionDelPersonaje } from '../../src/entidades/creacion/creacion';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory, { OpcionesDeActor } from '../../src/entidades/EntidadFactory';
import { ponerEquipo, ranuraDe } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { RANURAS } from '../../src/entidades/ranuras';
import { experienciaParaNivel, NIVEL_MAXIMO_DE_SKILL } from '../../src/entidades/skills/Skills';
import { RegistroDeSkills } from '../../src/entidades/skills/RegistroDeSkills';
import { Tipo } from '../../src/entidades/Tipos';
import { IdEntidad } from '../../src/types/types';
import DATOS_DE_PERFILES from './perfiles.json';

/**
 * Los perfiles del jugador por nivel del mundo (HBP de `specs/archivo/48-herramientas-de-balance.md`): con qué llega a cada nivel
 * un jugador que juega bien. No es lo que da un trasfondo: es la expectativa contra la que se balancea el contenido.
 */

export const NIVELES_DEL_MUNDO = [1, 2, 3, 4, 5, 6, 7, 8] as const;

const ATRIBUTOS = ['STR', 'DEX', 'INT', 'CUN', 'WIS', 'CON'] as const;

const esquemaDeItem = z.union([z.string(), z.object({ id: z.string(), cantidad: z.number().int().positive() }).strict()]);

const esquemaDePerfil = z.object({
	nivel: z.number().int().min(1).max(8),
	/** Qué representa, para el reporte: `Level 3: iron weapon, chain mail...`. */
	descripcion: z.string(),
	/** El personaje armado de `personajes.json` del que parte (su raza, trasfondo, atributos y traits). */
	personaje: z.string().optional(),
	raza: z.string().optional(),
	traits: z.array(z.string()).optional(),
	/** La diferencia con la base, como `actor.atributos`; reemplaza a la del personaje. */
	atributos: z.partialRecord(z.enum(ATRIBUTOS), z.number().int()).optional(),
	/** El nivel de cada skill: reemplaza al que le dan la raza y el trasfondo. */
	skills: z.record(z.string(), z.number().int().min(0).max(NIVEL_MAXIMO_DE_SKILL)).optional(),
	/** Lo que lleva puesto, por ranura: reemplaza a lo que tenía ahí (que deja de llevar). */
	equipo: z.partialRecord(z.enum(RANURAS), z.string()).optional(),
	/** Lo que lleva además de lo de siempre: consumibles, munición. */
	inventario: z.array(esquemaDeItem).optional(),
}).strict();

export type Perfil = z.infer<typeof esquemaDePerfil>;

/**
 * Valida los perfiles (la forma y que existan las referencias) y los devuelve por nivel. Un error nombra el nivel y el campo:
 * `Perfil de nivel 3, equipo.torso: no existe el item iron_mail`.
 */
export function cargarPerfiles(datos: unknown): Map<number, Perfil> {
	const lista = z.array(z.unknown()).parse(datos);
	const cargados = new Map<number, Perfil>();
	lista.forEach((dato, indice) => {
		const resultado = esquemaDePerfil.safeParse(dato);
		if (!resultado.success) {
			const nivel = (dato as { nivel?: unknown })?.nivel ?? `#${ indice }`;
			const problema = resultado.error.issues[0];
			throw new Error(`Perfil de nivel ${ nivel }, ${ problema.path.join('.') || 'perfil' }: ${ problema.message }`);
		}
		const perfil = resultado.data;
		if (cargados.has(perfil.nivel)) throw new Error(`Perfil de nivel ${ perfil.nivel }: está repetido`);
		validarReferencias(perfil);
		cargados.set(perfil.nivel, perfil);
	});
	return cargados;
}

function validarReferencias(perfil: Perfil): void {
	const error = (campo: string, problema: string): Error => new Error(`Perfil de nivel ${ perfil.nivel }, ${ campo }: ${ problema }`);
	if (perfil.personaje !== undefined) {
		try {
			eleccionDelPersonaje(perfil.personaje, () => 0);
		} catch {
			throw error('personaje', `no existe el personaje ${ perfil.personaje }`);
		}
	}
	Object.keys(perfil.skills ?? {}).forEach((skill) => {
		if (!RegistroDeSkills.existe(skill)) throw error(`skills.${ skill }`, `no existe la skill ${ skill }`);
	});
	Object.entries(perfil.equipo ?? {}).forEach(([ranura, id]) => {
		if (!esItem(id)) throw error(`equipo.${ ranura }`, `no existe el item ${ id }`);
		const ranuraDelItem = ranuraDe(EntidadFactory.crearItem(id as IdEntidad));
		if (ranuraDelItem !== ranura) throw error(`equipo.${ ranura }`, `el item ${ id } va en ${ ranuraDelItem ?? 'ninguna ranura' }`);
	});
	(perfil.inventario ?? []).forEach((inicial, indice) => {
		const id = typeof inicial === 'string' ? inicial : inicial.id;
		if (!esItem(id)) throw error(`inventario.${ indice }`, `no existe el item ${ id }`);
	});
}

function esItem(id: string): boolean {
	return Definiciones.existe(id) && Definiciones.obtener(id).tipo === Tipo.ITEM;
}

let perfilesCargados: Map<number, Perfil> | null = null;

/** Los perfiles de `perfiles.json`, validados la primera vez que se piden. */
export function perfiles(): Map<number, Perfil> {
	perfilesCargados ??= cargarPerfiles(DATOS_DE_PERFILES);
	return perfilesCargados;
}

export function perfilDeNivel(nivel: number): Perfil {
	const perfil = perfiles().get(nivel);
	if (!perfil) throw new Error(`No hay un perfil de nivel ${ nivel }`);
	return perfil;
}

/** Las opciones de `crearEntidad` del perfil: las del personaje, con la raza, los traits y los atributos del perfil encima. */
function opcionesDelPerfil(perfil: Perfil): OpcionesDeActor {
	const base: OpcionesDeActor = perfil.personaje ? eleccionDelPersonaje(perfil.personaje, () => 0) : {};
	return {
		...base,
		raza: perfil.raza ?? base.raza,
		traits: perfil.traits ?? base.traits,
		atributos: perfil.atributos ?? base.atributos,
	};
}

/**
 * Crea al jugador (`crearEntidad`, así que entra a la cola de turnos) con el perfil de ese nivel (HBP-2): las skills en su nivel,
 * el equipo puesto (lo que reemplaza deja de llevarlo) y los items del inventario. Acepta también un perfil armado a mano.
 */
export function jugadorDePerfil(nivelOPerfil: number | Perfil): Actor {
	const perfil = typeof nivelOPerfil === 'number' ? perfilDeNivel(nivelOPerfil) : nivelOPerfil;
	if (typeof nivelOPerfil !== 'number') validarReferencias(perfil);
	const jugador = EntidadFactory.crearEntidad(DEFINICION_DEL_PERSONAJE, opcionesDelPerfil(perfil));
	Object.entries(perfil.skills ?? {}).forEach(([skill, nivel]) => {
		jugador.skills[skill] = experienciaParaNivel(nivel);
	});
	Object.values(perfil.equipo ?? {}).forEach((id) => {
		const quitados = ponerEquipo(jugador, EntidadFactory.crearItem(id as IdEntidad));
		// Lo que reemplaza no lo lleva encima: pesaría.
		const items = jugador.inventarioComp.items;
		quitados.forEach((item) => items.splice(items.indexOf(item), 1));
	});
	(perfil.inventario ?? []).forEach((inicial) => {
		const { id, cantidad } = typeof inicial === 'string' ? { id: inicial, cantidad: 1 } : inicial;
		agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
	});
	return jugador;
}
