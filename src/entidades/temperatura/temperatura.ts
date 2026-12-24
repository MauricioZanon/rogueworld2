import { RADIO_MAXIMO_DE_CALOR } from '../../datos/esquemas/componentes';
import { estaTechado, habitacionDe } from '../../mapa/habitaciones';
import { IdTiempo, temperaturaDelAire, tiempoDelCieloEn, tiempoEn, TIPOS_DE_TIEMPO } from '../../mapa/meteorologia/meteorologia';
import Mapa from '../../mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import { Eventos } from '../../utils/eventos/Eventos';
import { hayLineaDeVision } from '../../utils/FOV/lineaDeVision';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import { Stats } from '../stats/stats';

/**
 * Lo que siente un actor de la temperatura (spec `specs/archivo/31-clima-y-temperatura.md`, puntos 4 y 5): la sensación térmica (el aire de su
 * tile, su abrigo y el calor de un fuego cercano), que hace crecer las necesidades de frío y de calor (ver `Necesidades`),
 * y mojarse con la lluvia.
 */

/** El efecto de estar mojado (TIEE-4): baja el abrigo. */
export const EFECTO_MOJADO = 'wet';
/** La necesidad de frío: quien la tiene se moja con la lluvia. */
export const NECESIDAD_DE_FRIO = 'cold';
/** Junto al calor de un fuego, el efecto `wet` se seca este tanto más rápido (TIEE-4). */
export const SECADO_JUNTO_AL_FUEGO = 4;

/** Cuánto más abrigado se está bajo un techo de la superficie, en °C (TCH-5 de `specs/archivo/56-refugio-y-base.md`): bajo tierra, el aire ya es el de ahí. */
export const ABRIGO_BAJO_TECHO = 3;

/**
 * El calor que le llega al actor (TEMP-2), en °C: el de la feature o el terreno (el magma) con `calor` más cercano a su `radio` o menos (Chebyshev) y con línea de visión,
 * entero en su tile y al lado, y cada vez menos hasta el radio. En una habitación cerrada, si es más, el de todas las de la habitación, sumado
 * y esté donde esté (TCH-6 de `specs/archivo/56-refugio-y-base.md`).
 */
export function calorCercano(actor: Entidad): number {
	if (!actor.posicion) return 0;
	const centro = obtenerGlobal(actor.posicion);
	let mayor = calorDeLaHabitacion(actor);
	for (let dx = -RADIO_MAXIMO_DE_CALOR; dx <= RADIO_MAXIMO_DE_CALOR; dx++) {
		for (let dy = -RADIO_MAXIMO_DE_CALOR; dy <= RADIO_MAXIMO_DE_CALOR; dy++) {
			const tile = Mapa.obtenerTile(obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z }));
			const calor = tile.feature?.calor ?? tile.terreno?.calor;
			if (!calor) continue;
			const distancia = Math.max(Math.abs(dx), Math.abs(dy));
			if (distancia > calor.radio) continue;
			const grados = distancia <= 1 ? calor.grados : calor.grados * (1 - ((distancia - 1) / calor.radio));
			if (grados > mayor && (distancia <= 1 || hayLineaDeVision(actor.posicion, tile.posicion))) mayor = grados;
		}
	}
	return mayor;
}

/** El calor de todas las features de la habitación cerrada en que está el actor, sumado; si no está en una, 0. */
export function calorDeLaHabitacion(actor: Entidad): number {
	if (!actor.posicion) return 0;
	const habitacion = habitacionDe(Mapa.obtenerTile(actor.posicion));
	if (!habitacion?.cerrada) return 0;
	let grados = 0;
	habitacion.tiles.forEach(({ feature }) => {
		grados += feature?.calor?.grados ?? 0;
	});
	return grados;
}

/** Las partes de la sensación térmica del actor (TEMP-3), para explicarla. `techo`: `ABRIGO_BAJO_TECHO` o 0. */
export type PartesDeLaSensacion = { aire: number, abrigo: number, techo: number, fuego: number };

export function partesDeLaSensacion(actor: Entidad): PartesDeLaSensacion {
	return {
		aire: actor.posicion ? temperaturaDelAire(actor.posicion) : 0,
		abrigo: Stats.valor(actor, 'abrigo'),
		techo: actor.posicion?.cz === 0 && estaTechado(Mapa.obtenerTile(actor.posicion)) ? ABRIGO_BAJO_TECHO : 0,
		fuego: calorCercano(actor),
	};
}

/** La sensación térmica del actor (TEMP-3), en °C: el aire de su tile más su abrigo, el del techo y el calor cercano. */
export function sensacionTermica(actor: Entidad): number {
	const { aire, abrigo, techo, fuego } = partesDeLaSensacion(actor);
	return aire + abrigo + techo + fuego;
}

/** Si el actor siente el frío (tiene la necesidad): solo a esos los moja la lluvia. */
function sienteElFrio(actor: Entidad): boolean {
	return actor.necesidades?.includes(NECESIDAD_DE_FRIO) ?? false;
}

/** El tiempo que vio el jugador la última vez (TIEE-5). No se guarda: después de cargar, la primera vez no avisa. */
let ultimoDelJugador: { actor: Entidad, tiempo: IdTiempo | null } | null = null;

/** Olvida el último tiempo que vio el jugador: para empezar o cargar una partida. */
export function reiniciarTiempoDelJugador(): void {
	ultimoDelJugador = null;
}

/**
 * Hace pasar `milisegundos` para lo que el tiempo le hace al actor (TIEE-4, TIEE-5); lo llama `reprogramar` después de las
 * necesidades. A quien siente el frío, la lluvia lo moja (renueva `wet`) y el calor de un fuego lo seca más rápido. Si
 * es el jugador y cambió el tiempo donde está, emite `cambioDelTiempo`: el del cielo, que se oye también bajo un techo.
 */
export function avanzarTemperatura(actor: Entidad, milisegundos: number): void {
	if (!actor.posicion) return;
	const tiempo = tiempoEn(actor.posicion);
	if (sienteElFrio(actor)) {
		if (tiempo && TIPOS_DE_TIEMPO[tiempo].moja) {
			Efectos.aplicar(actor, EFECTO_MOJADO);
		} else {
			secar(actor, milisegundos);
		}
	}
	if (actor.flags.has('JUGADOR')) avisarDelTiempo(actor, tiempoDelCieloEn(actor.posicion));
}

/** Junto al calor de un fuego, el efecto `wet` pierde `SECADO_JUNTO_AL_FUEGO − 1` veces más tiempo (el resto lo gasta `Efectos`). */
function secar(actor: Entidad, milisegundos: number): void {
	const mojado = Efectos.activos(actor).find(({ id }) => id === EFECTO_MOJADO);
	if (!mojado || mojado.restante === undefined || calorCercano(actor) <= 0) return;
	mojado.restante -= milisegundos * (SECADO_JUNTO_AL_FUEGO - 1);
	if (mojado.restante <= 0) Efectos.quitar(actor, EFECTO_MOJADO);
}

function avisarDelTiempo(jugador: Entidad, tiempo: IdTiempo | null): void {
	const anterior = ultimoDelJugador?.actor === jugador ? ultimoDelJugador.tiempo : undefined;
	ultimoDelJugador = { actor: jugador, tiempo };
	if (anterior && tiempo && anterior !== tiempo) {
		Eventos.emitir('cambioDelTiempo', { actor: jugador, anterior, actual: tiempo });
	}
}
