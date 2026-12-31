import type Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { FACCION_DE_LAS_ALDEAS } from '../../entidades/encargos/fallar';
import { cambiarReputacion } from '../../entidades/reputacion';
import { yaLlego } from '../../entidades/volverALaAldea';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import RNG from '../../utils/RNG/RNG';
import { MS_POR_DIA_DE_JUEGO } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import type { IdEntidad } from '../../types/types';
import Mapa from '../Mapa';
import { obtenerGlobal } from '../Posicion';
import { quienEs } from './compañia';
import { construirRegion, locacionDeLaRegion } from './locaciones';
import { regionDe } from './regiones';

/** Lo que sube la reputación con las aldeas cuando llega un cautivo que el jugador liberó (SEC-5 de `specs/archivo/66-seguidores.md`). */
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

/** A cuántos días de quedar libre su lugar se ofrece el siguiente (SEC-2). */
export const DIAS_PARA_EL_SIGUIENTE = 30;

/**
 * Los lugares de los que se ofrecen en las aldeas (SEC-2): contratado, muerto o ido el que estaba, a los `DIAS_PARA_EL_SIGUIENTE` días aparece
 * otro. Uno despedido que vuelve a su lugar lo ocupa de nuevo.
 */
function reponerReclutas(): void {
	const actores = EventManager.obtenerActores();
	actores.filter(({ recluta }) => recluta).forEach(({ recluta }) => {
		const elDeAhora = actores.find(({ idInstancia }: Entidad & { idInstancia?: number }) => idInstancia !== undefined && idInstancia === recluta.instancia);
		if (elDeAhora && !elDeAhora.seguidor) {
			delete recluta.vacanteDesde;
			return;
		}
		const ahora = Tiempo.obtenerTranscurrido();
		recluta.vacanteDesde ??= ahora;
		if (ahora - recluta.vacanteDesde < DIAS_PARA_EL_SIGUIENTE * MS_POR_DIA_DE_JUEGO) return;
		const tile = Mapa.buscarTileLibreCercano(recluta.lugar, RADIO_PARA_LLEGAR, ({ feature }) => !feature);
		if (!tile) return;
		const centro = locacionDeLaRegion(regionDe(recluta.lugar))?.centro ?? recluta.lugar;
		const { x, y } = obtenerGlobal(centro);
		const cual = recluta.cual + 1;
		const nuevo = RNG.conSecuencia(`seguidor ${ x },${ y } ${ cual }`, () => EntidadFactory.crearEntidad(recluta.quien as IdEntidad, quienEs(centro, cual)));
		tile.actor = nuevo;
		nuevo.aiComp.trabajo = { ...recluta.lugar };
		recluta.cual = cual;
		recluta.instancia = nuevo.idInstancia;
		delete recluta.vacanteDesde;
	});
}

/** Lo que pasa en las aldeas una vez por hora de juego: los que llegan y los que se ofrecen. Lo llama el `EventManager`. */
export function pasarLaHoraEnLasAldeas(jugador: Entidad | null): void {
	llegarALasAldeas(jugador);
	reponerReclutas();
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
