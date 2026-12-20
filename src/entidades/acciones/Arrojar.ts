import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import { Dados, ataqueArrojando, resolverAtaque, tipoDeDañoDe } from '../combate';
import { motivoParaNoArrojar, vistaDelAtaque } from '../distancia';
import Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import type Item from '../Item';
import { estaDesprevenido } from '../sigilo';
import { IDS_SKILLS } from '../skills/RegistroDeSkills';
import { golpear } from './golpear';

/**
 * El actor arroja una unidad del item de su inventario al tile (spec `specs/archivo/13-ataques-a-distancia.md`, DIS-7). Si hay un
 * actor, lo ataca (con la vista del ataque arrojado: la skill de arrojar y la fuerza; ver `golpear`); si no, la unidad
 * cae sin tirar dados. La unidad queda arriba de la pila del tile y se avisa con `arrojar`. Devuelve `false` (no consume
 * el turno ni gasta nada) si no puede (`motivoParaNoArrojar`). Cuesta un turno normal. A un desprevenido, ignora su esquiva
 * (SIGT-2 de `specs/archivo/39-sigilo.md`). `dados` reemplaza las tiradas
 * del `RNG` en los tests.
 */
export default (actor: Entidad, item: Item, tile: Tile, dados?: Dados): boolean => {
	if (motivoParaNoArrojar(actor, item, tile)) return false;
	const unidad = quitarDelInventario(actor, item, 1);
	const objetivo = tile.actor ?? undefined;
	if (objetivo) {
		const aTraicion = estaDesprevenido(objetivo, actor);
		const opciones = { ataque: ataqueArrojando(unidad), distancia: distanciaEntre(actor.posicion, tile.posicion), desprevenido: aTraicion };
		const resultado = resolverAtaque(vistaDelAtaque(actor, 'arrojar'), objetivo, dados, opciones);
		golpear(actor, tile, resultado, { tipo: 'arrojar', skill: IDS_SKILLS.arrojar, proyectil: unidad, aTraicion, tipoDeDaño: tipoDeDañoDe(opciones.ataque) });
	}
	const pila = tile.agregarItem(unidad);
	Eventos.emitir('arrojar', { actor, item: pila, tile, ...(objetivo ? { objetivo } : {}) });
	return true;
};
