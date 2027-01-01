import { IdAccion, IdAccionBase, accionBase, accionesPosibles, buscarAccion } from '../../../entidades/acciones/accionesPosibles';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { DURACIONES_DE_DESCANSO } from '../../../entidades/actividades/descansar';
import { contenedorDe } from '../../../entidades/contenedores';
import { corre, motivoParaNoCorrer } from '../../../entidades/correr';
import type Entidad from '../../../entidades/Entidad';
import { Direcciones } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import { MotivosDelMenuDeAcciones, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { motivoParaNoDisparar } from '../../../entidades/distancia';
import { recursoParaMinar } from '../../../entidades/recoleccion';
import { luzParaAlternar } from '../../../entidades/luces';
import { hechizosDisponibles } from '../../../entidades/magia/pergaminos';
import { andaSigiloso, motivoParaNoAndarSigiloso } from '../../../entidades/sigilo';
import { SIN_HECHIZOS } from './lanzar';
import { NOMBRES_DE_DIRECCIONES } from '../utils/nombresDeDirecciones';
import { PARTIDA_TERMINADA, SIN_AGUA_CERCA, aguaCerca, puertasParaCerrar, tilesParaRecolectar } from './accionesDelJugador';
import { seguidoresDe } from '../../../entidades/seguidores';
import { SIN_SEGUIDORES } from './controlOrdenes';
import { COMANDOS } from './comandos';
import { motivoParaNoAbrir } from './controlInventario';
import { IdComando } from './teclas';

/** Los comandos del menú de acciones (PANT-3): los comunes, que hacen lo mismo que su tecla. */
export const COMANDOS_DEL_MENU: readonly IdComando[] = [
	'esperar', 'esperarUnRato', 'descansar', 'dormir', 'recoger', 'transferir', 'recolectar', 'beber', 'craftear', 'construir', 'disparar', 'arrojar', 'lanzar', 'usar', 'luz', 'inventario', 'equipo', 'personaje', 'mapa', 'encargos', 'enciclopedia', 'mirar', 'ordenes', 'sigilo', 'correr', 'cerrar', 'subir', 'bajar', 'ayuda', 'opciones',
];

/** Los que se pueden usar con la partida terminada (PANT-4): solo muestran. */
const SIEMPRE_DISPONIBLES: readonly IdComando[] = ['personaje', 'mapa', 'encargos', 'enciclopedia', 'ayuda', 'opciones'];

/** Los comandos que son una acción sobre el tile del jugador: su motivo sale de `accionesPosibles`. */
const ACCIONES_AQUI: Partial<Record<IdComando, IdAccion>> = {
	esperar: 'esperar',
	recoger: 'recoger',
	subir: 'subir',
	bajar: 'bajar',
};

/**
 * Cómo se llama el comando en el menú: el suyo, salvo los de los modos mientras están prendidos (el sigilo, SIGI-1 de
 * `specs/archivo/39-sigilo.md`; correr, STMI-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`).
 */
export function nombreEnElMenu(id: IdComando): string {
	const { player } = useStore.getState();
	if (id === 'sigilo' && player && andaSigiloso(player)) return 'Stop sneaking';
	if (id === 'correr' && player && corre(player)) return 'Stop running';
	return COMANDOS[id].nombre;
}

/**
 * Por qué no se puede usar ahora cada comando del menú (PANT-4): los que no están, se pueden. Los motivos son los
 * mismos que da la consola al usar la tecla ("No hay nada para recoger aquí."). Con la partida terminada, todos menos
 * los que solo muestran están deshabilitados.
 */
export function motivosDelMenuDeAcciones(): MotivosDelMenuDeAcciones {
	const motivos: MotivosDelMenuDeAcciones = {};
	if (EventManager.partidaTerminada()) {
		COMANDOS_DEL_MENU
			.filter((id) => !SIEMPRE_DISPONIBLES.includes(id))
			.forEach((id) => motivos[id] = PARTIDA_TERMINADA);
		return motivos;
	}
	const { player } = useStore.getState();
	if (!player?.posicion) return motivos;
	const tile = Mapa.obtenerTile(player.posicion);
	for (const id of COMANDOS_DEL_MENU) {
		// En un cofre, recoger lo abre (CTI-1 de `specs/archivo/24-contenedores.md`).
		const accion = id === 'recoger' && contenedorDe(tile) ? 'abrirContenedor' : ACCIONES_AQUI[id];
		const motivo = accion ? buscarAccion(player, tile, accion).motivo : undefined;
		if (motivo) motivos[id] = motivo;
	}
	const { motivo } = puertasParaCerrar(player);
	if (motivo) motivos.cerrar = motivo;
	const motivoParaRecolectar = tilesParaRecolectar(player).motivo;
	if (motivoParaRecolectar) motivos.recolectar = motivoParaRecolectar;
	const motivoParaLaLuz = luzParaAlternar(player).motivo;
	if (motivoParaLaLuz) motivos.luz = motivoParaLaLuz;
	const motivoParaUsar = motivoParaNoAbrir(player, 'usar');
	if (motivoParaUsar) motivos.usar = motivoParaUsar;
	const motivoParaDisparar = motivoParaNoDisparar(player);
	if (motivoParaDisparar) motivos.disparar = motivoParaDisparar;
	const motivoParaArrojar = motivoParaNoAbrir(player, 'arrojar');
	if (motivoParaArrojar) motivos.arrojar = motivoParaArrojar;
	if (hechizosDisponibles(player).length === 0) motivos.lanzar = SIN_HECHIZOS;
	const agua = aguaCerca(player);
	const motivoParaBeber = agua ? buscarAccion(player, agua, 'beber').motivo : SIN_AGUA_CERCA;
	if (motivoParaBeber) motivos.beber = motivoParaBeber;
	if (seguidoresDe(player).length === 0) motivos.ordenes = SIN_SEGUIDORES;
	const motivoParaElSigilo = andaSigiloso(player) ? undefined : motivoParaNoAndarSigiloso(player);
	if (motivoParaElSigilo) motivos.sigilo = motivoParaElSigilo;
	const motivoParaCorrer = corre(player) ? undefined : motivoParaNoCorrer(player);
	if (motivoParaCorrer) motivos.correr = motivoParaCorrer;
	// Descansar un rato no pide estar herido: si no se puede, es por un motivo general (un enemigo a la vista).
	const motivoParaDescansar = Actividades.motivoParaEmpezar(player, 'descansar', { duracion: DURACIONES_DE_DESCANSO[0] });
	if (motivoParaDescansar) motivos.descansar = motivoParaDescansar;
	// Esperar no pide nada: si no se puede, es por un motivo general (un enemigo a la vista, un sangrado).
	const motivoParaEsperar = Actividades.motivoParaEmpezar(player, 'esperar', { objetivo: 'algo' });
	if (motivoParaEsperar) motivos.esperarUnRato = motivoParaEsperar;
	const motivoParaDormir = Actividades.motivoParaEmpezar(player, 'dormir');
	if (motivoParaDormir) motivos.dormir = motivoParaDormir;
	return motivos;
}

/**
 * Las acciones que dependen del lugar (MENL-1 de `specs/archivo/mejoras-de-interfaz.md`): las que el menú de acciones muestra
 * primero, en el grupo `Here`, si se pueden hacer en el tile del jugador o en uno de al lado.
 */
export const ACCIONES_DEL_LUGAR: ReadonlySet<IdAccionBase> = new Set<IdAccionBase>([
	'recoger', 'abrirContenedor', 'subir', 'bajar', 'beber', 'recolectar', 'abrir', 'cerrar', 'abrirConLlave', 'cerrarConLlave', 'destrabar',
	'forzarCerradura', 'forzarConPalanca', 'accionar', 'meditar', 'hablar', 'llenar', 'sembrar', 'trabar', 'rearmar',
	'intercambiar', 'liberar', 'alimentar', 'pescar', 'embarcar', 'desembarcar', 'llevar', 'dejarAqui', 'sacar', 'faenar',
]);

/** Las que, con el mismo texto, aparecen una sola vez (el agua de un río, los árboles de un bosque): la del tile más cercano. */
const UNA_SOLA_VEZ: ReadonlySet<IdAccionBase> = new Set<IdAccionBase>(['beber', 'recolectar', 'llenar', 'sembrar', 'pescar', 'desembarcar']);

/** Minar, en el menú: no es una acción sobre un tile, porque la dirección se pide después de elegirla (MEN-5 de `specs/mejoras-menores.md`). */
export const MINAR = 'minar';

/** Los comandos del menú que hacen una acción del lugar: si la acción está en `Here`, el comando no se repite (MENL-2). */
const COMANDOS_DEL_LUGAR: Partial<Record<IdComando, readonly (IdAccion | typeof MINAR)[]>> = {
	recoger: ['recoger', 'abrirContenedor'],
	cerrar: ['cerrar'],
	subir: ['subir'],
	bajar: ['bajar'],
	beber: ['beber'],
	recolectar: ['recolectar', MINAR],
};

/** Una acción del lugar: cuál, dónde y el texto para el menú, con la dirección si es en un tile de al lado (`Open the door (north)`). */
export type AccionDelLugar = { accion: IdAccion | typeof MINAR; posicion: PosicionLocal; texto: string };

/**
 * Lo que el jugador puede hacer ahora por estar donde está (MENL-1): las `ACCIONES_DEL_LUGAR` sin motivo (ni aviso) en su tile
 * y en los de al lado que ve, en ese orden. Todo lo que se puede minar es una sola, `Mine`, sin dirección (MEN-5 de
 * `specs/mejoras-menores.md`). Con la partida terminada, nada.
 */
export function accionesDelLugar(jugador: Entidad): AccionDelLugar[] {
	if (EventManager.partidaTerminada() || !jugador?.posicion) return [];
	const visibles = jugador.visionComp?.tilesVisibles;
	const lugares = [
		{ tile: Mapa.obtenerTile(jugador.posicion), direccion: '' },
		...Direcciones.TODAS.map((direccion) => ({
			tile: Mapa.obtenerTile(jugador.posicion, direccion),
			direccion: ` (${ NOMBRES_DE_DIRECCIONES.get(direccion)[0] })`,
		})),
	];
	const resultado: AccionDelLugar[] = [];
	const vistas = new Set<string>();
	for (const { tile, direccion } of lugares) {
		if (!visibles?.has(tile)) continue;
		const seMina = recursoParaMinar(tile) !== null;
		for (const { id, texto, motivo, aviso } of accionesPosibles(jugador, tile)) {
			if (motivo || aviso || !ACCIONES_DEL_LUGAR.has(accionBase(id))) continue;
			if (accionBase(id) === 'recolectar' && seMina) {
				if (!resultado.some(({ accion }) => accion === MINAR)) resultado.push({ accion: MINAR, posicion: { ...tile.posicion }, texto: 'Mine' });
				continue;
			}
			if (UNA_SOLA_VEZ.has(accionBase(id))) {
				if (vistas.has(`${ id }:${ texto }`)) continue;
				vistas.add(`${ id }:${ texto }`);
			}
			resultado.push({ accion: id, posicion: { ...tile.posicion }, texto: `${ texto }${ direccion }` });
		}
	}
	return resultado;
}

/** Si la acción del comando ya está entre las del lugar: el menú no lo repite (MENL-2). */
export function comandoCubiertoPorElLugar(id: IdComando, lugar: readonly AccionDelLugar[]): boolean {
	const acciones = COMANDOS_DEL_LUGAR[id];
	return !!acciones && lugar.some(({ accion }) => acciones.includes(accion));
}
