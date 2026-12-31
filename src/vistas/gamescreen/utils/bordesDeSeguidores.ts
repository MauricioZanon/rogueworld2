import { duerme } from '../../../entidades/actividades/durmiendo';
import type Entidad from '../../../entidades/Entidad';
import { seguidoresDe } from '../../../entidades/seguidores';
import Mapa from '../../../mapa/Mapa';
import type { PosicionLocal } from '../../../mapa/Posicion';
import { queSeVe } from './queSeVe';

/** Dónde dibuja el mapa el borde de los seguidores del jugador (SEI-5 de `specs/archivo/66-seguidores.md`): los que ve. Dormido, ninguno. */
export function bordesDeSeguidores(jugador: Entidad, verTodo = false): PosicionLocal[] {
	if (!jugador?.posicion || !jugador.visionComp || duerme(jugador)) return [];
	return seguidoresDe(jugador)
		.filter(({ posicion }) => posicion && queSeVe(Mapa.obtenerTile(posicion), jugador.visionComp, false, verTodo).tipo === 'visible')
		.map(({ posicion }) => ({ ...posicion }));
}
