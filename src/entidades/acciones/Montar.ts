import Mapa from '../../mapa/Mapa';
import type Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import { actualizarVision } from '../../utils/FOV/FOV';
import { motivoParaNoComerciar, monedasDe, pagar } from '../comercio';
import type Entidad from '../Entidad';
import Definiciones from '../Definiciones';
import EntidadFactory from '../EntidadFactory';
import {
	FUENTE_MONTURA, carroDe, carroQueArrastra, lugarLibreAlLado, lugarParaDesmontar, motivoParaDesmontar, motivoParaEngancharCarro, motivoParaMontar,
	motivoParaSoltarCarro, nombreDe
} from '../monturas';
import { cambiarCorrer } from '../correr';
import { cambiarSigilo } from '../sigilo';
import { Stats } from '../stats/stats';
import type { IdEntidad } from '../../types/types';

/**
 * Montar, desmontar, comprar una montura y arrastrar un carro (spec `specs/archivo/43-monturas-y-carros.md`). Las consultas (por qué no se
 * puede, adónde no se puede ir) están en `monturas.ts`. Cada acción es un turno; si no se puede, devuelve `false` sin hacer nada.
 */

/**
 * Monta la montura del tile de al lado (MONM-2): la saca del mapa y de la cola de turnos, pasa el actor a su tile, la guarda en
 * `actor.montando`, le suma su `carga` al peso máximo y deja de andar sigiloso y de correr. Emite `montura`.
 */
export function montar(actor: Entidad, tile: Tile): boolean {
	const montura = tile.actor;
	if (!montura || motivoParaMontar(actor, montura)) return false;
	EventManager.quitar(montura);
	tile.actor = null;
	montura.posicion = undefined;
	Mapa.obtenerTile(actor.posicion).actor = null;
	tile.actor = actor;
	actor.montando = montura;
	Stats.agregarModificador(actor, {
		fuente: FUENTE_MONTURA, nombre: nombreDe(montura), stat: 'pesoMaximo', tipo: 'suma', valor: montura.montura.carga,
	});
	cambiarSigilo(actor, false);
	cambiarCorrer(actor, false);
	actualizarVision(actor);
	Eventos.emitir('montura', { actor, montura, monta: true });
	return true;
}

/**
 * Desmonta (MONM-3): la montura queda en el primer tile libre de al lado que pueda pisar (`lugarParaDesmontar`), vuelve a la cola
 * y el peso máximo pierde su carga. Emite `montura`.
 */
export function desmontar(actor: Entidad): boolean {
	if (motivoParaDesmontar(actor)) return false;
	const montura = actor.montando;
	lugarParaDesmontar(actor).actor = montura;
	delete actor.montando;
	Stats.quitarModificadores(actor, FUENTE_MONTURA);
	if (montura.aiComp) EventManager.agregar(montura);
	Eventos.emitir('montura', { actor, montura, monta: false });
	return true;
}

/** Lo que cuesta la montura en las monedas del mercader (MONC-1): su `valor` por la `venta` del mercader, hacia arriba. */
export function precioDeMontura(mercader: Entidad, id: string): number {
	const montura = Definiciones.obtener(id).montura;
	return Math.ceil((montura?.valor ?? 0) * (mercader.comercio?.venta ?? 1));
}

/**
 * Por qué el actor no puede comprarle la montura `id` al mercader (MONC-1), o `undefined`: no comercian, no la vende, no alcanzan
 * las monedas o no hay lugar al lado del actor para ella.
 */
export function motivoParaComprarMontura(actor: Entidad, mercader: Entidad, id: string): string | undefined {
	const motivo = motivoParaNoComerciar(actor, mercader);
	if (motivo) return motivo;
	if (!mercader.comercio?.monturas?.includes(id)) return `The ${ nombreDe(mercader) } doesn't sell that.`;
	const precio = precioDeMontura(mercader, id);
	const monedas = monedasDe(actor);
	if (precio > monedas) return `You need ${ precio } coins; you have ${ monedas }.`;
	if (!lugarLibreAlLado(actor, Definiciones.obtener(id))) return 'There\'s no room for it here.';
	return undefined;
}

/**
 * Le compra la montura `id` al mercader (MONC-2): paga, la crea suya en el primer tile libre de al lado que pueda pisar y emite
 * `monturaComprada`. La montura queda en la cola de turnos.
 */
export function comprarMontura(actor: Entidad, mercader: Entidad, id: string): boolean {
	if (motivoParaComprarMontura(actor, mercader, id)) return false;
	const precio = precioDeMontura(mercader, id);
	const lugar = lugarLibreAlLado(actor, Definiciones.obtener(id));
	pagar(actor, mercader, precio);
	const montura = EntidadFactory.crearEntidad(id as IdEntidad);
	montura.dueño = (actor as { idInstancia?: number }).idInstancia;
	lugar.actor = montura;
	Eventos.emitir('monturaComprada', { actor, mercader, montura, precio });
	return true;
}

/** Engancha el carro del tile de al lado (CAR-2): desde ahora lo sigue. Emite `carro`. */
export function engancharCarro(actor: Entidad, tile: Tile): boolean {
	if (motivoParaEngancharCarro(actor, tile)) return false;
	actor.arrastrando = { ...tile.posicion };
	Eventos.emitir('carro', { actor, carro: carroDe(tile), enganchado: true });
	return true;
}

/** Suelta el carro que arrastra (CAR-2): queda donde está. Emite `carro`. */
export function soltarCarro(actor: Entidad): boolean {
	if (motivoParaSoltarCarro(actor)) return false;
	const carro = carroDe(carroQueArrastra(actor));
	delete actor.arrastrando;
	Eventos.emitir('carro', { actor, carro, enganchado: false });
	return true;
}

/**
 * Pasa el carro del tile `desde` al tile `hasta` (CAR-4; lo llama `Avanzar` después de mover al actor, con `hasta` el tile de donde
 * salió): la feature y los items de su tile (lo de adentro) van a `hasta`, y los que había en el suelo de `hasta` quedan en `desde`
 * (el carro pasa por encima). Si `hasta` tiene otra feature (algo apareció debajo del actor), no lo mueve: lo suelta.
 */
export function arrastrarCarro(actor: Entidad, desde: Tile, hasta: Tile): void {
	const carro = carroDe(desde);
	if (!carro || desde === hasta) return;
	if (hasta.feature) {
		delete actor.arrastrando;
		Eventos.emitir('carro', { actor, carro, enganchado: false });
		return;
	}
	pasarConLoDeEncima(desde, hasta);
	actor.arrastrando = { ...hasta.posicion };
}

/** Pasa la feature de `desde` y los items de su tile a `hasta`; los que había en el suelo de `hasta` quedan en `desde`. */
export function pasarConLoDeEncima(desde: Tile, hasta: Tile): void {
	const { feature } = desde;
	const adentro = [...desde.items];
	const enElSuelo = [...hasta.items];
	adentro.forEach((item) => desde.quitarItem(item));
	enElSuelo.forEach((item) => hasta.quitarItem(item));
	desde.feature = null;
	hasta.feature = feature;
	adentro.forEach((item) => hasta.agregarItem(item));
	enElSuelo.forEach((item) => desde.agregarItem(item));
}
