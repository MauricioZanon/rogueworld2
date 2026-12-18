import { avisosDeLaCreacion } from '../../entidades/creacion/avisos';
import {
	EleccionDePersonaje, eleccionDelPersonaje, motivoContraLaCreacion, motivoParaBajar, motivoParaSubir, puntosDeLaEleccion, valorElegido
} from '../../entidades/creacion/creacion';
import { costoDeAtributo } from '../../entidades/creacion/puntos';
import { RegistroDePersonajes } from '../../entidades/creacion/RegistroDePersonajes';
import { vistaPreviaDelPersonaje } from '../../entidades/creacion/vistaPrevia';
import { RegistroDeRazas } from '../../entidades/razas/RegistroDeRazas';
import { RegistroDeSkills } from '../../entidades/skills/RegistroDeSkills';
import { Skills } from '../../entidades/skills/Skills';
import { ATRIBUTOS, Atributo, NOMBRES_DE_ATRIBUTOS, Stats } from '../../entidades/stats/stats';
import { motivoParaElegir, motivoParaQuitar } from '../../entidades/traits/eleccion';
import { RegistroDeTraits } from '../../entidades/traits/RegistroDeTraits';
import { traitsDe, traitsInnatos } from '../../entidades/traits/traits';
import { RegistroDeTrasfondos } from '../../entidades/trasfondos/RegistroDeTrasfondos';
import { Opcion } from '../componentes/ListaDeOpciones';
import { DESCRIPCIONES_DE_STATS } from '../gamescreen/utils/describirPersonaje';
import { describirRaza } from '../gamescreen/utils/describirRaza';
import { describirTrait, restriccionesDelTrait } from '../gamescreen/utils/describirTrait';
import { describirTrasfondo } from '../gamescreen/utils/describirTrasfondo';

/**
 * Lo que muestran la ventana para elegir un personaje y la pantalla de creación (spec `specs/archivo/28-creacion-de-personaje.md`, punto 5),
 * sin React: las opciones de cada pestaña con sus motivos, las filas de los atributos y el resumen del personaje. Las reglas
 * son de `entidades/creacion/`: acá solo se arman los textos.
 */

/** Las pestañas de la pantalla de creación, en orden (Tab pasa a la siguiente). */
export const PESTAÑAS = ['raza', 'trasfondo', 'atributos', 'traits', 'nombre'] as const;
export type Pestaña = typeof PESTAÑAS[number];

export const NOMBRES_DE_PESTAÑAS: Record<Pestaña, string> = {
	raza: 'Race',
	trasfondo: 'Background',
	atributos: 'Attributes',
	traits: 'Traits',
	nombre: 'Name',
};

/** Las opciones de la ventana para elegir un personaje (CRI-1). */
export const CREAR_UNO_PROPIO = 'crearUnoPropio';
export const PERSONAJE_ALEATORIO = 'personajeAleatorio';

/** Las opciones de la pestaña del nombre (CRI-2): no tienen letras, porque las letras escriben el nombre. */
export const EMPEZAR = 'empezar';
export const NOMBRE_ALEATORIO = 'nombreAleatorio';

export const EXPLICACION_DE_LOS_ATRIBUTOS = 'Lowering an attribute gives points; raising it costs 1 per point, 2 above +2.';
export const PUNTOS_QUE_SE_PIERDEN = 'Unspent points are lost.';

/** La pestaña que sigue a esa (después de la última, la primera). */
export function pestañaSiguiente(pestaña: Pestaña): Pestaña {
	return PESTAÑAS[(PESTAÑAS.indexOf(pestaña) + 1) % PESTAÑAS.length];
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function letra(i: number): string {
	return String.fromCharCode('a'.charCodeAt(0) + i);
}

/**
 * Los personajes armados (el recomendado primero, con `(recommended)`), con una letra, el arquetipo, la raza y el trasfondo y,
 * al lado, cómo se juega y el resumen; después `Create your own` y `Random character` (CRI-1).
 */
export function opcionesDePersonajes(): Opcion[] {
	const personajes = [...RegistroDePersonajes.todos()].sort((a, b) => Number(!!b.recomendado) - Number(!!a.recomendado));
	const armados = personajes.map((personaje, i): Opcion => {
		const raza = RegistroDeRazas.obtener(personaje.raza).nombre;
		const trasfondo = RegistroDeTrasfondos.obtener(personaje.trasfondo).nombre;
		const { lineas, avisos } = resumenDelPersonaje(eleccionDelPersonaje(personaje.id, () => 0), { conNombre: false });
		return {
			id: personaje.id,
			letra: letra(i),
			texto: `${ mayuscula(personaje.nombre) }: ${ raza } ${ trasfondo }${ personaje.recomendado ? ' (recommended)' : '' }`,
			detalle: [personaje.descripcion, ...lineas, ...avisos.map((aviso) => `! ${ aviso }`)],
		};
	});
	return [
		...armados,
		{ id: CREAR_UNO_PROPIO, letra: letra(armados.length), texto: 'Create your own', detalle: ['Choose everything yourself.'] },
		{ id: PERSONAJE_ALEATORIO, letra: letra(armados.length + 1), texto: 'Random character', detalle: ['A random character, ready to play.'] },
	];
}

/** Las razas, con una letra, la elegida con `[x]` y, al lado, la descripción y lo que cambian (CRI-2). */
export function opcionesDeRaza(eleccion: EleccionDePersonaje): Opcion[] {
	return RegistroDeRazas.todas().map((raza, i) => ({
		id: raza.id,
		letra: letra(i),
		texto: `${ raza.id === eleccion.raza ? '[x]' : '[ ]' } ${ mayuscula(raza.nombre) }`,
		detalle: [raza.descripcion, ...describirRaza(raza)],
	}));
}

/** Los trasfondos, con una letra, el elegido con `[x]` y, al lado, la descripción y lo que dan (CRI-2). */
export function opcionesDeTrasfondo(eleccion: EleccionDePersonaje): Opcion[] {
	return RegistroDeTrasfondos.todos().map((trasfondo, i) => ({
		id: trasfondo.id,
		letra: letra(i),
		texto: `${ trasfondo.id === eleccion.trasfondo ? '[x]' : '[ ]' } ${ mayuscula(trasfondo.nombre) }`,
		detalle: [trasfondo.descripcion, ...describirTrasfondo(trasfondo)],
	}));
}

/** `costs 2` o, un defecto, `gives 2`. */
function textoDelCosto(costo: number): string {
	return costo > 0 ? `costs ${ costo }` : `gives ${ -costo }`;
}

/**
 * Los traits (TRI-1 de `specs/archivo/27-traits.md`, sin `Start the game`): uno por trait en el orden de los datos, agrupados, con una
 * letra, si está elegido (`[x]`), su costo y, al lado, la descripción, lo que cambia y sus restricciones. Los que no se pueden
 * agregar o quitar ahora (los atributos cuentan en los puntos), con el motivo.
 */
export function opcionesDeTraits(eleccion: EleccionDePersonaje): Opcion[] {
	const innatos = traitsInnatos(eleccion.raza);
	const elegidos = eleccion.traits ?? [];
	const datos = { raza: eleccion.raza, traits: elegidos, atributos: eleccion.atributos };
	return RegistroDeTraits.todos().map((trait, i) => {
		const innato = innatos.includes(trait.id);
		const elegido = elegidos.includes(trait.id);
		return {
			id: trait.id,
			letra: letra(i),
			grupo: trait.costo > 0 ? 'Advantages' : 'Drawbacks',
			texto: `${ innato || elegido ? '[x]' : '[ ]' } ${ mayuscula(trait.nombre) } (${ innato ? 'innate' : textoDelCosto(trait.costo) })`,
			motivo: elegido ? motivoParaQuitar(datos, trait.id) : motivoParaElegir(datos, trait.id),
			detalle: [trait.descripcion, ...describirTrait(trait), ...restriccionesDelTrait(trait)],
		};
	});
}

/** La elección con el trait agregado o, si ya estaba, quitado. */
export function alternarTrait(eleccion: EleccionDePersonaje, id: string): EleccionDePersonaje {
	const traits = eleccion.traits ?? [];
	return { ...eleccion, traits: traits.includes(id) ? traits.filter((otro) => otro !== id) : [...traits, id] };
}

/** Una fila de la pestaña de los atributos (CRI-2). */
export type FilaDeAtributo = {
	stat: Atributo,
	nombre: string,
	/** Con lo elegido, sin la raza. */
	valor: number,
	/** `+2`, `−1` o nada. */
	diferencia: string,
	/** `costs 2`, `gives 1` o nada. */
	costo: string,
	descripcion: string,
	motivoParaSubir?: string,
	motivoParaBajar?: string,
};

export function filasDeAtributos(eleccion: EleccionDePersonaje): FilaDeAtributo[] {
	return ATRIBUTOS.map((stat) => {
		const diferencia = eleccion.atributos?.[stat] ?? 0;
		const costo = costoDeAtributo(diferencia);
		return {
			stat,
			nombre: NOMBRES_DE_ATRIBUTOS[stat],
			valor: valorElegido(eleccion, stat),
			diferencia: diferencia === 0 ? '' : `${ diferencia > 0 ? '+' : '−' }${ Math.abs(diferencia) }`,
			costo: costo === 0 ? '' : textoDelCosto(costo),
			descripcion: DESCRIPCIONES_DE_STATS[stat],
			motivoParaSubir: motivoParaSubir(eleccion, stat),
			motivoParaBajar: motivoParaBajar(eleccion, stat),
		};
	});
}

/** Cómo queda el personaje (CRI-2): líneas, los puntos que quedan, los avisos y por qué no se puede empezar. */
export type ResumenDelPersonaje = {
	lineas: string[],
	puntos: number,
	avisos: string[],
	motivo?: string,
};

/**
 * El resumen del personaje (CRI-2): el nombre, la raza y el trasfondo, los atributos (con la raza y los traits), la vida, la
 * visión, la visión en la oscuridad, la carga, el aprendizaje, los traits, las skills iniciales y con qué empieza; los puntos,
 * los avisos y el motivo contra la elección. Lee los stats de la vista previa, así que nunca se contradice con el juego.
 */
export function resumenDelPersonaje(eleccion: EleccionDePersonaje, { conNombre = true } = {}): ResumenDelPersonaje {
	const motivo = motivoContraLaCreacion(eleccion);
	const actor = vistaPreviaDelPersonaje(eleccion);
	const valor = (stat: Parameters<typeof Stats.valor>[1]): number => Stats.valor(actor, stat);
	const raza = eleccion.raza === undefined ? undefined : RegistroDeRazas.obtener(eleccion.raza).nombre;
	const trasfondo = eleccion.trasfondo === undefined ? undefined : RegistroDeTrasfondos.obtener(eleccion.trasfondo);
	const quien = [raza, trasfondo?.nombre].filter((parte) => parte !== undefined).join(' ');
	const nombre = eleccion.nombre?.trim();
	const lineas = [
		...(conNombre ? [nombre ? `${ nombre }, ${ quien }` : mayuscula(quien)] : []),
		ATRIBUTOS.map((stat) => `${ stat } ${ valor(stat) }`).join('  '),
		`Health ${ valor('saludMaxima') } · Vision ${ valor('rangoVision') } · Dark vision ${ valor('visionEnLaOscuridad') }`,
		`Carry ${ valor('pesoMaximo') } kg · Learning ${ valor('aprendizaje') } %`,
	];
	const traits = traitsDe(actor).map((trait) => trait.nombre);
	if (traits.length) lineas.push(`Traits: ${ traits.join(', ') }.`);
	const skills = RegistroDeSkills.todas().filter((skill) => Skills.nivel(actor, skill.id) > 0);
	if (skills.length) lineas.push(`Skills: ${ skills.map((skill) => `${ skill.nombre } ${ Skills.nivel(actor, skill.id) }`).join(', ') }.`);
	if (trasfondo) lineas.push(...describirTrasfondo(trasfondo).filter((linea) => linea.startsWith('Starts with')));
	return { lineas, puntos: puntosDeLaEleccion(eleccion), avisos: avisosDeLaCreacion(eleccion), motivo };
}
