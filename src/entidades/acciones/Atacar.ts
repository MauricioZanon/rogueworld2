import Tile from '../../mapa/Tile';
import { Dados, resolverAtaque } from '../combate';
import Entidad from '../Entidad';
import { skillDelAtaque } from '../skills/Skills';
import { golpear } from './golpear';

/**
 * El actor ataca cuerpo a cuerpo al actor del tile objetivo (ver `combate.ts`): puede fallar, y fallar también consume
 * el turno. Avisa por `Eventos` del ataque y, si lo mata, de la muerte (ver `golpear`): la lógica no sabe quién muestra
 * los mensajes (ver `vistas/gamescreen/utils/mensajesDeCombate.ts`). `dados` reemplaza las tiradas del `RNG` en los
 * tests. El atacante practica la skill de su ataque; el defensor, si sobrevive, la esquiva y la de su escudo.
 */
export default (actor: Entidad, tileObjetivo: Tile, dados?: Dados): boolean => {
	const resultado = resolverAtaque(actor, tileObjetivo.actor, dados);
	golpear(actor, tileObjetivo, resultado, { tipo: 'cuerpoACuerpo', skill: skillDelAtaque(actor) });
	return true;
};
