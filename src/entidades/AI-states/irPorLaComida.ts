import { tileCargado } from '../../mapa/chunksCargados';
import { Direcciones } from '../../mapa/Direcciones';
import { distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import type Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { puedeVer, veElTile } from '../../utils/FOV/FOV';
import Acciones from '../acciones/Acciones';
import { DISTANCIA_A_LA_COMIDA, distanciaDeHuidaAnte, loQueLeGusta, tieneHambre, volverAVerlo } from '../domar';
import type Entidad from '../Entidad';
import { andaSigiloso } from '../sigilo';
import { pasoLibreHacia } from './tactica';

/**
 * Un animal tranquilo que se puede amansar va a comer lo que le dejaron en el suelo (DOM-3 de `specs/archivo/68-domar-y-criar.md`), si tiene hambre, lo ve a
 * `DISTANCIA_A_LA_COMIDA` o menos y el jugador no está cerca de la comida. Devuelve si consumió el turno, o `null` si no hay nada.
 */
export function irPorLaComida(entidad: Entidad): boolean | null {
	if (!entidad.domable) return null;
	const jugador = EventManager.obtenerJugador();
	if (!jugador?.posicion) return null;
	if (entidad.confianza && puedeVer(entidad, jugador)) volverAVerlo(entidad, jugador);
	if (!tieneHambre(entidad)) return null;
	const loAsusta = (tile: Tile): boolean => (
		!andaSigiloso(jugador) && distanciaEntre(jugador.posicion, tile.posicion) <= distanciaDeHuidaAnte(entidad, jugador) && puedeVer(entidad, jugador)
	);
	for (const tile of conComida(entidad)) {
		if (loAsusta(tile)) continue;
		if (distanciaEntre(entidad.posicion, tile.posicion) <= 1) return Acciones.comerDelSuelo(entidad, tile, jugador);
		const paso = tile.estaLibre(entidad) ? pasoLibreHacia(entidad, tile) : null;
		if (paso && !loAsusta(paso)) return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion)) || Acciones.esperar(entidad);
	}
	return null;
}

/** Los tiles con algo que le gusta en el suelo, del más cercano al más lejano. No carga chunks. */
function conComida(entidad: Entidad): Tile[] {
	const { x, y, z } = obtenerGlobal(entidad.posicion);
	const tiles: Tile[] = [];
	for (let dx = -DISTANCIA_A_LA_COMIDA; dx <= DISTANCIA_A_LA_COMIDA; dx++) {
		for (let dy = -DISTANCIA_A_LA_COMIDA; dy <= DISTANCIA_A_LA_COMIDA; dy++) {
			const tile = tileCargado(obtenerLocal({ x: x + dx, y: y + dy, z }));
			if (tile?.itemsVisibles.length && loQueLeGusta(entidad, tile.itemsVisibles) && veElTile(entidad, tile)) tiles.push(tile);
		}
	}
	return tiles.sort((a, b) => distanciaEntre(entidad.posicion, a.posicion) - distanciaEntre(entidad.posicion, b.posicion));
}
