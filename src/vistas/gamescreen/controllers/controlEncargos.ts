import Acciones from '../../../entidades/acciones/Acciones';
import { motivoParaNoHablar } from '../../../entidades/conversacion';
import type Entidad from '../../../entidades/Entidad';
import {
	abandonarEncargo, aldeaDe, diasQueQuedan, dondeSeCobra, encargosQueOfrece, encargosQuePaga, monedasDelEncargo, motivoParaAceptar, motivoParaCobrar,
	plazoDelEncargo, progresoDe
} from '../../../entidades/encargos/encargos';
import { chunkDelObjetivo, chunkDeLaRegion } from '../../../entidades/encargos/lugares';
import { RegistroDeEncargos } from '../../../entidades/encargos/RegistroDeEncargos';
import { enFrase, loQueSeCuenta, nombreDelEncargo, nombreSegunCuantos } from '../../../entidades/encargos/textos';
import type { Encargo, EncargoActivo } from '../../../entidades/encargos/tipos';
import { PosicionLocal } from '../../../mapa/Posicion';
import { useStore, type VentanaAbierta } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Opcion } from '../../componentes/ListaDeOpciones';
import { textoDelPeligro } from '../utils/describirZona';
import { MensajeConsola } from '../utils/MensajeConsola';
import { PARTIDA_TERMINADA } from './accionesDelJugador';
import { textoDeDondeQueda } from './controlMapa';
import { npcEn } from './conversacion';
import { teclasDe } from './teclas';
import { turnoEnVentana } from './turnoEnVentana';

/**
 * Los encargos en la interfaz (spec `specs/archivo/59-encargos.md`, ENI-1 y ENI-2): los que ofrece un aldeano, los que se cobran con él y la
 * ventana `Jobs`. Las ventanas leen al jugador y al aldeano al dibujarse: el juego está en pausa mientras están abiertas.
 */

/** Las letras de las opciones para cobrar en la conversación, en orden: no repiten las de las demás opciones. */
const LETRAS_PARA_COBRAR = 'opq';
const LETRAS = 'abc';

/** Lo que contesta el aldeano al cobrarle un encargo. */
const GRACIAS = 'Well done. Here is your pay.';

function jugadorActual(): Entidad {
	return useStore.getState().player;
}

function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

function enDias(dias: number): string {
	return `${ dias } ${ dias === 1 ? 'day' : 'days' }`;
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** `Reward: 40 coins, +25 reputation and something useful.` */
function textoDeLaRecompensa(encargo: Encargo): string {
	const { reputacion, botin } = RegistroDeEncargos.obtener(encargo.modelo).recompensa;
	const partes = [`${ monedasDelEncargo(encargo) } coins`, `+${ reputacion } reputation`];
	return `Reward: ${ partes.join(botin ? ', ' : ' and ') }${ botin ? ' and something useful' : '' }.`;
}

/** Qué se pide, qué da y, si hay que ir a algún lado, a dónde y qué tan peligroso es. */
function detalleDelEncargo(actor: Entidad, encargo: Encargo): string[] {
	const objetivo = chunkDelObjetivo(encargo);
	return [
		RegistroDeEncargos.obtener(encargo.modelo).descripcion,
		textoDeLaRecompensa(encargo),
		...(objetivo ? [textoDeDondeQueda(actor, objetivo), textoDelPeligro(objetivo)] : []),
	];
}

/** Si el NPC en esa posición puede tener trabajo: es de una aldea. */
export function daTrabajo(npc: Entidad | null): boolean {
	return !!npc && aldeaDe(npc) !== null;
}

/** Los encargos que ofrece el aldeano en esa posición (ENI-1): `Bring 10 hides — 40 c, 7 days`, con su descripción al resaltarlos. */
export function opcionesDeTrabajo(posicion: PosicionLocal): Opcion[] {
	const npc = npcEn(posicion);
	const jugador = jugadorActual();
	if (!npc) return [];
	return encargosQueOfrece(jugador, npc).map((encargo, i): Opcion => ({
		id: encargo.id,
		letra: LETRAS[i],
		texto: `${ nombreDelEncargo(jugador, encargo) } — ${ monedasDelEncargo(encargo) } c, ${ enDias(plazoDelEncargo(encargo)) }`,
		detalle: detalleDelEncargo(jugador, encargo),
	}));
}

function ofrecido(posicion: PosicionLocal, id: string): Encargo | undefined {
	const npc = npcEn(posicion);
	return npc ? encargosQueOfrece(jugadorActual(), npc).find((encargo) => encargo.id === id) : undefined;
}

/** Las acciones sobre uno de los que ofrece: tomarlo, con el motivo si no se puede. */
export function accionesDeTrabajo(posicion: PosicionLocal, id: string): Opcion[] {
	const encargo = ofrecido(posicion, id);
	return encargo ? [{ id: 'aceptar', letra: 'y', texto: 'Accept', motivo: motivoParaAceptar(jugadorActual(), encargo) }] : [];
}

/** Toma el encargo: un turno, con la ventana abierta. Si no se puede, la consola dice por qué. */
export function aceptarTrabajo(posicion: PosicionLocal, id: string): void {
	const npc = npcEn(posicion);
	const encargo = ofrecido(posicion, id);
	if (!npc || !encargo || !EventManager.esTurnoDelJugador()) return;
	const motivo = motivoParaAceptar(jugadorActual(), encargo);
	if (motivo) {
		avisar(motivo);
		return;
	}
	turnoEnVentana((jugador) => Acciones.aceptarEncargo(jugador, npc, encargo), {
		cerrar: cerrarEncargos,
		refrescar: () => seguirCon(npc, () => ({ tipo: 'trabajo', posicion: { ...npc.posicion } })),
	});
}

/** Lo que se dice al cobrar: `Hand over 10 hides`, `Hand over the parcel`, `Report: the wolves are dead`. */
function textoParaCobrar(actor: Entidad, encargo: EncargoActivo): string {
	if (encargo.tipo === 'traer') return `Hand over ${ encargo.objetivo.cantidad } ${ nombreSegunCuantos(encargo.objetivo.item, encargo.objetivo.cantidad) }`;
	return encargo.tipo === 'llevar' ? 'Hand over the parcel' : `Report: ${ loQueSeCuenta(actor, encargo) }`;
}

/** Las opciones de la conversación para cobrar los encargos que paga la aldea del NPC (`cobrar:<id>`), con el motivo si todavía no se puede. */
export function opcionesParaCobrar(npc: Entidad): Opcion[] {
	const jugador = jugadorActual();
	return encargosQuePaga(jugador, npc).map((encargo, i): Opcion => ({
		id: `cobrar:${ encargo.id }`,
		letra: LETRAS_PARA_COBRAR[i],
		texto: textoParaCobrar(jugador, encargo),
		motivo: motivoParaCobrar(jugador, npc, encargo),
	}));
}

/** Cobra el encargo con el NPC en esa posición: un turno, y vuelve a la conversación. Si no se puede, la consola dice por qué. */
export function cobrarEnConversacion(posicion: PosicionLocal, id: string): void {
	const npc = npcEn(posicion);
	const encargo = (jugadorActual().encargos ?? []).find((otro) => otro.id === id);
	if (!npc || !encargo || !EventManager.esTurnoDelJugador()) return;
	const motivo = motivoParaCobrar(jugadorActual(), npc, encargo);
	if (motivo) {
		avisar(motivo);
		return;
	}
	turnoEnVentana((jugador) => Acciones.cobrarEncargo(jugador, npc, encargo), {
		cerrar: cerrarEncargos,
		refrescar: () => seguirCon(npc, () => ({ tipo: 'conversacion', posicion: { ...npc.posicion }, respuesta: GRACIAS })),
	});
}

/** Después del turno, el aldeano pudo dar un paso: si todavía se puede hablar con él, sigue la ventana, donde esté; si se alejó, se cierra. */
function seguirCon(npc: Entidad, ventana: () => VentanaAbierta): void {
	useStore.getState().setVentana(motivoParaNoHablar(jugadorActual(), npc) ? null : ventana());
}

export function cerrarEncargos(): void {
	useStore.getState().setVentana(null);
}

/** Cómo va el encargo: `Hides: 6/10`, `Wolves killed: 1/3`, `You have the parcel`. */
export function textoDelProgreso(actor: Entidad, encargo: EncargoActivo): string {
	const { hechos, total, hecho } = progresoDe(actor, encargo);
	switch (encargo.tipo) {
		case 'traer':
			return `${ mayuscula(nombreSegunCuantos(encargo.objetivo.item, encargo.objetivo.cantidad)) }: ${ hechos }/${ total }`;
		case 'llevar':
			return hecho ? 'You have the parcel' : 'You don\'t have the parcel';
		default: {
			if (hecho) return `Done: ${ loQueSeCuenta(actor, encargo) }`;
			const quienes = encargo.tipo === 'cazar' ? mayuscula(nombreSegunCuantos(encargo.objetivo.especie, encargo.objetivo.cantidad)) : 'Enemies';
			return `${ quienes } killed: ${ hechos }${ total === undefined ? '' : `/${ total }` }`;
		}
	}
}

/** Los encargos activos del jugador (ENI-2): el progreso y el plazo de cada uno y, al resaltarlo, dónde se cobra, qué da y a dónde hay que ir. */
export function opcionesDeEncargos(): Opcion[] {
	const jugador = jugadorActual();
	return (jugador.encargos ?? []).map((encargo, i): Opcion => {
		// El de un `llevar` es la aldea que paga: ya se dice.
		const objetivo = encargo.tipo === 'llevar' || progresoDe(jugador, encargo).hecho ? null : chunkDelObjetivo(encargo);
		const cobro = `${ encargo.tipo === 'llevar' ? 'The village you take it to' : 'The village that gave it to you' } pays you.`;
		return {
			id: encargo.id,
			letra: LETRAS[i],
			texto: `${ nombreDelEncargo(jugador, encargo) } — ${ textoDelProgreso(jugador, encargo) }, ${ enDias(diasQueQuedan(encargo)) } left`,
			detalle: [
				RegistroDeEncargos.obtener(encargo.modelo).descripcion,
				textoDeLaRecompensa(encargo),
				`${ cobro } ${ textoDeDondeQueda(jugador, chunkDeLaRegion(dondeSeCobra(encargo))) }`,
				...(objetivo ? [`The target: ${ enFrase(textoDeDondeQueda(jugador, objetivo)) }`, textoDelPeligro(objetivo)] : []),
			],
		};
	});
}

/** Las acciones sobre un encargo activo: verlo en el mapa y abandonarlo. */
export function accionesDelEncargo(): Opcion[] {
	return [
		{ id: 'mapa', texto: 'Show on map', teclas: teclasDe('mapa') },
		{ id: 'abandonar', letra: 'x', texto: 'Abandon', motivo: EventManager.partidaTerminada() ? PARTIDA_TERMINADA : undefined },
	];
}

/** Abre el mapa del mundo centrado en el objetivo del encargo o, si no hay que ir a ninguno o ya está hecho, en la aldea que lo paga. */
export function verEnElMapa(id: string): void {
	const jugador = jugadorActual();
	const encargo = (jugador.encargos ?? []).find((otro) => otro.id === id);
	if (!encargo) return;
	const objetivo = progresoDe(jugador, encargo).hecho ? null : chunkDelObjetivo(encargo);
	const { cx, cy } = objetivo ?? chunkDeLaRegion(dondeSeCobra(encargo));
	useStore.getState().setVentana({ tipo: 'mapa', centro: { cx, cy } });
}

/** Lo que se pregunta antes de abandonar uno. */
export function preguntaParaAbandonar(id: string): string {
	const jugador = jugadorActual();
	const encargo = (jugador.encargos ?? []).find((otro) => otro.id === id);
	return `Abandon the job (${ encargo ? enFrase(nombreDelEncargo(jugador, encargo)) : '' })? The villagers will think less of you.`;
}

export function abandonar(id: string): void {
	abandonarEncargo(jugadorActual(), id);
	// El jugador es el mismo objeto: volver a poner la ventana la redibuja.
	useStore.getState().setVentana({ tipo: 'encargos' });
}
