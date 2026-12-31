import type Entidad from '../../entidades/Entidad';
import { FACCION_DE_LAS_ALDEAS } from '../../entidades/encargos/fallar';
import { cambiarReputacion } from '../../entidades/reputacion';
import { yaLlego } from '../../entidades/volverALaAldea';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import Mapa from '../Mapa';
import { construirRegion } from './locaciones';
import { regionDe } from './regiones';

/** Lo que sube la reputación con las aldeas cuando llega un cautivo que el jugador liberó (SEC-5 de `specs/66-seguidores.md`). */
export const REPUTACION_POR_UN_CAUTIVO = 10;
/** Hasta cuántos tiles del centro se busca lugar para el que llega. */
const RADIO_PARA_LLEGAR = 12;

/**
 * Los que vuelven a una aldea y ya llegaron (SEG-11): los dormidos aparecen ahí, y si era un cautivo, la aldea se lo agradece al jugador. La
 * llama el `EventManager` una vez por hora de juego (`usarAlPasarLaHora`): construye la aldea si hacía falta, por eso está acá.
 */
export function llegarALasAldeas(jugador: Entidad | null): void {
	EventManager.obtenerActores().filter((actor) => yaLlego(actor)).forEach((actor) => {
		const { destino, premio } = actor.vuelve;
		if (EventManager.estaDormido(actor)) mudar(actor);
		delete actor.vuelve;
		Eventos.emitir('llegoALaAldea', { actor, destino, ...(premio ? { premio } : {}) });
		if (premio && jugador) cambiarReputacion(jugador, FACCION_DE_LAS_ALDEAS, REPUTACION_POR_UN_CAUTIVO);
	});
}

/** Lo pasa a su aldea sin que haya caminado. Sin lugar, se queda donde está. */
function mudar(actor: Entidad): void {
	const { destino } = actor.vuelve;
	construirRegion(regionDe(destino));
	const tile = Mapa.buscarTileLibreCercano(destino, RADIO_PARA_LLEGAR, () => true, actor);
	if (!tile) return;
	EventManager.quitar(actor);
	Mapa.sacarSinCargar(actor);
	tile.actor = actor;
	EventManager.agregar(actor);
}
