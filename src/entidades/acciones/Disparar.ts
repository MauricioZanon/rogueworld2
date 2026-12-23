import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { Dados, ataqueADistancia, resolverAtaque, tipoDeDañoDe } from '../combate';
import { motivoParaNoDisparar, municionPara } from '../distancia';
import Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import { estaDesprevenido } from '../sigilo';
import { skillDelAtaque } from '../skills/Skills';
import { golpear } from './golpear';

/**
 * El actor le dispara al actor del tile con el arma a distancia que tiene en la mano principal (spec
 * `specs/archivo/13-ataques-a-distancia.md`, DIS-6): gasta una unidad de su munición, tira el ataque con la distancia (el daño del
 * disparo, sin la fuerza), lo aplica (ver `golpear`: practica la skill del arma) y deja la unidad arriba de la pila del
 * tile del objetivo, acierte o no. Devuelve `false` (no consume el turno ni gasta nada) si no puede
 * (`motivoParaNoDisparar`). Cuesta un turno normal, más los de cargar
 * el arma si los pide (`armaComp.recarga`: la ballesta, ARMA-3 de `specs/archivo/60-materiales-y-equipo.md`). A un desprevenido, ignora su esquiva (SIGT-2 de `specs/archivo/39-sigilo.md`). `dados` reemplaza las tiradas del `RNG` en los tests.
 */
export default (actor: Entidad, tile: Tile, dados?: Dados): boolean => {
	if (motivoParaNoDisparar(actor, tile)) return false;
	const proyectil = quitarDelInventario(actor, municionPara(actor, tile.actor), 1);
	const aTraicion = estaDesprevenido(tile.actor, actor);
	const opciones = { ataque: ataqueADistancia(actor, proyectil), distancia: distanciaEntre(actor.posicion, tile.posicion), desprevenido: aTraicion };
	const resultado = resolverAtaque(actor, tile.actor, dados, opciones);
	golpear(actor, tile, resultado, { tipo: 'disparo', skill: skillDelAtaque(actor), proyectil, aTraicion, tipoDeDaño: tipoDeDañoDe(opciones.ataque), arma: opciones.ataque.arma });
	tile.agregarItem(proyectil);
	if (actor.aiComp) actor.aiComp.multiplicadorDeCosto = 1 + (opciones.ataque.arma.armaComp.recarga ?? 0);
	return true;
};
