import Entidad from '../Entidad';
import { Facciones } from '../Facciones';

/**
 * Por qué el actor no puede atacar a otro (él mismo, un aliado o un neutral), en una frase para el jugador, o
 * `undefined` si puede. Sin dependencias de `Acciones`: la usan `accionesPosibles` y los ataques a distancia
 * (`entidades/distancia.ts`), que `Acciones` importa.
 */
export function motivoParaNoAtacar(actor: Entidad, otro: Entidad): string | undefined {
	if (otro === actor) return 'You can\'t attack yourself.';
	const relacion = Facciones.relacion(actor.faccion, otro.faccion);
	if (relacion === 'aliado') return 'It\'s your ally.';
	if (relacion === 'neutral') return 'It\'s not your enemy.';
	return undefined;
}
