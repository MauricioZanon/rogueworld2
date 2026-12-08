import Acciones from '../../../entidades/acciones/Acciones';
import Entidad from '../../../entidades/Entidad';
import { pesoCargado, puedeCargar } from '../../../entidades/inventario';
import Mapa from '../../../mapa/Mapa';
import { VistaInventario, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { MensajeConsola } from '../utils/MensajeConsola';

/** Las letras con que se eligen los items del inventario (`KeyA` es la a). */
const LETRAS = 'abcdefghijklmnopqrstuvwxyz';

/**
 * Tecla g: recoge el item de arriba del tile del jugador. Si no hay nada o pesa demasiado, lo avisa en la consola y
 * no consume el turno.
 */
export function recogerItem(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const item = Mapa.obtenerTile(player.posicion).itemDeArriba;
	if (!item) {
		agregarMensajeALaConsola(MensajeConsola.aviso('No hay nada para recoger aquí.'));
	} else if (!puedeCargar(player, item)) {
		agregarMensajeALaConsola(MensajeConsola.aviso(`No puedes cargar ${ item.nombreComp.nombre }: pesa demasiado.`));
	} else {
		EventManager.accionDelJugador((jugador) => Acciones.recoger(jugador, item));
	}
}

/**
 * Teclas i (`ver`) y d (`soltar`): abre el inventario en el sidebar. Para soltar, si no lleva nada, lo avisa en la
 * consola y no lo abre.
 */
export function abrirInventario(modo: VistaInventario['modo']): void {
	if (EventManager.partidaTerminada()) return;
	const { player, agregarMensajeALaConsola, setInventario } = useStore.getState();
	if (modo === 'soltar' && !player.inventarioComp?.items.length) {
		agregarMensajeALaConsola(MensajeConsola.aviso('No llevas nada.'));
		return;
	}
	setInventario(vistaDelInventario(player, modo));
}

/**
 * Con el inventario abierto: i o Escape lo cierran, d pasa a soltar y, para soltar, la letra de un item lo suelta
 * (consume el turno) y cierra el inventario. Las demás teclas no hacen nada: el jugador no actúa mientras lo mira.
 */
export function resolverKeyDownInventario(evento: KeyboardEvent): void {
	const { inventario, player, setInventario } = useStore.getState();
	if (evento.code === 'Escape' || evento.code === 'KeyI') {
		setInventario(null);
	} else if (evento.code === 'KeyD' && inventario.modo === 'ver') {
		abrirInventario('soltar');
	} else if (inventario.modo === 'soltar') {
		const item = player.inventarioComp?.items[indiceDeLetra(evento.code)];
		if (!item) return;
		if (EventManager.accionDelJugador((jugador) => Acciones.soltar(jugador, item))) {
			setInventario(null);
		}
	}
}

function vistaDelInventario(jugador: Entidad, modo: VistaInventario['modo']): VistaInventario {
	const items = jugador.inventarioComp?.items ?? [];
	return {
		modo,
		items: items.slice(0, LETRAS.length).map((item, i) => ({
			letra: LETRAS[i],
			nombre: item.nombreComp.nombre,
			simbolo: item.renderComp.simbolo,
			color: item.renderComp.colorSimbolo,
		})),
		peso: pesoCargado(jugador),
		pesoMaximo: jugador.inventarioComp?.pesoMaximo ?? 0,
	};
}

/** `KeyA` → 0, `KeyB` → 1...; -1 si no es una letra. */
function indiceDeLetra(code: string): number {
	return /^Key[A-Z]$/.test(code) ? LETRAS.indexOf(code.charAt(3).toLowerCase()) : -1;
}
