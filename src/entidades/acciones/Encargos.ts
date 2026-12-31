import { botin } from '../../mapa/locaciones/botin';
import { locacionDeLaRegion } from '../../mapa/locaciones/locaciones';
import { claveDeRegion } from '../../mapa/locaciones/regiones';
import type { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import RNG from '../../utils/RNG/RNG';
import { MS_POR_DIA_DE_JUEGO } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { ID_MONEDA } from '../comercio';
import { motivoParaNoHablar } from '../conversacion';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import {
	encargosQueOfrece, FACCION_DE_LAS_ALDEAS, monedasDelEncargo, motivoParaAceptar, motivoParaCobrar, plazoDelEncargo
} from '../encargos/encargos';
import { ITEM_DEL_ENCARGO, paquetesDe } from '../encargos/paquete';
import { pilasPara } from '../encargos/progreso';
import { RegistroDeEncargos } from '../encargos/RegistroDeEncargos';
import type { Encargo, EncargoActivo } from '../encargos/tipos';
import { agregarAlInventario, quitarDelInventario } from '../inventario';
import { anotarRumor, fueVisitada } from '../mapaDelMundo/conocimiento';
import { entregar } from '../recoleccion';
import { cambiarReputacion } from '../reputacion';
import { PRACTICA_POR_ENCARGO } from '../seguidores';
import { IDS_SKILLS } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';

/**
 * Tomar y cobrar encargos (spec `specs/archivo/59-encargos.md`, ENR-2 y ENX-2). Los dos consumen el turno; si no se puede
 * (`motivoParaAceptar`, `motivoParaCobrar`), devuelven `false` sin hacer nada.
 */

/**
 * Toma el encargo que le ofrece el aldeano: queda entre los activos, con su plazo, y no se le ofrece de nuevo. Si hay que llevar algo, le da
 * el paquete y anota la aldea de destino en su mapa, como un rumor. Emite `encargoAceptado`.
 */
export function aceptarEncargo(actor: Entidad, aldeano: Entidad, encargo: Encargo): boolean {
	if (motivoParaNoHablar(actor, aldeano) || motivoParaAceptar(actor, encargo)) return false;
	if (!encargosQueOfrece(actor, aldeano).some(({ id }) => id === encargo.id)) return false;
	const aldea = claveDeRegion(encargo.aldea);
	const deLaSemana = actor.encargosTomados?.[aldea]?.semana === encargo.semana ? actor.encargosTomados[aldea].ids : [];
	const activo: EncargoActivo = { ...encargo, vence: Tiempo.obtenerTranscurrido() + (plazoDelEncargo(encargo) * MS_POR_DIA_DE_JUEGO), progreso: 0 };
	actor.encargos = [...(actor.encargos ?? []), activo];
	actor.encargosTomados = { ...actor.encargosTomados, [aldea]: { semana: encargo.semana, ids: [...deLaSemana, encargo.id] } };
	const destino = encargo.tipo === 'llevar' ? locacionDeLaRegion(encargo.objetivo.region) : null;
	let anotada = false;
	if (destino) {
		agregarAlInventario(actor, EntidadFactory.crearItem(ITEM_DEL_ENCARGO));
		anotada = anotarRumor(actor, destino.region) && !fueVisitada(actor, destino);
	}
	Eventos.emitir('encargoAceptado', { actor, aldeano, encargo: activo, ...(anotada ? { destino } : {}) });
	return true;
}

/**
 * Cobra el encargo con el aldeano: entrega lo que pedía (los items o el paquete), recibe las monedas y el item de la recompensa, si tiene
 * (al suelo, si no le entra), y le sube la reputación. Emite `encargoCobrado`. El item sale de una secuencia propia: no consume el `RNG`.
 */
export function cobrarEncargo(actor: Entidad, aldeano: Entidad, encargo: EncargoActivo): boolean {
	if (motivoParaCobrar(actor, aldeano, encargo)) return false;
	entregarLoPedido(actor, encargo);
	actor.encargos = actor.encargos.filter((otro) => otro !== encargo);
	const { recompensa } = RegistroDeEncargos.obtener(encargo.modelo);
	const monedas = monedasDelEncargo(encargo);
	agregarAlInventario(actor, EntidadFactory.crearItem(ID_MONEDA, monedas));
	const items = recompensa.botin === undefined
		? []
		: RNG.conSecuencia(`encargo ${ encargo.id }`, () => botin(recompensa.botin, encargo.nivel, 1))
			.map(({ id, cantidad }) => EntidadFactory.crearItem(id as IdEntidad, cantidad));
	const { enElSuelo } = entregar(actor, items);
	Eventos.emitir('encargoCobrado', { actor, aldeano, encargo, monedas, items, enElSuelo });
	cambiarReputacion(actor, FACCION_DE_LAS_ALDEAS, recompensa.reputacion);
	// Quedar bien con la gente practica el trato (SEG-8 de `specs/archivo/66-seguidores.md`).
	Skills.practicar(actor, IDS_SKILLS.trato, PRACTICA_POR_ENCARGO);
	return true;
}

/** Le saca del inventario lo que pedía el encargo: que lo lleva se vio en `motivoParaCobrar`. */
function entregarLoPedido(actor: Entidad, encargo: EncargoActivo): void {
	if (encargo.tipo === 'llevar') {
		quitarDelInventario(actor, paquetesDe(actor)[0]);
	} else if (encargo.tipo === 'traer') {
		let falta = encargo.objetivo.cantidad;
		pilasPara(actor, encargo.objetivo.item).forEach((pila) => {
			const parte = Math.min(falta, pila.cantidad);
			if (parte > 0) quitarDelInventario(actor, pila, parte);
			falta -= parte;
		});
	}
}
