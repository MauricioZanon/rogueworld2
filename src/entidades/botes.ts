import Mapa from '../mapa/Mapa';
import { Direcciones } from '../mapa/Direcciones';
import { distanciaEntre } from '../mapa/Posicion';
import type Tile from '../mapa/Tile';
import type Entidad from './Entidad';
import { esMontura, nombreDe, tileDelCarro } from './monturas';
import { claseDe, seguidoresDe } from './registroDeSeguidores';
import { boteDe, esPeligroso, pisaAPie } from './transitabilidad';

/**
 * Los botes (spec `specs/archivo/67-pesca-y-botes.md`, punto 4): una feature con `bote` que se mueve con quien va en ella. Embarcado,
 * `actor.navegando` es la posición del bote, que es la suya. Solo consultas, sin dependencias de `Acciones` ni del `EventManager`: lo que
 * cambia el mundo está en `acciones/Navegar.ts`; por dónde va, en `transitabilidad.ts` y `monturas.ts`.
 */

export { boteDe };

const LEJOS = 'It\'s too far away.';
const NO_AHI = 'You can\'t step off there.';

/** Por qué el actor no puede subir al bote del tile (BOT-2), o `undefined`: en el suyo o al lado, flotando y sin nadie. */
export function motivoParaNoEmbarcar(actor: Entidad, tile: Tile): string | undefined {
	const bote = tile.feature?.bote ? tile.feature : undefined;
	if (!bote) return 'There\'s nothing to board there.';
	const nombre = nombreDe(bote);
	if (boteDe(actor)) return 'You are already on board.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return LEJOS;
	if (actor.montando) return 'Dismount first.';
	if (tile.actor && tile.actor !== actor) return `The ${ nombreDe(tile.actor) } is in the way.`;
	const terreno = tile.terrenoEfectivo;
	if (terreno.flags.has('HIELO')) return `The ${ nombre } is stuck in the ice.`;
	if (!terreno.flags.has('AGUA')) return `The ${ nombre } has to be in the water.`;
	const arrastra = tileDelCarro(actor);
	return arrastra && arrastra !== tile ? 'Let go of what you are pulling first.' : undefined;
}

/**
 * El seguidor que sube con el actor (BOT-5), o `undefined`: el primero de los que tiene al lado con la orden `seguir`, una persona o un animal
 * que no se monta.
 */
export function pasajeroPara(actor: Entidad, bote: Entidad): Entidad | undefined {
	if (!bote.bote?.pasajeros) return undefined;
	return seguidoresDe(actor).find((seguidor) => (
		seguidor.seguidor?.orden === 'seguir' && !esMontura(seguidor) && ['persona', 'animal'].includes(claseDe(seguidor))
			&& !!seguidor.posicion && distanciaEntre(actor.posicion, seguidor.posicion) === 1
	));
}

/** Dónde baja el pasajero cuando el actor baja en `tile`: el primero libre al lado, o `null`. */
export function lugarParaElPasajero(actor: Entidad, tile: Tile): Tile | null {
	const { pasajero } = actor;
	if (!pasajero) return null;
	return Direcciones.TODAS
		.map((direccion) => Mapa.obtenerTile(tile.posicion, direccion))
		.find((otro) => otro.estaLibre(pasajero) && !esPeligroso(pasajero, otro)) ?? null;
}

/** Por qué el actor no puede bajar en ese tile (BOT-2), o `undefined`: uno de al lado donde haga pie, libre y que no lo dañe. */
export function motivoParaNoDesembarcar(actor: Entidad, tile: Tile): string | undefined {
	if (!boteDe(actor)) return 'You aren\'t on a raft.';
	if (distanciaEntre(actor.posicion, tile.posicion) !== 1) return LEJOS;
	if (tile.actorVisible) return `The ${ nombreDe(tile.actorVisible) } is in the way.`;
	const terreno = tile.terrenoEfectivo;
	const seHunde = terreno.flags.has('AGUA') && terreno.flags.has('INTRANSITABLE');
	if (tile.actor || seHunde || !pisaAPie(actor, terreno)) return NO_AHI;
	if (tile.quema()) return 'It\'s burning there.';
	if (actor.pasajero && !lugarParaElPasajero(actor, tile)) return `There's no room there for your ${ nombreDe(actor.pasajero) }.`;
	return undefined;
}

/** El primer tile de al lado donde el actor puede bajar, antes en tierra (o hielo) que en el agua, o `null`. */
export function lugarParaDesembarcar(actor: Entidad): Tile | null {
	const lugares = Direcciones.TODAS
		.map((direccion) => Mapa.obtenerTile(actor.posicion, direccion))
		.filter((tile) => !motivoParaNoDesembarcar(actor, tile));
	return lugares.find(({ terrenoEfectivo }) => !terrenoEfectivo.flags.has('AGUA')) ?? lugares[0] ?? null;
}
