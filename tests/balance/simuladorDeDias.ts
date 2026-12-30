import type Actor from '../../src/entidades/Actor';
import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import { DEFINICION_DEL_PERSONAJE, eleccionDelPersonaje } from '../../src/entidades/creacion/creacion';
import { estadoDeParte, partesDe } from '../../src/entidades/cuerpo';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { crearMundoInicial } from '../../src/mapa/builder/WorldBuilder';
import { DIA_INICIAL, DIAS_POR_ESTACION, diaDeJuego, Estacion, ESTACIONES, fechaDelJuego, MS_POR_DIA_DE_JUEGO, textoDeLaFecha } from '../../src/utils/tiempo/calendario';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { jugadorDePerfil, Perfil } from './perfiles';
import SupervivienteAI, { fraccionDeVida, HAMBRE_POR_DIA, PoliticaDeSupervivencia } from './SupervivienteAI';

/**
 * El simulador de días (BSV-1 a BSV-3 de `specs/archivo/65-balance-de-supervivencia.md`): una partida nueva que juega el bot superviviente
 * (`SupervivienteAI`), con el juego de verdad (el `EventManager` y sus pasos grandes, el mundo, la fauna, el clima), y un registro de cómo le fue
 * cada día. Todo el azar sale de la semilla: la misma da el mismo registro.
 */

/** Cuándo empieza la partida: un día de una estación del primer año, desde el 15 de la primavera. */
export type FechaDeInicio = { estacion: Estacion, dia: number };

export type OpcionesDeDias = {
	semilla: string | number,
	/** Cuántos días se juegan, si no se muere antes. */
	dias: number,
	politica?: PoliticaDeSupervivencia,
	/** Si bebe del pozo de la aldea del inicio (por defecto, sí). El que no, bebe de los lagos, sin hervir. */
	pozo?: boolean,
	/** El personaje armado (`personajes.json`). Por defecto, el soldado. */
	personaje?: string,
	/** En lugar del personaje: lo que lleva y lo que sabe a esa altura un jugador que juega bien (`perfiles.json`), para las partidas que no empiezan el primer día. */
	perfil?: number | Perfil,
	/** Por defecto, la de siempre: el 15 de la primavera, a mediodía. */
	inicio?: FechaDeInicio,
	/** Deja de simular al terminar un día si ya se sabe lo que se quería saber. */
	hasta?: (registro: RegistroDeDias) => boolean,
};

/** Cómo le fue un día. */
export type RegistroDelDia = {
	/** Desde 1. */
	dia: number,
	fecha: string,
	/** La menor fracción de la vida que tuvo. */
	vida: number,
	/** El peor umbral de cada necesidad: 0 ninguno, 1 (`hungry`), 2 (`very hungry`), 3 (`starving`). */
	necesidades: Record<string, number>,
	/** Las partes del cuerpo que terminaron el día lastimadas o peor. */
	partes: string[],
	/** Los días de comida que tiene, encima y en la despensa, al terminar. */
	comida: number,
	/** Estuvo enfermo por el agua o por lo que comió. */
	enfermo: boolean,
	comio: number,
	bebio: number,
	durmio: number,
	hizo: string[],
	pasos: number,
};

export type RegistroDeDias = { dias: RegistroDelDia[], vivo: boolean, causa?: string };

/**
 * El soldado que ya vivió la primavera y el verano en la pradera: sus herramientas, ropa de cuero, un arco para cazar, con qué curarse y lo que
 * aprendió haciéndolo. Es con quien empiezan las partidas del invierno, que miden la comida y el frío, no el primer día.
 */
export const VETERANO_DEL_VERANO: Perfil = {
	nivel: 2,
	descripcion: 'The soldier after a spring and a summer in the meadow.',
	personaje: 'soldier',
	// Lo que pelea y aguanta el perfil de nivel 4 (`about a month in`), sin su cota ni su escudo: con eso no se caza.
	atributos: { STR: 3, CON: 3 },
	skills: { long_blades: 4, dodge: 4, bows: 3, throwing: 2, stealth: 2, herbalism: 2, woodworking: 2, cooking: 2, gathering: 3 },
	equipo: { manoPrincipal: 'long_sword', cabeza: 'leather_cap', brazos: 'leather_bracers', piernas: 'leather_trousers', pies: 'leather_boots' },
	inventario: [
		'stone_knife', 'axe', 'stone_hammer', 'short_bow', { id: 'arrow', cantidad: 30 }, { id: 'bandage', cantidad: 6 }, { id: 'healing_herb', cantidad: 3 }, { id: 'sprig_of_yarrow', cantidad: 3 }, 'splint',
	],
};

const ENFERMEDADES = ['stomach_sick', 'sick'];
/** Los pasos de una actividad por llamada a `avanzar`: los de una entera, casi siempre. */
const PASOS_DE_ACTIVIDAD = 200;
/** Las veces seguidas que el bot puede decidir sin que pase el tiempo. */
const MAXIMO_SIN_AVANZAR = 5;

/** El momento del reloj del principio de esa fecha, a mediodía (la hora en que empiezan las partidas). */
export function momentoDe({ estacion, dia }: FechaDeInicio): number {
	const dias = (ESTACIONES.indexOf(estacion) * DIAS_POR_ESTACION) + (dia - 1) - DIA_INICIAL;
	if (dias < 0) throw new Error(`La partida empieza después del ${ dia } de ${ estacion }`);
	return dias * MS_POR_DIA_DE_JUEGO;
}

/** Una partida nueva con ese personaje en esa fecha: lo mismo que `comenzarNuevaPartida`, con el reloj puesto antes de crear el mundo. */
export function empezarPartida(semilla: string | number, personaje: string, inicio?: FechaDeInicio, perfil?: number | Perfil): Actor {
	RNG.setSemilla(semilla);
	reiniciarEstadoDePartida();
	if (inicio) Tiempo.fijarTranscurrido(momentoDe(inicio));
	const { raza, traits, atributos, trasfondo } = eleccionDelPersonaje(personaje, () => 0);
	const jugador = perfil === undefined ? EntidadFactory.crearEntidad(DEFINICION_DEL_PERSONAJE, { raza, traits, atributos, trasfondo }) as Actor : jugadorDePerfil(perfil);
	crearMundoInicial(jugador);
	return jugador;
}

/** Juega esos días y devuelve el registro: hasta el último día o hasta que se muere. */
export function simularDias(opciones: OpcionesDeDias): RegistroDeDias {
	const jugador = empezarPartida(opciones.semilla, opciones.personaje ?? 'soldier', opciones.inicio, opciones.perfil);
	const bot = new SupervivienteAI(opciones.politica, { pozo: opciones.pozo ?? true });
	const registro: RegistroDeDias = { dias: [], vivo: true };
	let hoy = diaNuevo(1);
	const primero = diaDeJuego();
	const dejarDeOir = [
		Eventos.suscribir('muerte', ({ objetivo, atacante, causa }) => {
			if (objetivo === jugador) registro.causa = causa ?? atacante?.id;
		}),
		Eventos.suscribir('usar', ({ actor, item }) => {
			if (actor !== jugador) return;
			if (item.usoComp?.alivia?.hunger) hoy.comio++;
			if (item.usoComp?.verbo === 'beber') hoy.bebio++;
		}),
		Eventos.suscribir('craftear', ({ actor, receta }) => {
			if (actor === jugador) hoy.hizo.push(receta.id);
		}),
		Eventos.suscribir('actividadTerminada', ({ actor, actividad }) => {
			if (actor === jugador && actividad.id === 'dormir') hoy.durmio++;
			if (actor === jugador && actividad.id === 'beber') hoy.bebio++;
		}),
	];
	let sinAvanzar = 0;
	let antes = Tiempo.obtenerTranscurrido();
	while (registro.dias.length < opciones.dias) {
		EventManager.avanzar({ pasosDeActividad: PASOS_DE_ACTIVIDAD });
		anotar(hoy, jugador);
		const dia = diaDeJuego() - primero + 1;
		if (dia !== hoy.dia || EventManager.partidaTerminada()) {
			hoy.comida = Math.round((bot.comida(jugador) / HAMBRE_POR_DIA) * 10) / 10;
			hoy.partes = partesDe(jugador).filter(({ id }) => estadoDeParte(jugador, id) !== 'sana').map(({ id }) => id);
			hoy.pasos = bot.pasosDeHoy;
			registro.dias.push(hoy);
			hoy = diaNuevo(dia);
			if (EventManager.partidaTerminada()) {
				registro.vivo = false;
				break;
			}
			if (opciones.hasta?.(registro)) break;
		}
		if (Actividades.enCurso(jugador)) {
			bot.mirar(jugador);
			continue;
		}
		sinAvanzar = Tiempo.obtenerTranscurrido() === antes ? sinAvanzar + 1 : 0;
		antes = Tiempo.obtenerTranscurrido();
		// Lo que empieza se le interrumpe enseguida (algo lo apura): deja pasar un turno.
		const insiste = sinAvanzar > MAXIMO_SIN_AVANZAR;
		EventManager.accionDelJugador((actor) => (insiste ? Acciones.esperar(actor) : bot.actuar(actor)));
	}
	dejarDeOir.forEach((dejar) => dejar());
	return registro;
}

function diaNuevo(dia: number): RegistroDelDia {
	return {
		dia, fecha: textoDeLaFecha(fechaDelJuego()), vida: 1, necesidades: {}, partes: [], comida: 0, enfermo: false, comio: 0, bebio: 0, durmio: 0, hizo: [], pasos: 0,
	};
}

/** Anota lo peor del momento en el registro del día. */
function anotar(hoy: RegistroDelDia, jugador: Actor): void {
	hoy.vida = Math.min(hoy.vida, Math.round(fraccionDeVida(jugador) * 100) / 100);
	Necesidades.de(jugador).forEach(({ id }) => {
		hoy.necesidades[id] = Math.max(hoy.necesidades[id] ?? 0, Necesidades.nivel(jugador, id));
	});
	hoy.enfermo ||= ENFERMEDADES.some((id) => Efectos.tiene(jugador, id));
}
