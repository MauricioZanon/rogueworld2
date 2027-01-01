import Acciones from '../../../entidades/acciones/Acciones';
import { FRASCO_VACIO, dondeLlenar } from '../../../entidades/acciones/Llenar';
import { dondeSembrar } from '../../../entidades/acciones/Sembrar';
import { motivoParaNoUsar } from '../../../entidades/acciones/Usar';
import { Actividades, OpcionesDeActividad } from '../../../entidades/actividades/Actividades';
import { actividadParaConsumir } from '../../../entidades/actividades/consumir';
import { motivoParaNoPonerse, partesQueTrata } from '../../../entidades/cuerpo';
import { algoParaArrojar, motivoParaNoArrojar } from '../../../entidades/distancia';
import Entidad from '../../../entidades/Entidad';
import { ranuraDe } from '../../../entidades/equipo';
import { pesoCargado } from '../../../entidades/inventario';
import type Item from '../../../entidades/Item';
import { motivoParaNoEncender, motivoParaNoRecargar } from '../../../entidades/luces';
import { motivoParaLanzar } from '../../../entidades/magia/hechizos';
import { comoLanzar } from '../../../entidades/magia/pergaminos';
import { motivoParaNoReparar } from '../../../entidades/reparacion';
import { Stats } from '../../../entidades/stats/stats';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import type Tile from '../../../mapa/Tile';
import { ItemMostrado, VistaInventario, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { CATEGORIAS_DE_ITEMS, CategoriaDeItem, categoriaDeItem } from '../utils/categoriaDeItem';
import { describirItem } from '../utils/describirItem';
import { explicacionDeLaCarga, nombreDelEncumbrance } from '../utils/describirCarga';
import { MensajeConsola } from '../utils/MensajeConsola';
import { empezarAArrojar, recordarObjetivo } from './apuntar';
import { avisoAlAtacarEn, pedirConfirmacionDeAtaque } from './confirmarAtaque';
import { abrirEquipo, comparacionParaMostrar } from './controlEquipo';
import { Tecla, comandoDeTecla, teclasDe } from './teclas';

/**
 * Las letras con que se eligen los items del inventario: todas menos las teclas que usa la ventana (la del inventario,
 * que la cierra, y la de soltar), para que una letra no sea a la vez un item y un comando. Se calculan cada vez: salen
 * del mapa de teclas.
 */
function letrasDeItems(): string[] {
	const reservadas = [...teclasDe('inventario'), ...teclasDe('soltar')];
	return [...'abcdefghijklmnopqrstuvwxyz'].filter((letra) => !reservadas.includes(letra));
}

type Modo = VistaInventario['modo'];

/** Por qué no se abre el inventario en cada modo si no hay ningún item que mostrar. */
const SIN_ITEMS: Record<Modo, string | undefined> = {
	ver: undefined,
	soltar: 'You aren\'t carrying anything.',
	usar: 'You aren\'t carrying anything you can use.',
	comer: 'You aren\'t carrying anything to eat or drink.',
	arrojar: 'You have nothing to throw.',
};

/**
 * Los items que muestra cada modo: todos (arrojando, los que no se pueden arrojar, deshabilitados), o solo los que se
 * pueden usar (`usar`) o comer y beber (`comer`).
 */
function seMuestraEn(modo: Modo, item: Item): boolean {
	// Lo que se lee también se elige con usar (API-2 de `specs/archivo/22-aprender-recetas.md`), y los pergaminos (HEZI-5 de `specs/archivo/34-mana-y-hechizos.md`).
	if (modo === 'usar') return !!item.usoComp || !!item.lecturaComp || !!item.pergaminoComp;
	if (modo === 'comer') return item.usoComp?.verbo === 'comer' || item.usoComp?.verbo === 'beber';
	return true;
}

/**
 * Por qué no se abre el inventario del actor en ese modo (no lleva nada que mostrar en él), o `undefined` si se
 * abre. El menú de acciones lo usa para el motivo de Usar.
 */
export function motivoParaNoAbrir(actor: Entidad, modo: Modo): string | undefined {
	if (modo === 'arrojar') return algoParaArrojar(actor) ? undefined : SIN_ITEMS.arrojar;
	const items = actor.inventarioComp?.items ?? [];
	return items.some((item) => seMuestraEn(modo, item)) ? undefined : SIN_ITEMS[modo];
}

/**
 * Comandos `inventario` (`ver`), `soltar`, `usar`, `comer` y `arrojar`: abre la ventana del inventario en ese modo.
 * Si no lleva nada que mostrar en él (para soltar, nada; para usar, nada usable...), lo avisa en la consola y no la
 * abre. Arrojando desde el menú contextual, `objetivo` es el tile al que se arroja (APU-6).
 */
export function abrirInventario(modo: Modo, objetivo?: PosicionLocal): void {
	if (EventManager.partidaTerminada()) return;
	const { player, agregarMensajeALaConsola, setVentana } = useStore.getState();
	const motivo = motivoParaNoAbrir(player, modo);
	if (motivo) {
		agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	setVentana({ tipo: 'inventario', ...vistaDelInventario(player, modo, objetivo) });
}

export function cerrarInventario(): void {
	useStore.getState().setVentana(null);
}

/**
 * Las teclas que no usó ninguna lista de la ventana del inventario: la del inventario la cierra; viendo, la de soltar
 * pasa a soltar, y la del equipo abre el equipo. Devuelve si la usó.
 */
export function resolverTeclaDelInventario(tecla: Tecla, modo: VistaInventario['modo']): boolean {
	const comando = comandoDeTecla(tecla);
	if (comando === 'inventario') {
		cerrarInventario();
		return true;
	}
	if (comando === 'soltar' && modo === 'ver') {
		abrirInventario('soltar');
		return true;
	}
	if (comando === 'equipo' && modo === 'ver') {
		abrirEquipo();
		return true;
	}
	return false;
}

/**
 * Suelta esa cantidad (por defecto, todo) del item en esa posición del inventario. Si consumió el turno, cierra la
 * ventana para que el juego siga.
 */
export function soltarItem(indice: number, cantidad?: number): void {
	const item = useStore.getState().player.inventarioComp?.items[indice];
	if (!item) return;
	if (EventManager.accionDelJugador((jugador) => Acciones.soltar(jugador, item, cantidad ?? item.cantidad))) {
		cerrarInventario();
	}
}

/**
 * El jugador come, bebe o usa el item en esa posición del inventario (USOI-2, USOI-3). Si consumió el turno, cierra la
 * ventana para que el juego siga. Un item que se come despacio (`usoComp.tiempo`, NECI-4 de `specs/archivo/15-necesidades.md`)
 * empieza la actividad de comerlo o beberlo, sin consumir el turno, y cierra la ventana; si no se puede, la consola
 * dice por qué. Comer o beber algo podrido pide confirmación (HERI-6 de `specs/archivo/19-heridas-y-enfermedades.md`): abre la ventana
 * `comerPodrido`, que vuelve a llamar con `confirmado`. Si sirve en más de una parte del cuerpo (la venda, PCI-5 de
 * `specs/archivo/50-partes-del-cuerpo.md`), pregunta en cuál: abre la ventana `elegirParte`, que vuelve a llamar con `parte`.
 */
export function usarItem(indice: number, { confirmado = false, parte }: { confirmado?: boolean, parte?: string } = {}): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!item) return;
	if (item.podrido && !confirmado && !motivoParaUsarAhora(player, item)) {
		useStore.getState().setVentana({ tipo: 'comerPodrido', indice });
		return;
	}
	if (item.usoComp?.tiempo !== undefined) {
		if (!EventManager.esTurnoDelJugador()) return;
		const id = actividadParaConsumir(item);
		const motivo = Actividades.motivoParaEmpezar(player, id, { item: item.idInstancia });
		if (motivo) {
			agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
			return;
		}
		EventManager.accionDelJugador((jugador) => {
			Actividades.empezar(jugador, id, { item: item.idInstancia });
			return false;
		});
		cerrarInventario();
		return;
	}
	if (parte === undefined && partesQueTrata(item, player).length > 1) {
		useStore.getState().setVentana({ tipo: 'elegirParte', indice });
		return;
	}
	if (EventManager.accionDelJugador((jugador) => Acciones.usar(jugador, item, jugador, { parte }))) {
		cerrarInventario();
	}
}

/** Las opciones de la actividad de leer el item: su id de instancia y, para nombrarla, el de su definición. */
function opcionesDeLectura(item: Item): OpcionesDeActividad {
	return { item: item.idInstancia, recurso: item.id };
}

/**
 * El jugador empieza a leer el item en esa posición del inventario (API-2 de `specs/archivo/22-aprender-recetas.md`) o a estudiarlo, si es un
 * pergamino (APHI-3 de `specs/archivo/35-aprender-hechizos.md`): cierra la ventana y empieza la actividad `leer`, sin consumir el turno. Si no
 * se puede, la consola dice por qué.
 */
export function leerItem(indice: number): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!item || !EventManager.esTurnoDelJugador()) return;
	const motivo = Actividades.motivoParaEmpezar(player, 'leer', opcionesDeLectura(item));
	if (motivo) {
		agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.empezar(jugador, 'leer', opcionesDeLectura(item));
		return false;
	});
	cerrarInventario();
}

/**
 * Llena el frasco vacío en esa posición del inventario con el agua más limpia que hay al lado (AGRU-3 de
 * `specs/archivo/55-agricultura-y-conservacion.md`). Si consumió el turno, cierra la ventana; si no se puede, la consola dice por qué.
 */
export function llenarItem(indice: number): void {
	hacerCerca(indice, dondeLlenar, (jugador, item, tile) => Acciones.llenar(jugador, item, tile));
}

/** Siembra la semilla en esa posición del inventario en la tierra labrada de al lado (AGRU-3), como `llenarItem`. */
export function sembrarItem(indice: number): void {
	hacerCerca(indice, dondeSembrar, (jugador, item, tile) => Acciones.sembrar(jugador, item, tile));
}

function hacerCerca(
	indice: number,
	donde: (jugador: Entidad, item: Item) => { tile?: Tile; motivo?: string },
	accion: (jugador: Entidad, item: Item, tile: Tile) => boolean
): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!item || !EventManager.esTurnoDelJugador()) return;
	const { tile, motivo } = donde(player, item);
	if (!tile) {
		agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	if (EventManager.accionDelJugador((jugador) => accion(jugador, item, tile))) {
		cerrarInventario();
	}
}

/** Las opciones de la actividad de reparar el item. */
function opcionesDeReparacion(item: Item): OpcionesDeActividad {
	return { item: item.idInstancia, recurso: item.id };
}

/** Por qué el actor no puede empezar a reparar el item ahora: lo que falta o, si no falta nada, un enemigo a la vista. */
export function motivoParaRepararAhora(actor: Entidad, item: Item): string | undefined {
	return motivoParaNoReparar(actor, item) ?? Actividades.motivoParaEmpezar(actor, 'reparar', opcionesDeReparacion(item));
}

/**
 * El jugador empieza a reparar el item, que lleva en el inventario o puesto (DUI-2 de `specs/archivo/54-desgaste-y-reparacion.md`): cierra la ventana y empieza
 * la actividad `reparar`, sin consumir el turno. Si no se puede, la consola dice por qué.
 */
export function repararItem(item: Item): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const motivo = motivoParaRepararAhora(player, item);
	if (motivo) {
		agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Acciones.empezarReparacion(jugador, item);
		return false;
	});
	cerrarInventario();
}

/** Repara el item en esa posición del inventario. */
export function repararDelInventario(indice: number): void {
	const item = useStore.getState().player.inventarioComp?.items[indice];
	if (item) repararItem(item);
}

/** `The bread is rotten. Eat it anyway?`: la pregunta de la ventana `comerPodrido` (HERI-6). */
export function preguntaComerPodrido(indice: number): string {
	const item = useStore.getState().player?.inventarioComp?.items[indice];
	if (!item) return '';
	const verbo = { beber: 'Drink', comer: 'Eat', usar: 'Use' }[item.usoComp?.verbo ?? 'usar'];
	return `The ${ item.nombreComp.nombre } is rotten. ${ verbo } it anyway?`;
}

/** Por qué no puede usar el item ahora: el de `motivoParaNoUsar` o, si se come despacio, el de empezar la actividad. */
function motivoParaUsarAhora(jugador: Entidad, item: Item): string | undefined {
	if (item.usoComp?.tiempo === undefined) return motivoParaNoUsar(jugador, item);
	return Actividades.motivoParaEmpezar(jugador, actividadParaConsumir(item), { item: item.idInstancia });
}

/**
 * Arroja el item en esa posición del inventario (DII-4): al `objetivo`, si lo hay (desde el menú contextual), en el
 * turno del jugador, y cierra la ventana; si no, entra en el modo apuntar con ese item. Si no se puede, dice por qué.
 */
export function arrojarItem(indice: number, objetivo?: PosicionLocal): void {
	if (!objetivo) {
		empezarAArrojar(indice);
		return;
	}
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!item || !EventManager.esTurnoDelJugador()) return;
	const tile = Mapa.obtenerTile(objetivo);
	const motivo = motivoParaNoArrojar(player, item, tile);
	if (motivo) {
		agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	// A un neutral, antes se confirma (ALDI-5 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
	const aviso = avisoAlAtacarEn(player, objetivo);
	if (aviso) {
		pedirConfirmacionDeAtaque('arrojar', objetivo, aviso, indice);
		return;
	}
	if (tile.actorVisible) recordarObjetivo(tile.actorVisible);
	if (EventManager.accionDelJugador((jugador) => Acciones.arrojar(jugador, item, tile))) {
		cerrarInventario();
	}
}

/**
 * Enciende la luz en esa posición del inventario (LUZI-5 de `specs/archivo/16-luz-y-fuego.md`): se la pone en la mano. Si
 * consumió el turno, cierra la ventana; si no se puede, la consola dice por qué.
 */
export function encenderItem(indice: number): void {
	hacerConLaLuz(indice, motivoParaNoEncender, (jugador, item) => Acciones.encender(jugador, item));
}

/** Recarga la luz en esa posición del inventario (LUZI-5), como `encenderItem`. */
export function recargarItem(indice: number): void {
	hacerConLaLuz(indice, motivoParaNoRecargar, (jugador, item) => Acciones.recargar(jugador, item));
}

function hacerConLaLuz(
	indice: number,
	motivoParaNo: (jugador: Entidad, item: Item) => string | undefined,
	accion: (jugador: Entidad, item: Item) => boolean
): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!item || !EventManager.esTurnoDelJugador()) return;
	const motivo = motivoParaNo(player, item);
	if (motivo) {
		agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	if (EventManager.accionDelJugador((jugador) => accion(jugador, item))) {
		cerrarInventario();
	}
}

function luzParaMostrar(jugador: Entidad, item: Item): ItemMostrado['luz'] {
	return {
		motivo: motivoParaNoEncender(jugador, item),
		...(item.luzComp.recarga ? { recarga: { motivo: motivoParaNoRecargar(jugador, item) } } : {}),
	};
}

/**
 * Los items con su posición en el inventario y su categoría, en el orden en que se muestran (MEN-2 de `specs/mejoras-menores.md`): por categoría
 * y, en cada una, en el del inventario.
 */
function porCategoria(items: readonly Item[]): { item: Item; indice: number; categoria: CategoriaDeItem }[] {
	return items
		.map((item, indice) => ({ item, indice, categoria: categoriaDeItem(item) }))
		.sort((a, b) => CATEGORIAS_DE_ITEMS.indexOf(a.categoria) - CATEGORIAS_DE_ITEMS.indexOf(b.categoria) || a.indice - b.indice);
}

/**
 * Lo que muestra la ventana: los items del modo, por categoría, cada uno con la letra de su lugar en la lista completa (así no cambia
 * entre modos), su descripción y, según lo que sea, la comparación con lo equipado y su uso.
 */
function vistaDelInventario(jugador: Entidad, modo: Modo, objetivo?: PosicionLocal): VistaInventario {
	const items = jugador.inventarioComp?.items ?? [];
	const letras = letrasDeItems();
	const tileObjetivo = objetivo ? Mapa.obtenerTile(objetivo) : undefined;
	return {
		modo,
		...(objetivo ? { objetivo: { posicion: { ...objetivo }, nombre: tileObjetivo.actorVisible?.nombreComp?.nombre } } : {}),
		items: porCategoria(items).flatMap(({ item, indice, categoria }, i) => (seMuestraEn(modo, item) ? [{
			indice,
			categoria,
			letra: letras[i],
			idDefinicion: item.idDefinicion,
			nombre: item.nombreConCantidad(),
			simbolo: item.renderComp.simbolo,
			color: item.renderComp.colorSimbolo,
			cantidad: item.cantidad,
			pesoUnitario: item.pesoUnitario,
			descripcion: describirItem(item),
			...(ranuraDe(item) ? { comparacion: comparacionParaMostrar(jugador, item), motivoParaEquipar: motivoParaNoPonerse(jugador, item) } : {}),
			...(item.usoComp ? { uso: { verbo: item.usoComp.verbo, motivo: motivoParaUsarAhora(jugador, item) } } : {}),
			arrojar: { motivo: motivoParaNoArrojar(jugador, item, tileObjetivo) },
			...(item.luzComp ? { luz: luzParaMostrar(jugador, item) } : {}),
			...(item.id === FRASCO_VACIO ? { llenar: { motivo: dondeLlenar(jugador, item).motivo } } : {}),
			...(item.semillaComp ? { sembrar: { motivo: dondeSembrar(jugador, item).motivo } } : {}),
			...(item.durabilidadMaxima !== undefined ? { reparar: { motivo: motivoParaRepararAhora(jugador, item) } } : {}),
			// Si conoce el hechizo, `Cast` lo lanza de memoria (CONH-5 de `specs/archivo/35-aprender-hechizos.md`); estudiarlo lo enseña (APHI-3).
			...(item.pergaminoComp ? {
				pergamino: { motivo: motivoParaLanzar(jugador, comoLanzar(jugador, item.pergaminoComp.hechizo)) },
				estudio: { motivo: Actividades.motivoParaEmpezar(jugador, 'leer', opcionesDeLectura(item)) },
			} : {}),
			...(item.lecturaComp ? { lectura: { motivo: Actividades.motivoParaEmpezar(jugador, 'leer', opcionesDeLectura(item)) } } : {}),
		}] : [])),
		peso: pesoCargado(jugador),
		pesoMaximo: Stats.valor(jugador, 'pesoMaximo'),
		explicacionPeso: explicacionDeLaCarga(jugador),
		encumbrance: nombreDelEncumbrance(jugador),
	};
}
