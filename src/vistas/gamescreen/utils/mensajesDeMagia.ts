import { DatosHechizo } from '../../../datos/esquemas/hechizos';
import type Entidad from '../../../entidades/Entidad';
import { Efectos } from '../../../entidades/efectos/Efectos';
import Mapa from '../../../mapa/Mapa';
import { useStore } from '../../../store/store';
import { Eventos, EventosDeJuego } from '../../../utils/eventos/Eventos';
import { COLORES_DE_ATAQUE } from './mensajesDeCombate';
import { resalte, resalteDeActor, resalteDeDaño } from './coloresDeConsola';
import { COLORES_CONSOLA, MensajeConsola, Resalte } from './MensajeConsola';

/**
 * Publica en la consola la magia de la que el jugador se entera (HEZI-6 de `specs/archivo/34-mana-y-hechizos.md`): lo que lanza (`You read the
 * scroll of fire dart. The spell works.`), si falla o le sale el tiro por la culata (`The spell fails.`, `The spell backfires: 3
 * damage.`), lo que alcanza cada hechizo (`The fire dart hits the goblin: 6 damage.`, `You heal 8 health.`) y lo que ve lanzar a otros.
 * Un golpe que mata no tiene mensaje propio: alcanza con el de la muerte (`mensajesDeCombate`). Los efectos del jugador los avisa
 * `mensajesDeEfectos`. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharMagia(): () => void {
	const dejarDeEscucharLanzamientos = Eventos.suscribir('lanzamiento', (lanzamiento) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (!player || !(lanzamiento.actor === player || seVe(player, lanzamiento.actor))) return;
		const delJugador = lanzamiento.actor === player;
		// El contragolpe le hace daño al que lanza.
		const resaltes = [resalteDeActor(lanzamiento.actor, player), resalteDeDaño(lanzamiento.contragolpe?.daño ?? 0, false, delJugador)];
		textosDelLanzamiento(lanzamiento, player).forEach((texto) => agregarMensajeALaConsola(mensaje(texto, delJugador, false, resaltes)));
	});
	const dejarDeEscucharAlcances = Eventos.suscribir('hechizoAlcanzo', (alcance) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (!player || alcance.mata) return;
		if (alcance.lanzador !== player && alcance.objetivo !== player && !seVe(player, alcance.objetivo)) return;
		const delJugador = alcance.lanzador === player;
		const alJugador = alcance.objetivo === player;
		const resaltes = [
			resalteDeActor(alcance.objetivo, player),
			resalteDeDaño(alcance.daño, delJugador, alJugador),
			resalte(`${ Math.round(alcance.curado) } health`, COLORES_CONSOLA.curacion),
		];
		textosDelAlcance(alcance, player).forEach((texto) => agregarMensajeALaConsola(mensaje(texto, delJugador, alJugador, resaltes)));
	});
	return () => {
		dejarDeEscucharLanzamientos();
		dejarDeEscucharAlcances();
	};
}

/** Lo que dice la consola de un lanzamiento, desde el punto de vista del jugador. */
export function textosDelLanzamiento(lanzamiento: EventosDeJuego['lanzamiento'], jugador: Entidad): string[] {
	const { actor, hechizo, exito, contragolpe, pergamino } = lanzamiento;
	const esElJugador = actor === jugador;
	if (exito) {
		if (!esElJugador) return [`The ${ nombreDe(actor) } casts ${ hechizo.nombre }.`];
		return [pergamino ? `You read the scroll of ${ hechizo.nombre }. The spell works.` : `You cast ${ hechizo.nombre }.`];
	}
	const textos = [esElJugador ? 'The spell fails.' : `The ${ nombreDe(actor) }'s spell fails.`];
	if (contragolpe) textos.push(textoDelContragolpe(contragolpe.daño, esElJugador ? undefined : actor));
	return textos;
}

/** `The spell backfires: 3 damage.`, `The goblin's spell backfires!` */
function textoDelContragolpe(daño: number, otro?: Entidad): string {
	const sujeto = otro ? `The ${ nombreDe(otro) }'s spell` : 'The spell';
	return daño > 0 ? `${ sujeto } backfires: ${ daño } damage.` : `${ sujeto } backfires!`;
}

/** Lo que hace un hechizo a quien alcanza: el daño, la curación y, a otros, los efectos (los del jugador los avisa `mensajesDeEfectos`). */
export function textosDelAlcance(alcance: EventosDeJuego['hechizoAlcanzo'], jugador: Entidad): string[] {
	const { objetivo, hechizo, daño, curado, efectos } = alcance;
	const esElJugador = objetivo === jugador;
	const textos: string[] = [];
	if (daño > 0) textos.push(`The ${ hechizo.nombre } hits ${ esElJugador ? 'you' : `the ${ nombreDe(objetivo) }` }: ${ daño } damage.`);
	const curadoVisible = Math.round(curado);
	if (curadoVisible > 0) textos.push(esElJugador ? `You heal ${ curadoVisible } health.` : `The ${ nombreDe(objetivo) } heals ${ curadoVisible } health.`);
	if (!esElJugador && efectos.length > 0) textos.push(`The ${ nombreDe(objetivo) } is ${ nombresDeEfectos(efectos) }.`);
	if (textos.length === 0 && !esElJugador && sinEfectoVisible(hechizo, alcance)) textos.push(`The ${ hechizo.nombre } has no effect on the ${ nombreDe(objetivo) }.`);
	return textos;
}

/** Un hechizo dañino que no hizo nada (el daño se lo quitó todo, por ejemplo). */
function sinEfectoVisible(hechizo: DatosHechizo, { daño, curado, efectos }: EventosDeJuego['hechizoAlcanzo']): boolean {
	return !!hechizo.hace.daño && daño === 0 && curado === 0 && efectos.length === 0;
}

function seVe(jugador: Entidad, actor: Entidad): boolean {
	return !!actor.posicion && !!jugador.visionComp?.tilesVisibles?.has(Mapa.obtenerTile(actor.posicion));
}

function nombreDe(actor: Entidad): string {
	return actor.nombreComp?.nombre ?? actor.id;
}

/** `dazed`, `chilled and dazed`. */
function nombresDeEfectos(ids: readonly string[]): string {
	const nombres = ids.map((id) => Efectos.obtener(id).nombre);
	return nombres.length === 1 ? nombres[0] : `${ nombres.slice(0, -1).join(', ') } and ${ nombres[nombres.length - 1] }`;
}

/**
 * En el color de los ataques: lo que hace el jugador, lo que le hacen o lo que pasa entre otros; los nombres, el daño y la
 * curación, resaltados (COLC-2 de `specs/archivo/mejoras-de-interfaz.md`).
 */
function mensaje(texto: string, delJugador: boolean, alJugador: boolean, resaltes: (Resalte | null)[]): MensajeConsola {
	let color = COLORES_DE_ATAQUE.ajeno;
	if (alJugador && !delJugador) {
		color = COLORES_DE_ATAQUE.recibido;
	} else if (delJugador || alJugador) {
		color = COLORES_DE_ATAQUE.hecho;
	}
	return MensajeConsola.resaltado(texto, resaltes, { color });
}
