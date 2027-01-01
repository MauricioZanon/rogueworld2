import { DatosDesarmar } from '../../datos/esquemas/componentes';
import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import RNG from '../../utils/RNG/RNG';
import Definiciones from '../Definiciones';
import { gastar } from '../desgaste';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { herramientaPara, motivoSinHerramienta, tiempoConHerramienta } from '../herramientas';
import { Obtenido, entregar } from '../recoleccion';
import { boteDe } from '../transitabilidad';

/**
 * Desarmar (spec `specs/archivo/23-construccion-y-muebles.md`, punto 3): un terreno o una feature con `desarmar` (un muro, una puerta, un
 * mueble) se desarma en el propio tile o en uno al lado, con la herramienta que pide: queda en lo que dicen los datos y
 * devuelve parte de los materiales. El tiempo lo pasa la actividad `desarmar` (`actividades/desarmar.ts`).
 */

/** De qué parte del tile es lo que se desarma. */
export type ParteDesarmable = 'feature' | 'terreno';

/** Lo que se desarma de un tile: de qué parte es, su definición y sus datos. */
export type Desarmable = { parte: ParteDesarmable; definicion: Entidad; desarmar: DatosDesarmar };

const MS_POR_SEGUNDO = 1000;
export const NADA_QUE_DESARMAR = 'There\'s nothing to take apart there.';
const LEJOS = 'It\'s too far away.';

/** Lo que se desarma del tile (DES-1): su feature, si se desarma; si no, su terreno; si nada, `null`. */
export function desarmableDe(tile: Tile): Desarmable | null {
	for (const parte of ['feature', 'terreno'] as const) {
		const definicion = tile[parte];
		if (definicion?.desarmar) return { parte, definicion, desarmar: definicion.desarmar };
	}
	return null;
}

/** `wooden wall`: el nombre de lo que se desarma; el de un piso techado, `roof` (TCH-3 de `specs/archivo/56-refugio-y-base.md`). */
export function nombreDelDesarmable(id: string): string {
	const { desarmar, nombreComp } = Definiciones.obtener(id);
	return desarmar?.nombre ?? nombreComp?.nombre ?? id;
}

/**
 * Por qué el actor no puede desarmar lo del tile (DES-1), o `undefined` si puede: tiene que estar en el tile o al lado,
 * el tile tiene que tener algo que se desarme sin otro actor encima, y el actor tiene que llevar la herramienta.
 */
export function motivoParaNoDesarmar(actor: Entidad, tile: Tile): string | undefined {
	return motivoPara(actor, tile, desarmableDe(tile));
}

/**
 * Por qué no puede seguir desarmando esa parte del tile (la actividad, al empezar, retomar o en cada paso): además de
 * los motivos de `motivoParaNoDesarmar`, que siga ahí lo mismo (`The straw bed is gone.`).
 */
export function motivoParaSeguirDesarmando(actor: Entidad, tile: Tile, parte: ParteDesarmable, recurso: string): string | undefined {
	const definicion = tile[parte];
	if (definicion?.id !== recurso || !definicion.desarmar) return `The ${ nombreDelDesarmable(recurso) } is gone.`;
	return motivoPara(actor, tile, { parte, definicion, desarmar: definicion.desarmar });
}

function motivoPara(actor: Entidad, tile: Tile, desarmable: Desarmable | null): string | undefined {
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return LEJOS;
	if (!desarmable) return NADA_QUE_DESARMAR;
	if (tile.actor && tile.actor !== actor) return `The ${ tile.actor.nombreComp?.nombre ?? tile.actor.id } is in the way.`;
	const { definicion } = desarmable;
	const nombre = definicion.nombreComp?.nombre ?? definicion.id;
	if (definicion.bote && boteDe(actor) && tile.actor === actor) return `Step off the ${ nombre } first.`;
	// Lo del agua, helada, no se saca (NAS-3 de `specs/archivo/67-pesca-y-botes.md`).
	if ((definicion.bote || definicion.nasa) && tile.terrenoEfectivo.flags.has('HIELO')) return `The ${ nombre } is stuck in the ice.`;
	const { herramienta } = desarmable.desarmar;
	return herramienta ? motivoSinHerramienta(actor, herramienta.cualidad, herramienta.nivel) : undefined;
}

/**
 * Cuánto tarda el actor en desarmarlo, en ms (DES-2): el `tiempo` de los datos por el nivel pedido sobre el de su mejor
 * herramienta (con un martillo de hierro, la mitad que con uno de piedra).
 */
export function duracionDeDesarmar(actor: Entidad, desarmar: DatosDesarmar): number {
	const { herramienta, tiempo } = desarmar;
	return Math.round(tiempo * MS_POR_SEGUNDO * tiempoConHerramienta(actor, herramienta));
}

/**
 * Termina de desarmar esa parte del tile (DES-3): la transforma (el terreno, en `queda` o en su `pisoEquivalente`; la
 * feature, en `queda` o en nada), recalcula el FOV del jugador si la ve, le da al actor lo que devuelve (lo que no entra
 * queda en su tile) y emite `desarmar`. No mira los motivos: eso lo hace la actividad.
 */
export function completarDesarmar(actor: Entidad, tile: Tile, parte: ParteDesarmable): Obtenido {
	const definicion = tile[parte];
	const { desarmar } = definicion;
	if (parte === 'terreno') {
		tile.terreno = EntidadFactory.obtenerDefinicion((desarmar.queda ?? definicion.pisoEquivalente) as IdEntidad);
	} else {
		tile.feature = desarmar.queda ? EntidadFactory.obtenerDefinicion(desarmar.queda as IdEntidad) : null;
	}
	// Un muro desarmado deja ver lo de atrás, y la memoria tiene que recordar el tile como quedó.
	refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
	// La que usó, antes de recibir nada (DUD-3 de `specs/archivo/54-desgaste-y-reparacion.md`).
	const { herramienta } = desarmar;
	const usada = herramienta && herramientaPara(actor, herramienta.cualidad, herramienta.nivel);
	// Un rango se tira con el `RNG`, como en la recolección; una cantidad fija no consume números.
	const obtenido = entregar(actor, desarmar.da.map(({ id, cantidad }) => (
		EntidadFactory.crearItem(id as IdEntidad, typeof cantidad === 'object' ? RNG.getRandomEntre(cantidad.min, cantidad.max) : cantidad ?? 1)
	)));
	Eventos.emitir('desarmar', { actor, tile, definicion, ...obtenido });
	if (usada) gastar(usada, actor);
	return obtenido;
}
