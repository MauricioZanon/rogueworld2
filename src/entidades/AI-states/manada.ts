import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import { puedeVer } from '../../utils/FOV/FOV';
import { EnManada } from '../componentes/AIComp';
import type Entidad from '../Entidad';
import { Facciones } from '../Facciones';
import { Stats } from '../stats/stats';
import { esPeligroso } from '../transitabilidad';

/**
 * Las manadas (spec `specs/archivo/51-ia-tactica.md`, punto 2): un actor con `aiComp.manada` espera a los suyos antes de atacar, ataca con
 * ellos y se retira con ellos. Cada uno lo deduce de lo que ve (`aiComp.enManada`): no hay un jefe ni se guarda. Sin azar ni dependencias
 * de `Acciones`: las acciones las hace `perseguir` (`MeleeCombatAI`).
 */

/** Hasta cuántos tiles llega la manada de un actor. */
export const RADIO_DE_MANADA = 8;
/** A cuántos tiles del actor, o menos, está cerca uno de los suyos: con la mitad, atacan. */
export const DISTANCIA_DE_LA_MANADA_JUNTA = 4;
/** A cuántos tiles del enemigo acecha el que espera a los suyos. */
export const DISTANCIA_DE_ACECHO = 4;

/** Para los errores de redondeo al comparar ángulos. */
const MARGEN = 1e-9;

/** Los aliados de la misma definición a `RADIO_DE_MANADA` tiles o menos que el actor ve (IAM-1), sin los que huyen. Vacía si no caza en manada. */
export function manadaDe(actor: Entidad): Entidad[] {
	if (!actor.aiComp?.manada) return [];
	return EventManager.obtenerCola().filter((otro) => (
		otro !== actor && otro.id === actor.id && otro.posicion && otro.aiComp?.estadoActual !== 'flee'
		&& distanciaEntre(actor.posicion, otro.posicion) <= RADIO_DE_MANADA
		&& Facciones.entre(actor, otro) === 'aliado' && puedeVer(actor, otro)
	));
}

/** Si el actor acecha: espera a su manada a distancia del enemigo. */
export function acecha(actor: Entidad): boolean {
	return actor.aiComp?.estadoActual === 'combat' && !!actor.aiComp.enManada?.acecha;
}

function enManada(actor: Entidad): EnManada {
	actor.aiComp.enManada ??= { miembros: new Set([actor]), acecha: false, ataca: false };
	return actor.aiComp.enManada;
}

/**
 * Decide si el actor, que ve al enemigo, acecha en este turno (IAM-2): tiene menos de la mitad de su manada cerca. Cuando la mitad o más
 * está a `DISTANCIA_DE_LA_MANADA_JUNTA`, la manada ataca: él y los que ve dejan de acechar hasta que termine el combate, y avisa con
 * `manadaAtaca`. Solo, sin nadie de los suyos a la vista, pelea como siempre.
 */
export function debeAcechar(actor: Entidad, enemigo: Entidad): boolean {
	if (!actor.aiComp?.manada) return false;
	const suya = manadaDe(actor);
	const estado = enManada(actor);
	suya.filter((otro) => otro.aiComp.estadoActual === 'combat').forEach((otro) => estado.miembros.add(otro));
	if (estado.ataca || !suya.length) {
		estado.acecha = false;
		return false;
	}
	const cerca = suya.filter((otro) => distanciaEntre(actor.posicion, otro.posicion) <= DISTANCIA_DE_LA_MANADA_JUNTA);
	estado.acecha = cerca.length * 2 < suya.length;
	if (estado.acecha) return true;
	[actor, ...suya].forEach((otro) => atacarYa(otro));
	Eventos.emitir('manadaAtaca', { actor, enemigo, manada: suya });
	return false;
}

/** Deja de acechar por el resto del combate: la manada se juntó, o lo atacaron a él. */
function atacarYa(actor: Entidad): void {
	const estado = enManada(actor);
	estado.acecha = false;
	estado.ataca = true;
}

/** Atacaron al actor (lo llama `ofenderYProvocar`): si caza en manada, no espera más. */
export function defenderse(actor: Entidad): void {
	if (actor.aiComp?.manada) atacarYa(actor);
}

/** El ángulo entre dos posiciones vistas desde el centro, de 0 (del mismo lado) a π (de lados opuestos). */
function anguloEntre(a: PosicionLocal, b: PosicionLocal, centro: PosicionLocal): number {
	const desde = obtenerGlobal(centro);
	const [direccionA, direccionB] = [a, b].map((posicion) => {
		const { x, y } = obtenerGlobal(posicion);
		return Math.atan2(y - desde.y, x - desde.x);
	});
	const diferencia = Math.abs(direccionA - direccionB);
	return Math.min(diferencia, (2 * Math.PI) - diferencia);
}

/**
 * El paso del que acecha (IAM-2): a un tile libre a `DISTANCIA_DE_ACECHO` del enemigo (o, si no está a esa distancia, que lo acerque a ella) y,
 * entre esos, al que más lo acerca, dando la vuelta, al lado donde está el que le falta de los suyos: así se juntan. `null` si le conviene
 * quedarse donde está.
 */
export function pasoDeAcecho(actor: Entidad, enemigo: Entidad): Tile | null {
	const suya = manadaDe(actor);
	const lejanos = suya.filter((otro) => distanciaEntre(actor.posicion, otro.posicion) > DISTANCIA_DE_LA_MANADA_JUNTA);
	const desvio = (tile: Tile): number => Math.abs(distanciaEntre(tile.posicion, enemigo.posicion) - DISTANCIA_DE_ACECHO);
	const alosSuyos = (tile: Tile): number => Math.min(...lejanos.map((otro) => anguloEntre(tile.posicion, otro.posicion, enemigo.posicion)));
	const aqui = Mapa.obtenerTile(actor.posicion);
	let mejor = aqui;
	for (const direccion of Direcciones.TODAS) {
		const tile = Mapa.obtenerTile(actor.posicion, direccion);
		if (!tile.estaLibre(actor) || esPeligroso(actor, tile)) continue;
		const masAcecho = desvio(tile) - desvio(mejor);
		if (masAcecho < 0 || (masAcecho === 0 && alosSuyos(tile) < alosSuyos(mejor) - MARGEN)) mejor = tile;
	}
	return mejor === aqui ? null : mejor;
}

/** Muerto, o con la vida a la mitad o menos. */
function caido(actor: Entidad): boolean {
	const salud = actor.statsComp?.salud;
	return actor.aiComp?.estaActivo === false || !salud || salud.actual <= Stats.valor(actor, 'saludMaxima') / 2;
}

/**
 * Si cayó la mitad o más de los que pelearon en su manada (IAM-3), todos los demás que quedan pasan a `flee`, y avisa con `aviso`, con el
 * motivo `manada`. Devuelve si se retiran: quien la llama pasa al actor a `flee` (`cambiarEstado`), que actúa en este turno.
 */
export function retirarseConLaManada(actor: Entidad): boolean {
	const miembros = [...actor.aiComp?.enManada?.miembros ?? []];
	if (miembros.length < 2 || miembros.filter(caido).length * 2 < miembros.length) return false;
	actor.aiComp.enManada = undefined;
	const avisados = miembros.filter((otro) => otro !== actor && otro.aiComp?.estaActivo && otro.posicion && otro.aiComp.estadoActual !== 'flee');
	avisados.forEach((otro) => {
		otro.aiComp.estadoActual = 'flee';
		otro.aiComp.enManada = undefined;
		otro.aiComp.busqueda = undefined;
	});
	Eventos.emitir('aviso', { actor, avisados, motivo: 'manada' });
	return true;
}

/** Si el actor, que huye, está malherido y caza en manada: se queda escondido hasta reponerse, sin volver solo a la pelea. */
export function seReponeEscondido(actor: Entidad): boolean {
	return !!actor.aiComp?.manada && caido(actor);
}
