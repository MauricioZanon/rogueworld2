import { distanciaEntre } from '../mapa/Posicion';
import { Eventos } from '../utils/eventos/Eventos';
import { MS_POR_DIA_DE_JUEGO } from '../utils/tiempo/calendario';
import { Tiempo } from '../utils/tiempo/Tiempo';
import type Entidad from './Entidad';
import { sonEnemigos } from './Facciones';
import type Item from './Item';
import { nombreDe } from './monturas';
import { esGanado, ganadoDe, jefeDe } from './registroDeSeguidores';
import { desvincular, PRACTICA_POR_GANARSE_UN_ANIMAL, vincular } from './seguidores';
import { IDS_SKILLS } from './skills/RegistroDeSkills';
import { Skills } from './skills/Skills';

/**
 * Amansar un animal con comida (spec `specs/archivo/68-domar-y-criar.md`, punto 1): cuánto confía en el jugador, lo que le gusta y hasta dónde lo deja
 * acercarse. Sin dependencias de `Acciones` ni del `EventManager`: darle de comer y que coma del suelo están en `acciones/Alimentar.ts`.
 */

/** La confianza de un animal (DOM-3). */
export type Confianza = {
	/** El `idInstancia` de en quién confía. */
	de: number,
	/** De 0 a `CONFIANZA_MAXIMA`, la última vez que lo vio (`confianzaDe`). */
	valor: number,
	/** Cuándo comió lo que le dio por última vez, en ms de juego. */
	comioEn?: number,
	/** Cuándo lo vio por última vez. */
	vistoEn: number,
};

/** Con esta confianza es manso (DOM-5). */
export const CONFIANZA_MAXIMA = 100;
/** La que hace falta para que coma de la mano (DOM-3). */
export const CONFIANZA_PARA_LA_MANO = 30;
/** Cada cuánto cuenta una comida (DOM-4). */
export const HORAS_ENTRE_COMIDAS = 8;
/** Lo que pierde por cada día sin ver a quien lo alimenta (DOM-4). */
export const CONFIANZA_POR_DIA_SIN_VERLO = -5;
/** Lo que pierden los mansos que ven que su dueño le pega a otro, y a cuántos tiles (DOM-8). */
export const CONFIANZA_POR_ESPANTO = -30;
export const RADIO_DEL_ESPANTO = 6;
/** Lo que suma la comida del suelo, en partes de la de la mano (DOM-3). */
export const PARTE_DEL_SUELO = 0.5;
/** A cuántos tiles ve la comida que le dejaron (DOM-3). */
export const DISTANCIA_A_LA_COMIDA = 6;
/** Lo que suma cada nivel de `animal_handling` a cada comida. */
export const CONFIANZA_POR_NIVEL = 0.05;
/** Cuántos animales mansos se pueden llevar a la vez (DOM-7). */
export const GANADO_QUE_SIGUE = 3;

function idDe(actor: Entidad): number | undefined {
	return (actor as { idInstancia?: number }).idInstancia;
}

/** Si es un animal manso: de corral y de alguien. */
export function esManso(actor: Entidad): boolean {
	return esGanado(actor) && !!jefeDe(actor);
}

/** Cuánto confía en él ahora (DOM-4): uno que no es manso pierde por cada día entero sin verlo. */
export function confianzaDe(animal: Entidad, jugador: Entidad, ahora = Tiempo.obtenerTranscurrido()): number {
	const { confianza } = animal;
	if (!confianza || confianza.de !== idDe(jugador)) return 0;
	if (jefeDe(animal)) return confianza.valor;
	return Math.max(0, confianza.valor + (Math.floor((ahora - confianza.vistoEn) / MS_POR_DIA_DE_JUEGO) * CONFIANZA_POR_DIA_SIN_VERLO));
}

/** El animal ve a quien lo alimenta: cuenta lo que perdió hasta ahora y deja de perder. */
export function volverAVerlo(animal: Entidad, jugador: Entidad): void {
	if (!animal.confianza || animal.confianza.de !== idDe(jugador)) return;
	animal.confianza.valor = confianzaDe(animal, jugador);
	animal.confianza.vistoEn = Tiempo.obtenerTranscurrido();
}

/** Si una comida más cuenta (DOM-4). */
export function tieneHambre(animal: Entidad, ahora = Tiempo.obtenerTranscurrido()): boolean {
	const comioEn = animal.confianza?.comioEn;
	return comioEn === undefined || ahora - comioEn >= HORAS_ENTRE_COMIDAS * 3_600_000;
}

/** De esos items, el que más le gusta al animal y se puede comer. */
export function loQueLeGusta(animal: Entidad, items: readonly Item[]): Item | undefined {
	const comibles = items.filter((item) => animal.domable?.come.includes(item.id) && !item.podrido && !item.congelado);
	return comibles.sort((a, b) => animal.domable.come.indexOf(a.id) - animal.domable.come.indexOf(b.id))[0];
}

/** Lo que lleva el actor y le gusta al animal. */
export function comidaPara(actor: Entidad, animal: Entidad): Item | undefined {
	return loQueLeGusta(animal, actor.inventarioComp?.items ?? []);
}

/** Si come de la mano de ese actor: confía lo suficiente, tiene hambre y lleva algo que le gusta. */
function comeDeSuMano(animal: Entidad, actor: Entidad): boolean {
	return confianzaDe(animal, actor) >= CONFIANZA_PARA_LA_MANO && tieneHambre(animal) && !!comidaPara(actor, animal);
}

/** Por qué no le puede dar de comer de la mano (DOM-3), o `undefined`. */
export function motivoParaNoDarleDeComer(actor: Entidad, animal: Entidad): string | undefined {
	const nombre = nombreDe(animal);
	if (!animal.domable) return `The ${ nombre } doesn't want anything from you.`;
	const jefe = jefeDe(animal);
	if (jefe && jefe !== actor) return `The ${ nombre } belongs to someone else.`;
	if (!actor.posicion || !animal.posicion || distanciaEntre(actor.posicion, animal.posicion) > 1) return 'It\'s too far away.';
	if (sonEnemigos(actor, animal)) return `The ${ nombre } is terrified of you.`;
	const confianza = confianzaDe(animal, actor);
	if (confianza >= CONFIANZA_MAXIMA) return `The ${ nombre } already trusts you.`;
	if (!jefe && confianza < CONFIANZA_PARA_LA_MANO) return `The ${ nombre } won't eat from your hand yet: leave food on the ground and step back.`;
	if (!tieneHambre(animal)) return `The ${ nombre } isn't hungry: try again in a few hours.`;
	return comidaPara(actor, animal) ? undefined : `You have nothing the ${ nombre } likes.`;
}

/**
 * Comió lo que le dio: suma confianza, `parte` de la que dicen sus datos, más con `animal_handling`. Sin hambre no suma nada. Al llegar a
 * `CONFIANZA_MAXIMA`, es manso (DOM-5). Devuelve si contó.
 */
export function comio(animal: Entidad, actor: Entidad, parte = 1): boolean {
	if (!animal.domable || !tieneHambre(animal)) return false;
	const ahora = Tiempo.obtenerTranscurrido();
	const suma = animal.domable.confianza * parte * (1 + (CONFIANZA_POR_NIVEL * Skills.nivel(actor, IDS_SKILLS.animales)));
	const valor = Math.min(CONFIANZA_MAXIMA, confianzaDe(animal, actor) + suma);
	animal.confianza = { de: idDe(actor), valor, comioEn: ahora, vistoEn: ahora };
	if (valor >= CONFIANZA_MAXIMA && !jefeDe(animal)) amansar(animal, actor);
	return true;
}

/** Desde ahora es suyo (DOM-5): practica `animal_handling` y avisa con `amansado`. */
export function amansar(animal: Entidad, actor: Entidad): void {
	vincular(animal, actor);
	Skills.practicar(actor, IDS_SKILLS.animales, PRACTICA_POR_GANARSE_UN_ANIMAL);
	Eventos.emitir('amansado', { actor: animal, jefe: actor });
}

/**
 * A cuántos tiles huye del otro (DOM-5): de quien lo alimenta, menos cuanto más confía, y nada si se acerca con comida y ya come de su
 * mano. Un manso no le huye a nadie más que a los enemigos de su dueño, a cualquier distancia (DOM-7).
 */
export function distanciaDeHuidaAnte(animal: Entidad, otro: Entidad): number {
	const base = animal.aiComp?.distanciaDeHuida ?? 0;
	if (!animal.domable) return base;
	const jefe = jefeDe(animal);
	if (esGanado(animal) && jefe && jefe !== otro) return sonEnemigos(jefe, otro) ? Infinity : 0;
	if (!animal.confianza || animal.confianza.de !== idDe(otro)) return base;
	if (comeDeSuMano(animal, otro)) return 0;
	return base * (1 - (confianzaDe(animal, otro) / CONFIANZA_MAXIMA));
}

/** Quien confiaba en él lo ataca (DOM-4, DOM-8): pierde toda la confianza y, si era suyo, deja de serlo. Los otros mansos que están cerca se espantan. */
export function traicionar(animal: Entidad, atacante: Entidad): void {
	if (!animal.domable || !animal.confianza || animal.confianza.de !== idDe(atacante)) return;
	const eraSuyo = esManso(animal);
	delete animal.confianza;
	if (!eraSuyo) return;
	desvincular(animal, 'lealtad');
	ganadoDe(atacante)
		.filter(({ posicion }) => !!posicion && !!animal.posicion && distanciaEntre(posicion, animal.posicion) <= RADIO_DEL_ESPANTO)
		.forEach((otro) => espantar(otro));
}

function espantar(animal: Entidad): void {
	animal.confianza.valor = Math.max(0, animal.confianza.valor + CONFIANZA_POR_ESPANTO);
	if (animal.confianza.valor > 0) return;
	delete animal.confianza;
	desvincular(animal, 'lealtad');
}

/** Por qué no puede tratar con un animal suyo (llevarlo, ordeñarlo, faenarlo), o `undefined`: no es suyo, está lejos o le tiene miedo. */
export function motivoParaNoManejarlo(actor: Entidad, animal: Entidad): string | undefined {
	const nombre = nombreDe(animal);
	if (!esManso(animal) || jefeDe(animal) !== actor) return `The ${ nombre } isn't yours.`;
	if (!actor.posicion || !animal.posicion || distanciaEntre(actor.posicion, animal.posicion) > 1) return `You have to be next to the ${ nombre }.`;
	return confianzaDe(animal, actor) < CONFIANZA_MAXIMA ? `The ${ nombre } is scared of you: feed it first.` : undefined;
}

/** Por qué no puede llevarlo (DOM-7), o `undefined`. */
export function motivoParaNoLlevarlo(actor: Entidad, animal: Entidad): string | undefined {
	const motivo = motivoParaNoManejarlo(actor, animal);
	if (motivo) return motivo;
	if (animal.seguidor.orden === 'seguir') return `The ${ nombreDe(animal) } is already following you.`;
	return ganadoDe(actor).filter(({ seguidor }) => seguidor.orden === 'seguir').length >= GANADO_QUE_SIGUE
		? `You can't lead more than ${ GANADO_QUE_SIGUE } animals at once.`
		: undefined;
}

/** Por qué no puede dejarlo donde está (DOM-7), o `undefined`. */
export function motivoParaNoDejarlo(actor: Entidad, animal: Entidad): string | undefined {
	const motivo = motivoParaNoManejarlo(actor, animal);
	if (motivo) return motivo;
	return animal.seguidor.orden === 'seguir' ? undefined : `The ${ nombreDe(animal) } isn't following you.`;
}
