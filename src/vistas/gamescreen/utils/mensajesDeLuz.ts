import Entidad from '../../../entidades/Entidad';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que hace el jugador con sus luces y con el fuego (LUZI-7 de `specs/archivo/16-luz-y-fuego.md`):
 * encenderlas (`You light the torch.`), apagarlas, recargarlas, cuando a una le queda poco y cuando se agota (`Your
 * torch burns out.`), y prenderle fuego a algo. Lo de los demás actores no se avisa. Devuelve la función que deja de
 * escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharLuces(): () => void {
	const desuscribir = [
		Eventos.suscribir('encender', ({ actor, item, quitados, recargada }) => {
			const nombre = item.nombreComp.nombre;
			const quitado = quitados.map((otro) => otro.nombreComp.nombre).join(', ');
			const texto = recargada ? `You refill the ${ nombre } and light it` : `You light the ${ nombre }`;
			avisarAlJugador(actor, `${ texto }${ quitado ? ` (you remove: ${ quitado })` : '' }.`);
		}),
		Eventos.suscribir('apagar', ({ actor, item }) => {
			avisarAlJugador(actor, `You put out the ${ item.nombreComp.nombre }.`);
		}),
		Eventos.suscribir('recargar', ({ actor, item }) => {
			avisarAlJugador(actor, `You refill the ${ item.nombreComp.nombre }.`);
		}),
		Eventos.suscribir('luzPorAgotarse', ({ actor, item }) => {
			const nombre = item.nombreComp.nombre;
			avisarAlJugador(actor, item.luzComp?.recarga ? `Your ${ nombre } is running out of fuel.` : `Your ${ nombre } will burn out soon.`);
		}),
		Eventos.suscribir('luzAgotada', ({ actor, item, consumida }) => {
			const nombre = item.nombreComp.nombre;
			avisarAlJugador(actor, consumida ? `Your ${ nombre } burns out.` : `Your ${ nombre } goes out: it's empty.`);
		}),
		Eventos.suscribir('incendiar', ({ actor, tile }) => {
			avisarAlJugador(actor, `You set fire to the ${ tile.terreno.nombreComp?.nombre ?? tile.terreno.id }.`);
		}),
	];
	return () => desuscribir.forEach((dejar) => dejar());
}

function avisarAlJugador(actor: Entidad, texto: string): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	if (actor === player) agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}
