import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import { Dados, resolverAtaque } from '../combate';
import Entidad from '../Entidad';
import { itemsEquipados } from '../equipo';
import { IDS_SKILLS } from '../skills/RegistroDeSkills';
import { Skills, skillDelAtaque } from '../skills/Skills';
import Acciones from './Acciones';

/**
 * El actor ataca al actor del tile objetivo (ver `combate.ts`): puede fallar, y fallar también consume el turno. Avisa
 * por `Eventos` del ataque y, si lo mata, de la muerte: la lógica no sabe quién muestra los mensajes (ver
 * `vistas/gamescreen/utils/mensajesDeCombate.ts`). `dados` reemplaza las tiradas del `RNG` en los tests.
 *
 * Los dos practican (SKC-1): el atacante, la skill de su ataque (acierte o no); el defensor, si sobrevive, la esquiva y
 * la skill de cada armadura puesta que tenga una (el escudo). Practicar no tira dados.
 */
export default (actor: Entidad, tileObjetivo: Tile, dados?: Dados): boolean => {
	const objetivo: Entidad = tileObjetivo.actor;
	const { acerto, critico, daño, absorbido } = resolverAtaque(actor, objetivo, dados);
	objetivo.statsComp.salud.actual -= daño;
	const mata = objetivo.statsComp.salud.actual <= 0;
	Eventos.emitir('ataque', { atacante: actor, objetivo, tile: tileObjetivo, acerto, critico, daño, absorbido, mata });
	Skills.practicar(actor, skillDelAtaque(actor));
	if (!mata) {
		practicarDefensa(objetivo);
	}
	if (mata) {
		Acciones.morir(objetivo);
		Eventos.emitir('muerte', { atacante: actor, objetivo, tile: tileObjetivo });
	}
	return true;
};

/** Lo que practica quien recibe un ataque: la esquiva y la skill de cada armadura puesta que tenga una. */
function practicarDefensa(defensor: Entidad): void {
	Skills.practicar(defensor, IDS_SKILLS.esquiva);
	itemsEquipados(defensor)
		.map((item) => item.armaduraComp?.skill)
		.filter((skill) => skill)
		.forEach((skill) => Skills.practicar(defensor, skill));
}
