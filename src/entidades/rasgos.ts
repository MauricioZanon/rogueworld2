import type { TipoDeDaño } from '../datos/esquemas/componentes';
import { Tiempo } from '../utils/tiempo/Tiempo';
import { RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import type Entidad from './Entidad';

/**
 * Los rasgos de las criaturas (spec `specs/archivo/61-criaturas.md`, punto 1): datos de `combateComp` que son una regla chica cada uno. Acá, lo que
 * resisten, lo que las lastima y cuándo se regeneran; volar está en `transitabilidad.ts`, asustar en `terror.ts` y levantarse de su
 * cadáver en `mapa/caidos.ts`. Sin dependencias de `Acciones`: lo usan las fórmulas del combate.
 */

/** Por cuánto se multiplica un golpe que no tiene nada de lo que lastima a quien tiene `soloLoDaña` (CRR-3). */
export const DAÑO_SIN_LO_QUE_PIDE = 0.2;
/** Cuántos turnos deja de regenerarse quien recibió daño de un tipo de `regenera.salvo` (CRR-4). */
export const TURNOS_SIN_REGENERAR = 10;
/** A los cuántos turnos de morir se levanta quien se regenera. */
export const TURNOS_PARA_LEVANTARSE = 20;
/** Con qué parte de su vida se levanta. */
export const VIDA_AL_LEVANTARSE = 0.5;
/** Un turno, en ms de juego: lo que cuesta, en promedio, una acción a velocidad normal. */
export const MS_POR_TURNO = 1000;

/** Lo que importa de un golpe o de un hechizo para los rasgos de quien lo recibe. */
export type LoQuePega = {
	tipo?: TipoDeDaño,
	/** Es de plata. */
	plata?: boolean,
	/** Es un hechizo (del tipo que sea) o un arma encantada: cuenta como `magia` para `soloLoDaña`. */
	magico?: boolean,
};

/** Lo que hacen los rasgos del defensor con un golpe: por cuánto se multiplica, si lo resistió y si lo atravesó casi sin hacerle nada. */
export type ContraLosRasgos = { factor: number, resistido: boolean, atraviesa: boolean };

/** Por cuánto se multiplica el daño de ese tipo que recibe el actor (CRR-2): 1 si no dice nada. */
export function resistenciaA(actor: Entidad, tipo: TipoDeDaño | undefined): number {
	return (tipo && actor.combateComp?.resistencias?.[tipo]) ?? 1;
}

/** Si el golpe tiene algo de lo que lastima al actor (CRR-3): siempre, si no tiene `soloLoDaña`. */
export function loLastima(actor: Entidad, { tipo, plata, magico }: LoQuePega): boolean {
	const pide = actor.combateComp?.soloLoDaña;
	if (!pide) return true;
	return pide.some((algo) => {
		if (algo === 'PLATA') return !!plata;
		return algo === tipo || (algo === 'magia' && !!magico);
	});
}

/** Los rasgos del actor contra un golpe o un hechizo, antes de la armadura. */
export function contraLosRasgos(actor: Entidad, golpe: LoQuePega): ContraLosRasgos {
	const resistencia = resistenciaA(actor, golpe.tipo);
	const atraviesa = !loLastima(actor, golpe);
	return { factor: resistencia * (atraviesa ? DAÑO_SIN_LO_QUE_PIDE : 1), resistido: resistencia < 1, atraviesa };
}

/** Anota que el actor recibió daño de ese tipo, si es de los que no lo dejan regenerarse. Lo llama todo lo que resta vida. */
export function anotarDaño(actor: Entidad, tipo: TipoDeDaño | undefined): void {
	if (tipo && actor.combateComp?.regenera?.salvo.includes(tipo)) actor.ultimoFuegoEn = Tiempo.obtenerTranscurrido();
}

/** Si tiene un efecto que lo daña con un tipo de `regenera.salvo` (arde). */
function loQuemaUnEfecto(actor: Entidad): boolean {
	const salvo = actor.combateComp?.regenera?.salvo ?? [];
	return (actor.efectos ?? []).some(({ id }) => {
		const tipo = RegistroDeEfectos.obtener(id).periodico?.tipo;
		return !!tipo && salvo.includes(tipo);
	});
}

/** Si el actor se regenera ahora (CRR-4): tiene el rasgo, no arde y hace `TURNOS_SIN_REGENERAR` turnos que nada de `salvo` lo daña. */
export function seRegenera(actor: Entidad, ahora = Tiempo.obtenerTranscurrido()): boolean {
	if (!actor.combateComp?.regenera || loQuemaUnEfecto(actor)) return false;
	return actor.ultimoFuegoEn === undefined || ahora - actor.ultimoFuegoEn >= TURNOS_SIN_REGENERAR * MS_POR_TURNO;
}

/** Si, muerto por un golpe de ese tipo, se va a levantar (CRR-4): no, si el golpe era de `salvo` o si murió ardiendo. */
export function vaALevantarse(actor: Entidad, tipoDelGolpe: TipoDeDaño | undefined): boolean {
	const { regenera } = actor.combateComp ?? {};
	return !!regenera && !loQuemaUnEfecto(actor) && !(tipoDelGolpe && regenera.salvo.includes(tipoDelGolpe));
}
