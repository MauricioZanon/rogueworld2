import { RADIO_MAXIMO_DE_CALOR } from '../../datos/esquemas/componentes';
import { IdTiempo, temperaturaDelAire, tiempoEn, TIPOS_DE_TIEMPO } from '../../mapa/meteorologia/meteorologia';
import Mapa from '../../mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import { Eventos } from '../../utils/eventos/Eventos';
import { hayLineaDeVision } from '../../utils/FOV/lineaDeVision';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import { Stats } from '../stats/stats';

/**
 * Lo que siente un actor de la temperatura (spec `specs/archivo/clima-y-temperatura.md`, puntos 4 y 5): la sensación térmica (el aire de su
 * tile, su abrigo y el calor de un fuego cercano), que hace crecer las necesidades de frío y de calor (ver `Necesidades`),
 * y mojarse con la lluvia.
 */

/** El efecto de estar mojado (TIEE-4): baja el abrigo. */
export const EFECTO_MOJADO = 'mojado';
/** La necesidad de frío: quien la tiene se moja con la lluvia. */
export const NECESIDAD_DE_FRIO = 'frio';
/** Junto al calor de un fuego, el efecto `mojado` se seca este tanto más rápido (TIEE-4). */
export const SECADO_JUNTO_AL_FUEGO = 4;

/**
 * El calor que le llega al actor del fuego más cercano (TEMP-2), en °C: el de las features con `calor` a su `radio` o menos
 * (Chebyshev) y con línea de visión; entero en su tile y al lado, y cada vez menos hasta el radio.
 */
export function calorCercano(actor: Entidad): number {
	if (!actor.posicion) return 0;
	const centro = obtenerGlobal(actor.posicion);
	let mayor = 0;
	for (let dx = -RADIO_MAXIMO_DE_CALOR; dx <= RADIO_MAXIMO_DE_CALOR; dx++) {
		for (let dy = -RADIO_MAXIMO_DE_CALOR; dy <= RADIO_MAXIMO_DE_CALOR; dy++) {
			const tile = Mapa.obtenerTile(obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z }));
			const calor = tile.feature?.calor;
			if (!calor) continue;
			const distancia = Math.max(Math.abs(dx), Math.abs(dy));
			if (distancia > calor.radio) continue;
			const grados = distancia <= 1 ? calor.grados : calor.grados * (1 - ((distancia - 1) / calor.radio));
			if (grados > mayor && (distancia <= 1 || hayLineaDeVision(actor.posicion, tile.posicion))) mayor = grados;
		}
	}
	return mayor;
}

/** Las partes de la sensación térmica del actor (TEMP-3), para explicarla. */
export type PartesDeLaSensacion = { aire: number, abrigo: number, fuego: number };

export function partesDeLaSensacion(actor: Entidad): PartesDeLaSensacion {
	return {
		aire: actor.posicion ? temperaturaDelAire(actor.posicion) : 0,
		abrigo: Stats.valor(actor, 'abrigo'),
		fuego: calorCercano(actor),
	};
}

/** La sensación térmica del actor (TEMP-3), en °C: el aire de su tile más su abrigo y el calor cercano. */
export function sensacionTermica(actor: Entidad): number {
	const { aire, abrigo, fuego } = partesDeLaSensacion(actor);
	return aire + abrigo + fuego;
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
 * necesidades. A quien siente el frío, la lluvia lo moja (renueva `mojado`) y el calor de un fuego lo seca más rápido. Si
 * es el jugador y cambió el tiempo donde está, emite `cambioDelTiempo`.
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
	if (actor.flags.has('JUGADOR')) avisarDelTiempo(actor, tiempo);
}

/** Junto al calor de un fuego, el efecto `mojado` pierde `SECADO_JUNTO_AL_FUEGO − 1` veces más tiempo (el resto lo gasta `Efectos`). */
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
