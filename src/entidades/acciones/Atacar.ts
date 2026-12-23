import Tile from '../../mapa/Tile';
import { Dados, ataqueDe, resolverAtaque, tipoDeDañoDe } from '../combate';
import { noPuedeEmpuñar } from '../cuerpo';
import Entidad from '../Entidad';
import { itemEn } from '../equipo';
import { estaDesprevenido } from '../sigilo';
import { skillDelAtaque } from '../skills/Skills';
import { golpear } from './golpear';

/**
 * El actor ataca cuerpo a cuerpo al actor del tile objetivo (ver `combate.ts`): puede fallar, y fallar también consume
 * el turno. Avisa por `Eventos` del ataque y, si lo mata, de la muerte (ver `golpear`): la lógica no sabe quién muestra
 * los mensajes (ver `vistas/gamescreen/utils/mensajesDeCombate.ts`). `dados` reemplaza las tiradas del `RNG` en los
 * tests. El atacante practica la skill de su ataque; el defensor, si sobrevive, la esquiva y la de su escudo. A un
 * desprevenido, es un golpe a traición (SIGT-2 de `specs/archivo/39-sigilo.md`): no esquiva y es crítico. El jugador con un arma a dos manos que no
 * puede empuñar por un brazo inutilizado no ataca (devuelve `false`: PCC-2 de `specs/archivo/50-partes-del-cuerpo.md`); un NPC, con el ataque natural.
 */
export default (actor: Entidad, tileObjetivo: Tile, dados?: Dados): boolean => {
	if (actor.flags.has('JUGADOR') && noPuedeEmpuñar(actor, itemEn(actor, 'manoPrincipal'))) return false;
	const aTraicion = estaDesprevenido(tileObjetivo.actor, actor);
	const ataque = ataqueDe(actor);
	const resultado = resolverAtaque(actor, tileObjetivo.actor, dados, { ataque, desprevenido: aTraicion });
	golpear(actor, tileObjetivo, resultado, { tipo: 'cuerpoACuerpo', skill: skillDelAtaque(actor), aTraicion, tipoDeDaño: tipoDeDañoDe(ataque), arma: ataque.arma });
	return true;
};
