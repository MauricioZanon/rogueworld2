import Entidad from '../Entidad';
import { Facciones, sonEnemigos } from '../Facciones';

/**
 * Por qué el actor no puede atacar a otro (él mismo, un aliado o un neutral), en una frase para el jugador, o
 * `undefined` si puede. Un neutral con el flag `ANIMAL` se puede atacar (cazar, CAZ-1 de `specs/archivo/fauna-y-caza.md`), y
 * atacarlo lo provoca (ver `golpear`). Sin dependencias de `Acciones`: la usan `accionesPosibles` y los ataques a
 * distancia (`entidades/distancia.ts`), que `Acciones` importa.
 */
export function motivoParaNoAtacar(actor: Entidad, otro: Entidad): string | undefined {
	if (otro === actor) return 'You can\'t attack yourself.';
	if (sonEnemigos(actor, otro)) return undefined;
	const relacion = Facciones.entre(actor, otro);
	if (relacion === 'aliado') return 'It\'s your ally.';
	if (otro.flags.has('ANIMAL')) return undefined;
	return 'It\'s not your enemy.';
}

/**
 * Si el jugador, al moverse contra el otro, lo ataca (CAZ-2): un enemigo o un animal que se puede cazar. Un NPC solo
 * ataca así a sus enemigos: un goblin que deambula no caza.
 */
export function atacaAlMoverse(actor: Entidad, otro: Entidad): boolean {
	if (sonEnemigos(actor, otro)) return true;
	return actor.flags.has('JUGADOR') && otro.flags.has('ANIMAL') && motivoParaNoAtacar(actor, otro) === undefined;
}
