import Mapa from '../mapa/Mapa';
import { PosicionLocal, distanciaEntre } from '../mapa/Posicion';
import { EventManager } from '../utils/event-manager/eventManager';
import { Eventos } from '../utils/eventos/Eventos';
import { puedeVer } from '../utils/FOV/FOV';
import { estaIluminado } from '../utils/FOV/luz';
import { duermeElNPC } from './AI-states/rutina';
import { cambiarCorrer } from './correr';
import type Entidad from './Entidad';
import { sonEnemigos } from './Facciones';
import { motivoParaNoAndarSigilosoAsi } from './monturas';
import { jefeDe } from './registroDeSeguidores';
import { IDS_SKILLS } from './skills/RegistroDeSkills';
import { Skills } from './skills/Skills';
import { Stats } from './stats/stats';

/**
 * El sigilo (spec `specs/archivo/39-sigilo.md`): el modo sigiloso del jugador y la sospecha de cada NPC hacia él. Solo se esconde el
 * jugador: entre NPC se ven y se descubren en el acto. Nada usa el `RNG`. Sin dependencias de `Acciones`: lo usan la IA, las
 * acciones y el `EventManager`.
 */

/** Cuánto más cuesta moverse andando sigiloso (SIGA-2). */
export const COSTO_SIGILOSO = 1.5;
/** Con esta sospecha, el NPC descubrió al jugador. */
export const SOSPECHA_MAXIMA = 100;
/** Con esta sospecha o más, el NPC sospecha: va a investigar la pista (SIGR-3). */
export const UMBRAL_DE_SOSPECHA = 50;
/** Lo que se llena por turno, antes de la percepción, el sigilo, la distancia y los factores (SIGN-2). */
export const NOTAR_BASE = 30;
/** Lo que resta cada tile de distancia después del primero. */
export const NOTAR_POR_TILE = 2;
/** Sin andar sigiloso, se nota tanto más. */
export const FACTOR_AL_ANDAR = 3;
/** Con el tile del jugador sin iluminar, se nota tanto (el NPC lo ve con su visión en la oscuridad). */
export const FACTOR_EN_LA_SOMBRA = 0.5;
/** Un NPC que busca (`searching`) nota tanto más. */
export const FACTOR_ALERTA = 2;
/** Sin andar sigiloso, iluminado y a esta distancia o menos, lo descubre en el acto. */
export const DISTANCIA_DE_DESCUBRIR = 2;
/** Lo que baja la sospecha en cada turno de un NPC tranquilo que no ve al jugador. */
export const OLVIDO_POR_TURNO = 5;
/** Lo que suma un ruido leve a quien lo oye sin ver al jugador (SIGR-1). */
export const SOSPECHA_POR_RUIDO = 30;
/** Un ruido leve nunca descubre al jugador: la sospecha no pasa de esto por un ruido. */
export const SOSPECHA_MAXIMA_POR_RUIDO = SOSPECHA_MAXIMA - 1;
/** A cuántos tiles se oyen los pasos del jugador que no anda sigiloso (SIGR-2). */
export const RUIDO_DE_PASOS = 2;
/** A cuántos tiles se oye cada ataque del jugador. */
export const RUIDO_DE_PELEA = 5;
/** Lo que practica `stealth` un golpe a traición (SIGT-4). */
export const PRACTICA_POR_TRAICION = 5;

function esJugador(entidad: Entidad): boolean {
	return entidad.flags.has('JUGADOR');
}

/** Si el actor anda sigiloso. */
export function andaSigiloso(actor: Entidad): boolean {
	return !!actor.sigiloso;
}

/**
 * Por qué el actor no puede andar sigiloso, en una frase para el jugador, o `undefined` si puede (SIGA-3): montado o con un carro
 * (MONM-6, CAR-4 de `specs/archivo/43-monturas-y-carros.md`), no.
 */
export function motivoParaNoAndarSigiloso(actor: Entidad): string | undefined {
	return motivoParaNoAndarSigilosoAsi(actor);
}

/**
 * Cambia el modo sigiloso del actor y avisa con `sigilo` (SIGA-1). Prenderlo apaga correr (CORR-3 de
 * `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). No es una acción: no consume el turno.
 */
export function cambiarSigilo(actor: Entidad, sigiloso: boolean): void {
	if (andaSigiloso(actor) === sigiloso) return;
	if (sigiloso) {
		cambiarCorrer(actor, false);
		actor.sigiloso = true;
	} else {
		delete actor.sigiloso;
	}
	Eventos.emitir('sigilo', { actor, sigiloso });
}

/** La sospecha del NPC hacia el jugador, de 0 a `SOSPECHA_MAXIMA`. */
export function sospechaDe(npc: Entidad): number {
	return npc.aiComp?.sospecha ?? 0;
}

/**
 * Si el NPC vigila al jugador (SIGN-1): tiene IA, está tranquilo (`idle` o `searching`), no duerme y el jugador es su
 * enemigo o el NPC es una presa asustadiza (`distanciaDeHuida`). Solo a estos se les llena la sospecha.
 */
export function vigilaAlJugador(npc: Entidad, jugador: Entidad): boolean {
	const ia = npc.aiComp;
	if (!ia || npc === jugador || esJugador(npc)) return false;
	// Un emboscador oculto espera: no sospecha ni investiga (IAE-3 de `specs/archivo/51-ia-tactica.md`).
	if (ia.oculto) return false;
	if (ia.estadoActual !== 'idle' && ia.estadoActual !== 'searching') return false;
	if (duermeElNPC(npc)) return false;
	return sonEnemigos(npc, jugador) || !!ia.distanciaDeHuida;
}

/** Si el NPC es una presa: huye en lugar de investigar (SIGR-1). */
export function esPresa(npc: Entidad): boolean {
	return !!npc.aiComp?.distanciaDeHuida;
}

/**
 * Si el NPC descubrió al jugador (SIGN-4): no lo vigila (está en combate, huye, no es su enemigo) o su sospecha llegó al
 * máximo. Con otro actor que no es el jugador, siempre: entre NPC se descubren en el acto.
 */
export function loDescubrio(npc: Entidad, jugador: Entidad): boolean {
	if (!esJugador(jugador)) {
		const jefe = aQuienSeLeEsconde(npc, jugador);
		return !jefe || loDescubrio(npc, jefe);
	}
	return !vigilaAlJugador(npc, jugador) || sospechaDe(npc) >= SOSPECHA_MAXIMA;
}

/** A cuántos tiles o menos de un jefe sigiloso no se descubre a un seguidor antes que a él (SEO-7 de `specs/archivo/66-seguidores.md`). */
export const DISTANCIA_PARA_ESCONDERSE = 3;

/** El jefe sigiloso con el que se esconde el actor, si lo sigue tranquilo y a su lado; si no, `undefined`: se lo ve como a cualquiera. */
function aQuienSeLeEsconde(npc: Entidad, actor: Entidad): Entidad | undefined {
	const jefe = jefeDe(actor);
	if (!jefe?.posicion || !actor.posicion || !andaSigiloso(jefe) || jefe === npc || jefeDe(npc) === jefe) return undefined;
	const { orden } = actor.seguidor ?? {};
	if ((orden !== 'seguir' && orden !== 'proteger') || actor.aiComp?.estadoActual !== 'idle') return undefined;
	return distanciaEntre(actor.posicion, jefe.posicion) <= DISTANCIA_PARA_ESCONDERSE ? jefe : undefined;
}

/** Lo que el jugador nota de un NPC que lo vigila y todavía no lo descubrió (SIGI-3 y SIGI-4). */
export type NivelDeSospecha = 'desprevenido' | 'notando' | 'sospecha';

/**
 * El nivel de sospecha del NPC, para la interfaz (la marca del mapa y el modo mirar): `sospecha` con `UMBRAL_DE_SOSPECHA` o más, o
 * si ya busca (`searching`); `notando` con algo de sospecha; `desprevenido` sin nada. `null` si no vigila al jugador o ya lo descubrió.
 */
export function nivelDeSospecha(npc: Entidad, jugador: Entidad): NivelDeSospecha | null {
	if (!esJugador(jugador) || loDescubrio(npc, jugador)) return null;
	if (sospechaDe(npc) >= UMBRAL_DE_SOSPECHA || npc.aiComp.estadoActual === 'searching') return 'sospecha';
	return sospechaDe(npc) > 0 ? 'notando' : 'desprevenido';
}

/**
 * Cuánto se le llena la sospecha al NPC en un turno en que ve al jugador (SIGN-2): `NOTAR_BASE` + `percepcion` − `sigilo` −
 * `NOTAR_POR_TILE` por cada tile después del primero (como mínimo 0), por los factores de andar sin cuidado, la sombra y la
 * alerta, hacia abajo. Sin andar sigiloso, iluminado y a `DISTANCIA_DE_DESCUBRIR` o menos, `SOSPECHA_MAXIMA`. Pura: no
 * cambia nada (la usa la interfaz).
 */
export function cuantoNota(npc: Entidad, jugador: Entidad): number {
	const distancia = distanciaEntre(npc.posicion, jugador.posicion);
	const iluminado = estaIluminado(Mapa.obtenerTile(jugador.posicion));
	const sigiloso = andaSigiloso(jugador);
	if (!sigiloso && iluminado && distancia <= DISTANCIA_DE_DESCUBRIR) return SOSPECHA_MAXIMA;
	let nota = Math.max(0, NOTAR_BASE + Stats.valor(npc, 'percepcion') - Stats.valor(jugador, 'sigilo') - (NOTAR_POR_TILE * Math.max(0, distancia - 1)));
	if (!sigiloso) nota *= FACTOR_AL_ANDAR;
	if (!iluminado) nota *= FACTOR_EN_LA_SOMBRA;
	if (npc.aiComp?.estadoActual === 'searching') nota *= FACTOR_ALERTA;
	return Math.floor(nota);
}

/**
 * Cambia la sospecha del NPC (recortada entre 0 y `SOSPECHA_MAXIMA`) y avisa: al llegar al máximo, `descubierto`; al pasar
 * `UMBRAL_DE_SOSPECHA` hacia arriba sin llegar, `sospecha`, con la pista.
 */
function cambiarSospecha(npc: Entidad, jugador: Entidad, nueva: number): void {
	const ia = npc.aiComp;
	const antes = ia.sospecha;
	ia.sospecha = Math.max(0, Math.min(SOSPECHA_MAXIMA, nueva));
	if (ia.sospecha >= SOSPECHA_MAXIMA && antes < SOSPECHA_MAXIMA) {
		Eventos.emitir('descubierto', { npc, jugador });
	} else if (ia.sospecha >= UMBRAL_DE_SOSPECHA && antes < UMBRAL_DE_SOSPECHA && ia.pista) {
		Eventos.emitir('sospecha', { npc, pista: { ...ia.pista } });
	}
}

/**
 * Al empezar el turno de un NPC (SIGN-3; lo llama el `EventManager` antes de `actuar`): si vigila al jugador y lo ve, se le
 * llena la sospecha (`cuantoNota`) y anota la pista donde está el jugador; si no lo ve, la olvida de a poco
 * (`OLVIDO_POR_TURNO`), aunque mientras va a investigar una pista (sospecha y no es una presa) no baja de
 * `UMBRAL_DE_SOSPECHA`: llega hasta ella. Si no lo vigila, nada.
 */
export function actualizarSospecha(npc: Entidad): void {
	const jugador = EventManager.obtenerJugador();
	if (!jugador?.posicion || !npc.posicion || !vigilaAlJugador(npc, jugador)) return;
	const ia = npc.aiComp;
	if (puedeVer(npc, jugador)) {
		ia.pista = { ...jugador.posicion };
		cambiarSospecha(npc, jugador, ia.sospecha + cuantoNota(npc, jugador));
	} else {
		const investiga = !!ia.pista && ia.sospecha >= UMBRAL_DE_SOSPECHA && !esPresa(npc);
		cambiarSospecha(npc, jugador, Math.max(investiga ? UMBRAL_DE_SOSPECHA : 0, ia.sospecha - OLVIDO_POR_TURNO));
	}
}

/**
 * El NPC oyó un ruido leve del jugador en esa posición sin verlo (SIGR-1): suma `SOSPECHA_POR_RUIDO`, sin pasar de
 * `SOSPECHA_MAXIMA_POR_RUIDO`, y si llega a `UMBRAL_DE_SOSPECHA`, anota la pista ahí.
 */
export function oirAlJugador(npc: Entidad, jugador: Entidad, donde: PosicionLocal): void {
	const ia = npc.aiComp;
	const nueva = Math.min(SOSPECHA_MAXIMA_POR_RUIDO, ia.sospecha + SOSPECHA_POR_RUIDO);
	if (nueva >= UMBRAL_DE_SOSPECHA) ia.pista = { ...donde };
	cambiarSospecha(npc, jugador, Math.max(ia.sospecha, nueva));
}

/** El NPC descubrió al jugador de golpe (un golpe a traición, SIGT-3): la sospecha al máximo. */
export function descubrir(npc: Entidad, jugador: Entidad): void {
	if (!npc.aiComp || !esJugador(jugador)) return;
	cambiarSospecha(npc, jugador, SOSPECHA_MAXIMA);
}

/** El NPC olvida al jugador (vuelve a `idle`, SIGN-5, o despierta de la simulación por cercanía, SIGN-7): sin sospecha ni pista. */
export function olvidarAlJugador(npc: Entidad): void {
	const ia = npc.aiComp;
	if (!ia) return;
	ia.sospecha = 0;
	ia.pista = undefined;
}

/**
 * Si el defensor está desprevenido ante el ataque (SIGT-1): el atacante es el jugador y el defensor lo vigila sin haberlo
 * descubierto, o duerme. También, si el atacante es un emboscador oculto (IAE-3 de `specs/archivo/51-ia-tactica.md`). Un golpe a un
 * desprevenido es un golpe a traición.
 */
export function estaDesprevenido(defensor: Entidad, atacante: Entidad): boolean {
	if (!defensor?.aiComp) return false;
	if (atacante.aiComp?.oculto) return true;
	if (!esJugador(atacante)) return false;
	if (duermeElNPC(defensor)) return true;
	return vigilaAlJugador(defensor, atacante) && sospechaDe(defensor) < SOSPECHA_MAXIMA;
}

/**
 * Los NPC que ven al jugador, lo vigilan y todavía no lo descubrieron: lo están notando.
 */
export function quienesLoEstanNotando(jugador: Entidad): Entidad[] {
	return EventManager.obtenerCola().filter((npc) => (
		npc !== jugador && vigilaAlJugador(npc, jugador) && sospechaDe(npc) < SOSPECHA_MAXIMA && puedeVer(npc, jugador)
	));
}

/**
 * Al terminar un turno del jugador (SIGN-6; lo llama el `EventManager`): si anda sigiloso y algún NPC que lo vigila lo ve
 * sin haberlo descubierto, practica `stealth` un punto (una vez, aunque sean varios).
 */
export function practicarSigilo(jugador: Entidad): void {
	if (!andaSigiloso(jugador) || !jugador.posicion) return;
	if (quienesLoEstanNotando(jugador).length === 0) return;
	Skills.practicar(jugador, IDS_SKILLS.sigilo);
}
