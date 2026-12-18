import Acciones from '../../../entidades/acciones/Acciones';
import type Entidad from '../../../entidades/Entidad';
import { motivoParaLanzar } from '../../../entidades/magia/hechizos';
import { HechizoDisponible, comoLanzar, hechizosDeLaBarra, hechizosDisponibles } from '../../../entidades/magia/pergaminos';
import { RegistroDeHechizos } from '../../../entidades/magia/RegistroDeHechizos';
import { HechizoEnLaBarra, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { nombreDelHechizo, textoDeLaChance } from '../utils/describirHechizo';
import { MensajeConsola } from '../utils/MensajeConsola';
import { empezarAApuntarHechizo } from './apuntar';

/**
 * Lanzar hechizos desde la interfaz (HEZI-2 a HEZI-5 de `specs/archivo/34-mana-y-hechizos.md`): la barra de hechizos (teclas `1` a `9`), la
 * ventana `hechizos` (comando `lanzar`) y la acción `Cast` del inventario terminan en `empezarALanzar`, que lanza en el acto un
 * hechizo propio y, si no, entra en el modo apuntar (`apuntar.ts`).
 */

/** Lo que dice el comando `lanzar` sin ningún hechizo para lanzar. */
export const SIN_HECHIZOS = 'You have no spells to cast. Learn them from books, teachers and shrines, or find spell scrolls.';

function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

/** Por qué el actor no puede lanzar ese hechizo, sin mirar el objetivo (HEZ-2): sin maná, a oscuras... */
export function motivoGeneral(actor: Entidad, disponible: HechizoDisponible): string | undefined {
	return motivoParaLanzar(actor, { hechizo: disponible.hechizo.id, pergamino: disponible.pergamino });
}

/** Lo que muestra un hechizo en la barra y en la ventana. */
type HechizoParaMostrar = { nombre: string; conocido: boolean; cantidad: number; costo: number };

/**
 * `Light ×2 · 3 mp`: un hechizo en la barra y en la ventana; uno que se lanza de memoria, sin los pergaminos (`Light · 3 mp`, APHI-1
 * de `specs/archivo/35-aprender-hechizos.md`).
 */
export function textoDelHechizoDisponible({ nombre, conocido, cantidad, costo }: HechizoParaMostrar): string {
	return `${ nombre }${ conocido ? '' : ` ×${ cantidad }` } · ${ costo } mp`;
}

/** Los datos de un hechizo disponible, para `textoDelHechizoDisponible`. */
export function paraMostrar({ hechizo, conocido, cantidad }: HechizoDisponible): HechizoParaMostrar {
	return { nombre: nombreDelHechizo(hechizo), conocido, cantidad, costo: hechizo.costo };
}

/** Los botones de la barra de hechizos (HEZI-2): los hechizos disponibles con su motivo o, si se pueden lanzar, qué hacen y la chance. */
export function hechizosParaLaBarra(jugador: Entidad | null): HechizoEnLaBarra[] {
	if (!jugador?.posicion) return [];
	return hechizosDeLaBarra(jugador).map((disponible) => {
		const { hechizo, cantidad, conocido } = disponible;
		const motivo = EventManager.partidaTerminada() ? undefined : motivoGeneral(jugador, disponible);
		return {
			id: hechizo.id,
			nombre: nombreDelHechizo(hechizo),
			conocido,
			cantidad,
			costo: hechizo.costo,
			...(motivo ? { motivo } : {}),
			titulo: motivo ?? `${ hechizo.descripcion } ${ textoDeLaChance(jugador, hechizo) }.`,
		};
	});
}

export function sonLosMismosHechizos(a: HechizoEnLaBarra[], b: HechizoEnLaBarra[]): boolean {
	return a.length === b.length && a.every((hechizo, i) => hechizo.id === b[i].id && hechizo.cantidad === b[i].cantidad && hechizo.conocido === b[i].conocido
		&& hechizo.motivo === b[i].motivo && hechizo.titulo === b[i].titulo && hechizo.nombre === b[i].nombre && hechizo.costo === b[i].costo);
}

/** Comando `lanzar` (HEZI-3): abre la ventana de los hechizos o, sin ninguno, lo dice en la consola. */
export function abrirHechizos(): void {
	if (EventManager.partidaTerminada()) return;
	const { player, setVentana } = useStore.getState();
	if (hechizosDisponibles(player).length === 0) {
		avisar(SIN_HECHIZOS);
		return;
	}
	setVentana({ tipo: 'hechizos' });
}

/** Comandos `hechizo_1` a `hechizo_9` (HEZI-2): el hechizo en ese lugar de la barra. Sin él, nada. */
export function lanzarDeLaBarra(numero: number): void {
	if (EventManager.partidaTerminada()) return;
	const disponible = hechizosDeLaBarra(useStore.getState().player)[numero - 1];
	if (disponible) empezarALanzar(disponible.hechizo.id);
}

/**
 * Empieza a lanzar el hechizo (HEZI-4): si no se puede, la consola dice por qué; un hechizo propio se lanza en el acto, en el
 * turno del jugador, y los demás entran en el modo apuntar. Cierra la ventana abierta.
 */
export function empezarALanzar(idHechizo: string): void {
	if (EventManager.partidaTerminada()) return;
	const { player, setVentana } = useStore.getState();
	const como = comoLanzar(player, idHechizo);
	const motivo = motivoParaLanzar(player, como);
	if (motivo) {
		avisar(motivo);
		return;
	}
	setVentana(null);
	if (RegistroDeHechizos.obtener(idHechizo).objetivo === 'propio') {
		EventManager.accionDelJugador((jugador) => Acciones.lanzar(jugador, comoLanzar(jugador, idHechizo)));
		return;
	}
	empezarAApuntarHechizo(idHechizo);
}

/** `Cast` en el inventario (HEZI-5): el hechizo del pergamino en esa posición del inventario (de memoria, si lo conoce). */
export function lanzarItem(indice: number): void {
	const item = useStore.getState().player.inventarioComp?.items[indice];
	const id = item?.pergaminoComp?.hechizo;
	if (id) empezarALanzar(id);
}
