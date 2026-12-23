import Acciones from '../../../entidades/acciones/Acciones';
import { motivoParaNoPonerse } from '../../../entidades/cuerpo';
import Entidad from '../../../entidades/Entidad';
import {
	RANURAS, Ranura, itemEn, itemsParaLaRanura, motivoParaNoQuitar, ocupanteDe
} from '../../../entidades/equipo';
import Item from '../../../entidades/Item';
import { CombateMostrado, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import {
	NOMBRES_DE_RANURAS, RANURAS_EN_FRASE, resumenDeCombate, compararConLoEquipado
} from '../utils/describirEquipo';
import { Tecla, comandoDeTecla, teclasDe } from './teclas';

/** Un item que se puede poner en una ranura, con su lugar en el inventario y qué cambiaría (EQI-4). */
export type CandidatoMostrado = {
	indice: number; nombre: string; simbolo: string; color: string; comparacion: string[];
	/** Por qué no se lo puede poner (MOC-2 de `specs/archivo/24-contenedores.md`: quitaría una mochila cargando de más). */
	motivo?: string;
};

/** Una ranura como la muestra la ventana de equipo (EQI-1). */
export type RanuraMostrada = {
	ranura: Ranura;
	letra?: string;
	nombre: string;
	/** El nombre de lo que tiene puesto, si tiene algo. */
	item?: string;
	/** Por qué no se puede elegir: la ocupa un arma a dos manos o, vacía, no hay nada para ponerse. */
	motivo?: string;
	/** Los items del inventario que van en ella. */
	candidatos: CandidatoMostrado[];
	/** Por qué no se puede quitar lo que tiene (MOC-2 de `specs/archivo/24-contenedores.md`: una mochila, cargando de más). */
	motivoParaQuitar?: string;
};

export type VistaEquipo = CombateMostrado & { ranuras: RanuraMostrada[] };

/** Lo que se muestra cuando ponerse un item no cambia ningún stat. */
export const SIN_CAMBIOS = 'It doesn\'t change your attack or your stats.';

/**
 * Las letras de las listas de la ventana de equipo: todas menos la tecla del comando, que la cierra. Se calculan cada
 * vez: salen del mapa de teclas.
 */
export function letrasDelEquipo(): string[] {
	const reservadas = teclasDe('equipo');
	return [...'abcdefghijklmnopqrstuvwxyz'].filter((letra) => !reservadas.includes(letra));
}

/** Comando `equipo`: abre la ventana de equipo. Con la partida terminada, no. */
export function abrirEquipo(): void {
	if (EventManager.partidaTerminada()) return;
	useStore.getState().setVentana({ tipo: 'equipo' });
}

export function cerrarEquipo(): void {
	useStore.getState().setVentana(null);
}

/** Las teclas que no usó ninguna lista de la ventana: la del equipo la cierra. Devuelve si la usó. */
export function resolverTeclaDelEquipo(tecla: Tecla): boolean {
	if (comandoDeTecla(tecla) === 'equipo') {
		cerrarEquipo();
		return true;
	}
	return false;
}

/** La comparación de un item con lo que lleva el actor, o `SIN_CAMBIOS`. */
export function comparacionParaMostrar(actor: Entidad, item: Item): string[] {
	const lineas = compararConLoEquipado(actor, item);
	return lineas.length > 0 ? lineas : [SIN_CAMBIOS];
}

/** Lo que muestra la ventana de equipo del jugador: su ataque, su armadura y las ranuras. */
export function vistaDelEquipo(jugador: Entidad): VistaEquipo {
	const letras = letrasDelEquipo();
	const items = jugador.inventarioComp?.items ?? [];
	const ranuras = RANURAS.map((ranura, i): RanuraMostrada => {
		const puesto = itemEn(jugador, ranura);
		const ocupante = ocupanteDe(jugador, ranura);
		const candidatos = itemsParaLaRanura(jugador, ranura).map((item) => ({
			indice: items.indexOf(item),
			nombre: item.nombreConCantidad(),
			simbolo: item.renderComp.simbolo,
			color: item.renderComp.colorSimbolo,
			comparacion: comparacionParaMostrar(jugador, item),
			...(motivoParaNoPonerse(jugador, item) ? { motivo: motivoParaNoPonerse(jugador, item) } : {}),
		}));
		const mostrada: RanuraMostrada = { ranura, letra: letras[i], nombre: NOMBRES_DE_RANURAS[ranura], candidatos };
		if (puesto) {
			// Gastado o roto, lo dice (DUI-3 de `specs/archivo/54-desgaste-y-reparacion.md`).
			const desgaste = puesto.nombreDelDesgaste;
			mostrada.item = `${ puesto.nombreComp.nombre }${ desgaste ? ` (${ desgaste })` : '' }`;
			const motivoParaQuitar = motivoParaNoQuitar(jugador, ranura);
			if (motivoParaQuitar) mostrada.motivoParaQuitar = motivoParaQuitar;
		} else if (ocupante) {
			mostrada.item = `${ ocupante.nombreComp.nombre } (two-handed)`;
			mostrada.motivo = `It's taken by the ${ ocupante.nombreComp.nombre }, which uses both hands.`;
		} else if (candidatos.length === 0) {
			mostrada.motivo = `You have nothing for ${ RANURAS_EN_FRASE[ranura] }.`;
		}
		return mostrada;
	});
	return { ...resumenDeCombate(jugador), ranuras };
}

/**
 * Le pone al jugador el item en esa posición de su inventario (EQI-2, EQI-3). Si consumió el turno, cierra la ventana
 * abierta (el equipo o el inventario) para que el juego siga.
 */
export function equiparItem(indice: number): void {
	const item = useStore.getState().player?.inventarioComp?.items[indice];
	if (!item) return;
	if (EventManager.accionDelJugador((jugador) => Acciones.equipar(jugador, item))) {
		cerrarEquipo();
	}
}

/** Le quita al jugador lo que tiene en la ranura (EQI-2). Si consumió el turno, cierra la ventana. */
export function quitarDeLaRanura(ranura: Ranura): void {
	if (EventManager.accionDelJugador((jugador) => Acciones.desequipar(jugador, ranura))) {
		cerrarEquipo();
	}
}
