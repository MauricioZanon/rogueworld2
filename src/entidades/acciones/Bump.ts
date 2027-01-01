import { Direccion } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { actualizarVision } from '../../utils/FOV/FOV';
import { estaOculto, revelar } from '../AI-states/emboscada';
import Entidad from '../Entidad';
import { motivoParaNoEmbarcar } from '../botes';
import { sonDelMismoGrupo } from '../registroDeSeguidores';
import { admiteBotes, boteDe } from '../transitabilidad';
import CambiarDeLugar from './CambiarDeLugar';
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
	if (estaOculto(tileDestino.actor) && actor.flags.has('JUGADOR')) {
		// Se choca con un emboscador que no veía: pierde el paso, y el otro, la sorpresa (IAE-3 de `specs/archivo/51-ia-tactica.md`).
		revelar(tileDestino.actor, 'pisado');
		return true;
	}
	if (tileDestino.actor && sonDelMismoGrupo(actor, tileDestino.actor)) {
		// Un compañero nunca traba el paso (SEM-1 de `specs/archivo/66-seguidores.md`).
		return CambiarDeLugar(actor, tileDestino);
	}
	if (tileDestino.actor) {
		return atacaAlMoverse(actor, tileDestino.actor) && Acciones.atacar(actor, tileDestino);
	}
	// El jugador sube al bote del agua y baja a la orilla al ir hacia ellos (BOT-2 de `specs/archivo/67-pesca-y-botes.md`).
	if (actor.flags.has('JUGADOR')) {
		if (boteDe(actor)) {
			if (!admiteBotes(tileDestino.terrenoEfectivo)) return Acciones.desembarcar(actor, tileDestino);
		} else if (!motivoParaNoEmbarcar(actor, tileDestino)) {
			return Acciones.embarcar(actor, tileDestino);
		}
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
