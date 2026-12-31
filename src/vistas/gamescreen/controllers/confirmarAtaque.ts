import { DatosHechizo } from '../../../datos/esquemas/hechizos';
import { avisoDeAtacar } from '../../../entidades/acciones/accionesPosibles';
import type Entidad from '../../../entidades/Entidad';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';

/**
 * La confirmación de atacar a un neutral (ALDI-5 de `specs/archivo/32-aldeas-npc-y-comercio.md`), sin dependencias de los otros controladores:
 * la piden atacar y disparar (`intentar`), el modo apuntar, arrojar desde el inventario y lanzar un hechizo dañino (HEZI-4 de
 * `specs/archivo/34-mana-y-hechizos.md`). Al aceptar, `atacarConfirmado` (`accionesDelJugador.ts`).
 */

export type AtaqueAConfirmar = 'atacar' | 'disparar' | 'arrojar' | 'lanzar' | 'ordenAtacar';

const VERBOS: Record<Exclude<AtaqueAConfirmar, 'lanzar'>, string> = { atacar: 'Attack', disparar: 'Shoot at', arrojar: 'Throw something at', ordenAtacar: 'Order an attack on' };

/** El aviso de atacar al actor del tile en esa posición (`The villagers will turn hostile.`), si lo hay. */
export function avisoAlAtacarEn(jugador: Entidad, posicion: PosicionLocal): string | undefined {
	const actor = Mapa.obtenerTile(posicion).actor;
	return actor ? avisoDeAtacar(jugador, actor) : undefined;
}

/**
 * Abre la pregunta (`Attack the villager? The villagers will turn hostile.`). Para arrojar, `indice` es el item del
 * inventario; para mandar a un seguidor, su `idInstancia` (sin él, a todos).
 */
export function pedirConfirmacionDeAtaque(accion: Exclude<AtaqueAConfirmar, 'lanzar'>, posicion: PosicionLocal, aviso: string, indice?: number): void {
	const actor = Mapa.obtenerTile(posicion).actor;
	const nombre = actor?.nombreComp?.nombre ?? actor?.id ?? 'them';
	useStore.getState().setVentana({
		tipo: 'atacarNeutral', accion, posicion: { ...posicion }, pregunta: `${ VERBOS[accion] } the ${ nombre }? ${ aviso }`,
		...(indice === undefined ? {} : { indice }),
	});
}

/**
 * Abre la pregunta de lanzar un hechizo dañino que alcanzaría al `neutral` (`Cast fire dart at the villager? The villagers will turn
 * hostile.`). `posicion` es el tile al que se lanza.
 */
export function pedirConfirmacionDeHechizo(hechizo: DatosHechizo, posicion: PosicionLocal, neutral: Entidad, aviso: string): void {
	const nombre = neutral.nombreComp?.nombre ?? neutral.id;
	useStore.getState().setVentana({
		tipo: 'atacarNeutral', accion: 'lanzar', posicion: { ...posicion }, pregunta: `Cast ${ hechizo.nombre } at the ${ nombre }? ${ aviso }`, hechizo: hechizo.id,
	});
}
