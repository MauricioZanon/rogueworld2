import Entidad from '../Entidad';
import { Facciones, sonEnemigos } from '../Facciones';
import { esSuya, nombreDe } from '../monturas';
import { esGanado, sonDelMismoGrupo } from '../registroDeSeguidores';

/**
 * Por qué el actor no puede atacar a otro (él mismo o un aliado), en una frase para el jugador, o `undefined` si puede.
 * Un neutral se puede atacar (REP-3 de `specs/archivo/32-aldeas-npc-y-comercio.md`): un animal se provoca (CAZ-1 de
 * `specs/archivo/18-fauna-y-caza.md`, ver `golpear`) y cualquier otro es una ofensa a su facción (`ofensaDeAtacar`). Sin
 * dependencias de `Acciones`: la usan `accionesPosibles` y los ataques a distancia (`entidades/distancia.ts`), que `Acciones`
 * importa.
 */
export function motivoParaNoAtacar(actor: Entidad, otro: Entidad): string | undefined {
	if (otro === actor) return 'You can\'t attack yourself.';
	// La montura propia (MONM-7 de `specs/archivo/43-monturas-y-carros.md`).
	if (esSuya(otro, actor)) return `That's your ${ nombreDe(otro) }.`;
	// Un compañero (SEG-6 de `specs/archivo/66-seguidores.md`): para separarse, se lo despide.
	// A uno del ganado sí (DOM-8 de `specs/archivo/68-domar-y-criar.md`): se pide confirmar, y espanta a los demás.
	if (sonDelMismoGrupo(actor, otro) && !esGanado(otro)) return 'That\'s your companion.';
	if (sonEnemigos(actor, otro) || esGanado(otro)) return undefined;
	if (Facciones.entre(actor, otro) === 'aliado') return 'It\'s your ally.';
	return undefined;
}

/**
 * La facción que se ofende si el actor ataca al otro (REP-3), o `undefined`: atacar a alguien que no es su enemigo ni su
 * aliado, que tiene facción y no es un animal (a un animal solo se lo provoca). Atacarlo baja la reputación con ella.
 */
export function ofensaDeAtacar(actor: Entidad, otro: Entidad): string | undefined {
	if (otro === actor || otro.faccion === undefined || otro.flags.has('ANIMAL')) return undefined;
	if (sonEnemigos(actor, otro) || Facciones.entre(actor, otro) === 'aliado') return undefined;
	return otro.faccion;
}

/**
 * Si el jugador, al moverse contra el otro, lo ataca (CAZ-2): un enemigo o un animal que se puede cazar. Un NPC solo
 * ataca así a sus enemigos: un goblin que deambula no caza. Moverse contra un neutral no lo ataca (REP-3).
 */
export function atacaAlMoverse(actor: Entidad, otro: Entidad): boolean {
	if (sonEnemigos(actor, otro)) return true;
	if (sonDelMismoGrupo(actor, otro)) return false;
	return actor.flags.has('JUGADOR') && otro.flags.has('ANIMAL') && motivoParaNoAtacar(actor, otro) === undefined;
}
