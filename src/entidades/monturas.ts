import { Direcciones } from '../mapa/Direcciones';
import Mapa from '../mapa/Mapa';
import { distanciaEntre } from '../mapa/Posicion';
import type Tile from '../mapa/Tile';
import type Entidad from './Entidad';
import { CARGA_MAXIMA, MARGEN_DE_PESO, pesoCargado } from './encumbrance';
import { Stats } from './stats/stats';
import { admiteBotes, boteDe, esPeligroso, puedePisar } from './transitabilidad';

/**
 * Las monturas y los carros (spec `specs/archivo/43-monturas-y-carros.md`): quién monta qué, adónde no se puede ir montado o arrastrando un
 * carro y por qué, y cuánto cuesta moverse así. Solo consultas, sin dependencias de `Acciones` ni del `EventManager` (las usan
 * `Avanzar`, los caminos, `accionesPosibles` y el sigilo): lo que cambia el mundo está en `acciones/Montar.ts`.
 */

/** La fuente del modificador de `pesoMaximo` que da la montura mientras se la monta (MONM-2). */
export const FUENTE_MONTURA = 'montura';
/** A cuántos tiles se oyen los pasos de quien va montado o arrastra un carro (MONM-4, CAR-4). */
export const RUIDO_DE_CASCOS = 4;
/** Cuánto más cuesta cada paso arrastrando un carro a pie (CAR-4). */
export const COSTO_DEL_CARRO = 2;
/** Cuánto más cuesta cada paso arrastrando un carro montado: la montura tira mejor que el jugador. */
export const COSTO_DEL_CARRO_MONTADO = 1.25;

const LEJOS = 'It\'s too far away.';
/** Un paso con `cargaMaxima` (el respiradero del salón enano). */
export const CON_ESA_CARGA = 'You can\'t squeeze through with that load.';

/** El nombre de una entidad para los textos: `horse`, `wooden cart`. */
export function nombreDe(entidad: Entidad): string {
	return entidad.nombreComp?.nombre ?? entidad.id;
}

function idInstanciaDe(entidad: Entidad): number | undefined {
	return (entidad as { idInstancia?: number }).idInstancia;
}

/** Si el actor se monta (tiene `montura` en los datos: el caballo, la mula). */
export function esMontura(actor: Entidad | null | undefined): boolean {
	return !!actor?.montura;
}

/** Si la montura es del actor (MONM-1): su `dueño` es el `idInstancia` del actor. */
export function esSuya(montura: Entidad, actor: Entidad): boolean {
	const id = idInstanciaDe(actor);
	return esMontura(montura) && id !== undefined && montura.dueño === id;
}

/** La montura que el actor está montando, o `undefined`. */
export function monturaDe(actor: Entidad): Entidad | undefined {
	return actor.montando;
}

/**
 * Por qué el actor no puede montar al otro (MONM-2), o `undefined`: no se monta, no es suya, está lejos, ya monta o arrastra un
 * carro.
 */
export function motivoParaMontar(actor: Entidad, otro: Entidad): string | undefined {
	if (!esMontura(otro)) return 'You can\'t ride that.';
	if (!esSuya(otro, actor)) return `The ${ nombreDe(otro) } isn't yours.`;
	if (!actor.posicion || !otro.posicion || otro.posicion.cz !== actor.posicion.cz || distanciaEntre(actor.posicion, otro.posicion) !== 1) return LEJOS;
	if (actor.montando) return 'You are already riding.';
	if (actor.arrastrando) return 'Unhitch the cart first.';
	if (boteDe(actor)) return 'Step off the raft first.';
	return undefined;
}

/**
 * El tile donde queda la montura al desmontar (MONM-3): el primero de al lado (en el orden de `Direcciones.TODAS`) libre, que
 * ella pueda pisar y que no sea peligroso para ella. `null` si no hay.
 */
export function lugarParaDesmontar(actor: Entidad): Tile | null {
	const montura = actor.montando;
	if (!montura || !actor.posicion) return null;
	return lugarLibreAlLado(actor, montura);
}

/** El primer tile de al lado del actor (en el orden de `Direcciones.TODAS`) donde puede estar `otro`: libre, que pisa y no lo daña. */
export function lugarLibreAlLado(actor: Entidad, otro: Entidad): Tile | null {
	if (!actor.posicion) return null;
	return Direcciones.TODAS
		.map((direccion) => Mapa.obtenerTile(actor.posicion, direccion))
		.find((tile) => tile.estaLibre(otro) && !esPeligroso(otro, tile)) ?? null;
}

/**
 * Por qué el actor no puede desmontar (MONM-3), o `undefined`: no monta, no hay lugar al lado o no podría con lo que
 * carga, ni con encumbrance (la montura lleva parte de la carga).
 */
export function motivoParaDesmontar(actor: Entidad): string | undefined {
	const montura = actor.montando;
	if (!montura) return 'You aren\'t riding anything.';
	if (!lugarParaDesmontar(actor)) return 'There\'s no room to dismount.';
	const sinMontura = Stats.valor(actor, 'pesoMaximo') - (montura.montura?.carga ?? 0);
	if (pesoCargado(actor) > (CARGA_MAXIMA * sinMontura) + MARGEN_DE_PESO) {
		return `Your ${ nombreDe(montura) } carries part of your load: you couldn't carry it all.`;
	}
	return undefined;
}

/** Por qué el actor no puede usar las escaleras montado o con un carro (MONM-6, CAR-3), o `undefined`. */
export function motivoParaNoUsarEscaleras(actor: Entidad): string | undefined {
	if (actor.montando) return 'You can\'t take the stairs while riding.';
	if (tileDelCarro(actor)) return `You can't take the ${ carroOBote(actor) } on the stairs.`;
	return undefined;
}

/** Por qué el actor no puede andar sigiloso montado o con un carro (MONM-6, CAR-4), o `undefined`. */
export function motivoParaNoAndarSigilosoAsi(actor: Entidad): string | undefined {
	if (actor.montando) return 'You can\'t sneak while riding.';
	if (boteDe(actor)) return 'You can\'t sneak on a raft.';
	if (tileDelCarro(actor)) return `You can't sneak with a ${ carroOBote(actor) }.`;
	return undefined;
}

// --- El carro ---

/** La feature carro del tile (MOND-4) o el bote, que se arrastra por tierra igual (BOT-6 de `specs/archivo/67-pesca-y-botes.md`), o `null`. */
export function carroDe(tile: Tile): Entidad | null {
	return tile.feature?.carro || tile.feature?.bote ? tile.feature : null;
}

/** Cómo se nombra lo que arrastra el actor: `cart` o `raft`. */
function carroOBote(actor: Entidad): string {
	const carro = carroDe(tileDelCarro(actor));
	return carro.bote ? nombreDe(carro) : 'cart';
}

/**
 * El tile del carro que arrastra el actor (CAR-1), si sigue ahí: con un carro, al lado del actor y en el mismo nivel. Si no,
 * `null` (sin cambiar nada: `carroQueArrastra` lo suelta).
 */
export function tileDelCarro(actor: Entidad): Tile | null {
	const donde = actor.arrastrando;
	if (!donde || !actor.posicion || donde.cz !== actor.posicion.cz) return null;
	if (distanciaEntre(actor.posicion, donde) > 1) return null;
	const tile = Mapa.obtenerTile(donde);
	return carroDe(tile) ? tile : null;
}

/**
 * El tile del carro que arrastra el actor, como `tileDelCarro`; si el carro ya no está donde debería (lo separó un hechizo, el
 * debug), lo suelta: el actor queda sin carro (CAR-1).
 */
export function carroQueArrastra(actor: Entidad): Tile | null {
	const tile = tileDelCarro(actor);
	if (!tile && actor.arrastrando) delete actor.arrastrando;
	return tile;
}

/**
 * Por qué el carro no puede ir al tile (CAR-2), o `undefined`: un paso estrecho (`The wooden cart won't fit through the open door.`), un
 * terreno que no se pisa o difícil (`can't go over the shallow water`) o con otra feature (`can't go over the straw bed`). `carro`
 * es el tile del propio carro, al que sí puede ir (el jugador se pone en su lugar y el carro pasa al suyo).
 */
export function motivoParaNoAdmitirCarro(tile: Tile, carro: Entidad, tileDelPropio?: Tile | null): string | undefined {
	const nombre = nombreDe(carro);
	const terreno = tile.terrenoEfectivo;
	if (!terreno) return `The ${ nombre } can't go there.`;
	if (terreno.flags.has('ESTRECHO')) return `The ${ nombre } won't fit through the ${ nombreDe(terreno) }.`;
	// Un bote, además, flota.
	if (carro.bote && admiteBotes(terreno)) return tile.feature && tile !== tileDelPropio ? `The ${ nombre } can't go over the ${ nombreDe(tile.feature) }.` : undefined;
	if (terreno.flags.has('INTRANSITABLE') || (terreno.costoMovimiento ?? 1) > 1) return `The ${ nombre } can't go over the ${ nombreDe(terreno) }.`;
	if (tile.feature && tile !== tileDelPropio) return `The ${ nombre } can't go over the ${ nombreDe(tile.feature) }.`;
	return undefined;
}

/** Si el carro puede ir al tile (CAR-2). */
export function admiteCarro(tile: Tile, carro: Entidad, tileDelPropio?: Tile | null): boolean {
	return !motivoParaNoAdmitirCarro(tile, carro, tileDelPropio);
}

/**
 * Por qué el actor no puede enganchar el carro del tile (CAR-2), o `undefined`: no es un carro, no está al lado, ya arrastra uno
 * o el carro no podría pasar a su tile (`The cart can't follow you from here.`).
 */
export function motivoParaEngancharCarro(actor: Entidad, tile: Tile): string | undefined {
	const carro = carroDe(tile);
	if (!carro) return 'There\'s no cart there.';
	if (!actor.posicion || tile.posicion.cz !== actor.posicion.cz || distanciaEntre(actor.posicion, tile.posicion) !== 1) {
		return distanciaEntre(actor.posicion, tile.posicion) === 0 ? `Step off the ${ carro.bote ? nombreDe(carro) : 'cart' } first.` : LEJOS;
	}
	if (boteDe(actor)) return 'Step off the raft first.';
	if (tileDelCarro(actor)) return `You are already pulling a ${ carroOBote(actor) }.`;
	if (!admiteCarro(Mapa.obtenerTile(actor.posicion), carro)) return `The ${ nombreDe(carro) } can't follow you from here.`;
	return undefined;
}

/** Por qué el actor no puede soltar el carro (CAR-2), o `undefined`: no arrastra ninguno. */
export function motivoParaSoltarCarro(actor: Entidad): string | undefined {
	return tileDelCarro(actor) ? undefined : 'You aren\'t pulling a cart.';
}

// --- Adónde se puede ir y cuánto cuesta ---

/**
 * Por qué el actor no puede entrar al tile con lo que lleva (MONM-5, CAR-3), o `undefined`: montado, el terreno que la montura no
 * pisa o un paso estrecho; con más carga que la `cargaMaxima` del terreno; con un carro, lo que el carro no admite. Lo usan `Avanzar`, los caminos y
 * los motivos de la interfaz.
 */
export function motivoParaNoLlevar(actor: Entidad, tile: Tile): string | undefined {
	// Embarcado, el bote va con él: por el agua y sin pasar por encima de otra feature (BOT-3 de `specs/archivo/67-pesca-y-botes.md`).
	const bote = boteDe(actor);
	if (bote) return admiteBotes(tile.terrenoEfectivo) && !tile.feature ? undefined : `Your ${ nombreDe(bote) } can't go there.`;
	const montura = actor.montando;
	if (montura) {
		if (!puedePisar(montura, tile.terrenoEfectivo)) return `Your ${ nombreDe(montura) } won't go there.`;
		if (tile.terreno?.flags.has('ESTRECHO')) return `You can't ride through the ${ nombreDe(tile.terreno) }.`;
	}
	// Un paso angosto (LPD-1 de `specs/archivo/62-locaciones-por-nivel.md`): con demasiada carga no se pasa.
	const { cargaMaxima } = tile.terreno ?? {};
	if (cargaMaxima !== undefined && pesoCargado(actor) > (cargaMaxima * Stats.valor(actor, 'pesoMaximo')) + MARGEN_DE_PESO) return CON_ESA_CARGA;
	const delCarro = tileDelCarro(actor);
	if (delCarro) return motivoParaNoAdmitirCarro(tile, carroDe(delCarro), delCarro);
	return undefined;
}

/**
 * Por cuánto se multiplica el costo de un paso del actor por lo que lleva (MONM-4, CAR-4): la `velocidad` de su montura y, con un
 * carro, `COSTO_DEL_CARRO` o, montado, `COSTO_DEL_CARRO_MONTADO`. Sin nada, 1.
 */
export function multiplicadorDeMovimiento(actor: Entidad, conCarro = !!tileDelCarro(actor)): number {
	const velocidad = actor.montando?.montura?.velocidad ?? 1;
	if (!conCarro) return velocidad;
	return velocidad * (actor.montando ? COSTO_DEL_CARRO_MONTADO : COSTO_DEL_CARRO);
}

/** Si los pasos del actor suenan a cascos o a ruedas (MONM-4, CAR-4): va montado o arrastra un carro. */
export function haceRuidoDeCascos(actor: Entidad, conCarro = !!tileDelCarro(actor)): boolean {
	return !!actor.montando || conCarro;
}
