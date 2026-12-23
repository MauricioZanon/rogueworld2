import Entidad from '../../../entidades/Entidad';
import Mapa from '../../../mapa/Mapa';
import { distanciaEntre } from '../../../mapa/Posicion';
import type Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { resalteDeActor } from './coloresDeConsola';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que hacen los monstruos y el jugador tiene que saber (IAI-2 de `specs/archivo/14-ia-ampliada.md`): que uno
 * huye (`The goblin flees!`) y que uno grita para avisar a sus aliados (`The goblin shouts for help!`), si el jugador lo
 * ve. Un grito que no ve, lo oye si está a la distancia del aviso (`You hear a shout.`). También la táctica (IAU-2 de
 * `specs/archivo/51-ia-tactica.md`): la manada que ataca (`The wolves close in.`) o se retira (`The wolves break off and flee.`), el emboscador que
 * descubre (`You spot a giant spider lurking!`) y el rastreador que lo sigue sin que lo vea (`Something is following your trail.`).
 * Y lo que hace el que se regenera (CRU-2 de `specs/archivo/61-criaturas.md`): `The bog troll's wounds close.`, `The bog troll rises again!` y, si se
 * quema su cadáver, `The bog troll corpse burns. It won't rise again.`
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharIA(): () => void {
	const dejarDeEscucharHuidas = Eventos.suscribir('huida', ({ actor }) => {
		if (loVe(actor)) avisar(`The ${ actor.nombreComp.nombre } flees!`, actor);
	});
	const dejarDeEscucharAvisos = Eventos.suscribir('aviso', ({ actor, avisados, motivo }) => {
		if (motivo === 'manada') {
			if ([actor, ...avisados].some(loVe)) avisar(`The ${ enPlural(actor) } break off and flee.`, actor, enPlural(actor));
		} else if (loVe(actor)) {
			avisar(`The ${ actor.nombreComp.nombre } shouts for help!`, actor);
		} else if (loOye(actor)) {
			avisar('You hear a shout.');
		}
	});
	const losDemas = [
		Eventos.suscribir('manadaAtaca', ({ actor, manada }) => {
			if ([actor, ...manada].some(loVe)) avisar(`The ${ enPlural(actor) } close in.`, actor, enPlural(actor));
		}),
		// Si atacó, lo cuenta el mensaje del golpe (`Ambush!`, en `mensajesDeCombate`); si lo lastimó un efecto, se lo ve aparecer.
		Eventos.suscribir('revelado', ({ actor, como }) => {
			if (!loVe(actor)) return;
			if (como === 'visto') avisar(`You spot ${ conArticulo(actor.nombreComp.nombre) } lurking!`, actor);
			if (como === 'pisado') avisar(`You stumble into ${ conArticulo(actor.nombreComp.nombre) }!`, actor);
		}),
		Eventos.suscribir('rastro', ({ actor }) => {
			if (!loVe(actor)) avisar('Something is following your trail.');
		}),
		Eventos.suscribir('seCura', ({ actor }) => {
			if (loVe(actor)) avisar(`The ${ actor.nombreComp.nombre }'s wounds close.`, actor);
		}),
		Eventos.suscribir('seLevanta', ({ actor }) => {
			if (loVe(actor)) avisar(`The ${ actor.nombreComp.nombre } rises again!`, actor);
		}),
		Eventos.suscribir('cadaverQuemado', ({ tile, cadaver }) => {
			if (veElTile(tile)) avisar(`The ${ cadaver.nombreComp.nombre } burns. It won't rise again.`);
		}),
	];
	return () => {
		dejarDeEscucharHuidas();
		dejarDeEscucharAvisos();
		losDemas.forEach((dejar) => dejar());
	};
}

/** Con el nombre del actor en el color de su actitud (COLC-3 de `specs/archivo/mejoras-de-interfaz.md`). */
function avisar(texto: string, actor?: Entidad, comoSeNombra?: string): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const resalte = resalteDeActor(actor, player);
	agregarMensajeALaConsola(MensajeConsola.resaltado(texto, [resalte && comoSeNombra ? { ...resalte, texto: comoSeNombra } : resalte]));
}

/** `wolves`: el plural de los datos o, sin él, con una ese. */
function enPlural({ nombreComp }: Entidad): string {
	return nombreComp.plural ?? `${ nombreComp.nombre }s`;
}

/** `a giant spider`, `an adder`. */
function conArticulo(nombre: string): string {
	return `${ /^[aeiou]/i.test(nombre) ? 'an' : 'a' } ${ nombre }`;
}

function veElTile(tile: Tile): boolean {
	return !!useStore.getState().player?.visionComp?.tilesVisibles?.has(tile);
}

/** El jugador ve el tile del actor. */
function loVe(actor: Entidad): boolean {
	return !!actor.posicion && veElTile(Mapa.obtenerTile(actor.posicion));
}

/** El jugador está, en su nivel, a la distancia del aviso del actor o menos. */
function loOye(actor: Entidad): boolean {
	const jugador = useStore.getState().player;
	const radio = actor.aiComp?.radioDeAviso;
	if (!radio || !jugador?.posicion || !actor.posicion) return false;
	return distanciaEntre(jugador.posicion, actor.posicion) <= radio;
}
