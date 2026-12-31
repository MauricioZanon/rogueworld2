import type Entidad from '../../../entidades/Entidad';
import { comoSeLlama } from '../../../entidades/seguidores';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { COLORES_CONSOLA, MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que hay que saber de los seguidores del jugador (SEI-4 de `specs/archivo/66-seguidores.md`), y no cada golpe de lejos: quién se
 * une y quién se va, si no cobra o no come, si está malherido, si se queda atrás, si muere, lo que se pasan y el cautivo que llegó a su casa.
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharSeguidores(): () => void {
	const dejarDeEscuchar = [
		Eventos.suscribir('seguidorSeUnio', ({ actor, jefe }) => {
			if (esElJugador(jefe)) publicar(`${ comoSeLlama(actor) } joins you.`, COLORES_CONSOLA.bueno);
		}),
		Eventos.suscribir('seguidorSeFue', ({ actor, jefe, motivo }) => {
			if (!esElJugador(jefe)) return;
			if (motivo === 'lealtad') publicar(`${ comoSeLlama(actor) } has had enough. They leave.`, COLORES_CONSOLA.malo);
			else publicar(`You part ways with ${ comoSeLlama(actor, { enMedio: true }) }.`);
		}),
		Eventos.suscribir('seguidorMurio', ({ actor, jefe }) => {
			if (esElJugador(jefe)) publicar(`${ comoSeLlama(actor) } is dead.`, COLORES_CONSOLA.malo);
		}),
		Eventos.suscribir('seguidorMalherido', ({ actor, jefe }) => {
			if (esElJugador(jefe)) publicar(`${ comoSeLlama(actor) } is badly hurt.`, COLORES_CONSOLA.malo);
		}),
		Eventos.suscribir('diaDelSeguidor', ({ actor, jefe, cobro, comio }) => {
			if (!esElJugador(jefe)) return;
			if (cobro === false) publicar(`You can't pay ${ comoSeLlama(actor, { enMedio: true }) } today.`, COLORES_CONSOLA.malo);
			if (!comio) publicar(`${ comoSeLlama(actor) } goes hungry.`, COLORES_CONSOLA.malo);
		}),
		Eventos.suscribir('seguidorSeQueda', ({ actor, jefe }) => {
			if (esElJugador(jefe)) publicar(`${ comoSeLlama(actor) } stays behind.`);
		}),
		Eventos.suscribir('pasarle', ({ de, a, item, cantidad }) => {
			const que = item.nombreConCantidad(cantidad);
			if (esElJugador(de)) publicar(`You give ${ comoSeLlama(a, { enMedio: true }) } ${ que }.`);
			else if (esElJugador(a)) publicar(`${ comoSeLlama(de) } gives you ${ que }.`);
		}),
		Eventos.suscribir('liberado', ({ actor }) => {
			if (esElJugador(actor)) publicar('You cut the ropes. Talk to them.');
		}),
		Eventos.suscribir('llegoALaAldea', ({ actor, premio }) => {
			if (premio) publicar(`Word reaches you: ${ actor.nombrePropio ?? 'the captive you freed' } made it home. The villagers are grateful.`, COLORES_CONSOLA.bueno);
		}),
	];
	return () => dejarDeEscuchar.forEach((dejar) => dejar());
}

function esElJugador(actor: Entidad): boolean {
	return actor === useStore.getState().player;
}

function publicar(texto: string, color?: string): void {
	useStore.getState().agregarMensajeALaConsola(color ? MensajeConsola.resaltado(texto, [], { color }) : MensajeConsola.aviso(texto));
}
