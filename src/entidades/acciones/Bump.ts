import { Direccion } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { actualizarVision } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';
import { atacaAlMoverse } from './motivoParaNoAtacar';
import { comoAtravesar } from './puertas';
import Acciones from './Acciones';

/**
 * La acción de moverse hacia una dirección: ataca si hay un enemigo en el destino (o, si es el jugador, un animal: ver
 * `atacaAlMoverse`; un aliado o un neutral lo bloquea: no consume el turno). Contra una puerta hace lo que dice
 * `comoAtravesar` (spec `specs/archivo/20-cerraduras-y-barreras.md`, IAB-3): la abre, le abre la cerradura con la llave, la destraba o,
 * si no es el jugador y rompe puertas, la golpea. Si no, avanza. Devuelve si consumió el turno.
 */
export default (actor: Entidad, direccion: Direccion): boolean => {
	const tileOrigen: Tile = Mapa.obtenerTile(actor.posicion);
	const tileDestino: Tile = Mapa.obtenerTile(actor.posicion, direccion);
	if (tileDestino.actor) {
		return atacaAlMoverse(actor, tileDestino.actor) && Acciones.atacar(actor, tileDestino);
	}
	switch (comoAtravesar(actor, tileDestino)) {
		case 'abrir': return Acciones.abrir(actor, tileDestino);
		case 'abrirConLlave': return Acciones.abrirConLlave(actor, tileDestino);
		case 'destrabar': return Acciones.destrabar(actor, tileDestino);
		// El jugador rompe con la actividad `romper`: moverse contra una puerta no la golpea.
		case 'romper':
			if (!actor.flags.has('JUGADOR')) return Acciones.golpearPuerta(actor, tileDestino);
			break;
		default: break;
	}
	const avanzo = Acciones.avanzar(actor, tileOrigen, tileDestino);
	if (avanzo) {
		actualizarVision(actor);
	}
	return avanzo;
};
