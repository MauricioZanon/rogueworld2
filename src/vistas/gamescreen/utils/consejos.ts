import { acecha } from '../../../entidades/AI-states/manada';
import { leDuele } from '../../../entidades/dolor';
import { estadoDeDesgaste } from '../../../entidades/durabilidad';
import { IDS_EFECTOS } from '../../../entidades/efectos/RegistroDeEfectos';
import type Entidad from '../../../entidades/Entidad';
import { itemsEquipados } from '../../../entidades/equipo';
import { sonEnemigos } from '../../../entidades/Facciones';
import { nivelDeEncumbrance } from '../../../entidades/inventario';
import type Item from '../../../entidades/Item';
import { cañaDe } from '../../../entidades/pesca';
import { ganadoDe } from '../../../entidades/registroDeSeguidores';
import { EFECTO_AGITADO } from '../../../entidades/stamina';
import { Stats } from '../../../entidades/stats/stats';
import { esMuro } from '../../../mapa/habitaciones';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { EventosDeJuego, Eventos, TipoEvento } from '../../../utils/eventos/Eventos';
import { Opciones } from '../../../utils/opciones/Opciones';
import { estacionEn, momentoDelDia } from '../../../utils/tiempo/calendario';
import { IDS_COMANDOS, IdComando, teclaVisible } from '../controllers/teclas';
import { IdConsejo } from './idsDeConsejos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Los consejos de primera vez (spec `specs/archivo/25-ayuda-en-el-juego.md`, sección 4): la primera vez que pasa algo, un mensaje corto
 * en la consola dice qué hacer y con qué tecla. Son del jugador, no del personaje: los vistos se guardan en las opciones,
 * así que una partida nueva no los repite. No pausan el juego ni cambian la partida: no usan el `RNG` ni tocan el mundo.
 */

/** Lo que se sabe al empezar un turno del jugador, para las condiciones. */
type ContextoDelTurno = { momento: string; momentoAnterior: string | null };

/** Se dispara con un evento del bus, si sus datos cumplen la condición. */
type DisparadorDeEvento = { [T in TipoEvento]: { evento: T; cuando: (datos: EventosDeJuego[T]) => boolean } }[TipoEvento];

/** Se dispara si se cumple, al empezar un turno del jugador. */
type DisparadorDeCondicion = { condicion: (jugador: Entidad, contexto: ContextoDelTurno) => boolean };

/** Se dispara al empezar una partida nueva (no al cargar una). */
type DisparadorDePartidaNueva = { partidaNueva: true };

export type Consejo = {
	id: IdConsejo;
	/** Con los comandos entre llaves (`{comer}`): `textoDelConsejo` pone sus teclas en uso. */
	texto: string;
	disparador: DisparadorDeEvento | DisparadorDeCondicion | DisparadorDePartidaNueva;
};

function delJugador(actor: Entidad): boolean {
	return actor.flags.has('JUGADOR');
}

function alEvento<T extends TipoEvento>(evento: T, cuando: (datos: EventosDeJuego[T]) => boolean): DisparadorDeEvento {
	return { evento, cuando } as DisparadorDeEvento;
}

/** Cuando empeora esa necesidad del jugador (pasa a un umbral peor). */
function alEmpeorar(necesidad: string): DisparadorDeEvento {
	return alEvento('necesidad', ({ actor, necesidad: datos, empeoro, umbral }) => delJugador(actor) && datos.id === necesidad && empeoro && !!umbral);
}

/** Los actores que el jugador ve, salvo él. */
function actoresALaVista(jugador: Entidad): Entidad[] {
	const actores: Entidad[] = [];
	jugador.visionComp?.tilesVisibles?.forEach((tile) => {
		if (tile.actorVisible && tile.actorVisible !== jugador) actores.push(tile.actorVisible);
	});
	return actores;
}

/** Lo que se ahúma, se seca o se sala. */
const CARNES: ReadonlySet<string> = new Set(['chunk_of_raw_meat', 'chunk_of_raw_fish']);
/** Está por pudrirse cuando le queda menos de esta parte de lo que dura. */
const POR_PUDRIRSE = 0.25;

/** Si es carne cruda a la que le queda poco. Lee lo contado hasta la última revisión: los consejos no tocan la partida. */
function carnePorPudrirse(item: Item): boolean {
	if (!CARNES.has(item.id) || item.perecedero === undefined) return false;
	const queda = item.perecedero - item.podredumbre;
	return queda > 0 && queda <= item.perecedero * POR_PUDRIRSE;
}

function esDeNoche(momento: string | null): boolean {
	return momento === 'Dusk' || momento === 'Night';
}

/** Los consejos (CONS-2), en el orden de `IDS_CONSEJOS`: el de la ayuda. */
export const CONSEJOS: readonly Consejo[] = [
	{
		id: 'bienvenida',
		texto: 'Tip: press {acciones} to see what you can do here, or {ayuda} for every key. Right-click anything for its options.',
		disparador: { partidaNueva: true },
	},
	{
		id: 'primer_item',
		texto: 'Tip: your things are in the inventory ({inventario}). Select one to see what it does.',
		disparador: alEvento('recoger', ({ actor }) => delJugador(actor)),
	},
	{
		id: 'enemigo',
		texto: 'Tip: hostile creatures will attack you. Hover over one to see how dangerous it looks; move into it to fight.',
		disparador: { condicion: (jugador) => actoresALaVista(jugador).some((actor) => sonEnemigos(actor, jugador)) },
	},
	{
		id: 'aldeano',
		texto: 'Tip: move into a villager or right-click them to talk, trade or learn.',
		disparador: { condicion: (jugador) => actoresALaVista(jugador).some((actor) => !!actor.saludos && !sonEnemigos(actor, jugador)) },
	},
	{
		id: 'hambre',
		texto: 'Tip: you\'re getting hungry. Eat with {comer}; berries grow on bushes ({recolectar}), and meat can be roasted at a campfire.',
		disparador: alEmpeorar('hunger'),
	},
	{
		id: 'sed',
		texto: 'Tip: you\'re thirsty. Drink from water next to you with {beber}.',
		disparador: alEmpeorar('thirst'),
	},
	{
		id: 'cansancio',
		texto: 'Tip: you\'re tired. Sleep with {dormir}, in a bed if you can, away from enemies.',
		disparador: alEmpeorar('fatigue'),
	},
	{
		id: 'frio',
		texto: 'Tip: you\'re cold. Wear warm clothes, stand near a fire or get indoors.',
		disparador: alEmpeorar('cold'),
	},
	{
		id: 'calor',
		texto: 'Tip: you\'re too hot. Take off heavy clothes, find shade or drink more.',
		disparador: alEmpeorar('heat'),
	},
	{
		id: 'noche',
		texto: 'Tip: night is falling and you\'ll see less. Craft a torch ({craftear}) and light it ({luz}).',
		// En la superficie, cuando el momento del día pasa al atardecer o a la noche.
		disparador: {
			condicion: (jugador, { momento, momentoAnterior }) => jugador.posicion?.cz === 0
				&& momentoAnterior !== null && !esDeNoche(momentoAnterior) && esDeNoche(momento),
		},
	},
	{
		id: 'herida',
		texto: 'Tip: you\'re wounded. A bandage stops the bleeding ({usar}); rest ({descansar}) to heal.',
		disparador: alEvento('efectoAplicado', ({ actor, efecto }) => delJugador(actor) && (efecto.id === 'bleeding' || efecto.id === 'wounded')),
	},
	{
		id: 'vida_baja',
		texto: 'Tip: your health is low. Get away and rest ({descansar}); enemies may follow you.',
		disparador: {
			condicion: (jugador) => {
				const salud = jugador.statsComp?.salud;
				return !!salud && salud.actual > 0 && salud.actual < Stats.valor(jugador, 'saludMaxima') / 3;
			},
		},
	},
	{
		id: 'recolectar',
		texto: 'Tip: you can make tools, fire and much more from what you gather ({craftear}).',
		disparador: alEvento('recolectar', ({ actor }) => delJugador(actor)),
	},
	{
		id: 'skill',
		texto: 'Tip: skills improve as you use them. See yours with {personaje}.',
		disparador: alEvento('skillSubio', ({ actor }) => delJugador(actor)),
	},
	{
		id: 'pergamino',
		texto: 'Tip: read a scroll to cast its spell, or study it to learn the spell for good ({usar}).',
		disparador: alEvento('recoger', ({ actor, item }) => delJugador(actor) && !!item.pergaminoComp),
	},
	// Los dos, STMI-4 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`.
	{
		id: 'agitado',
		texto: 'Tip: Fighting tires you. Step back and catch your breath before you\'re spent.',
		disparador: alEvento('efectoAplicado', ({ actor, efecto }) => delJugador(actor) && efecto.id === EFECTO_AGITADO),
	},
	{
		id: 'encumbrance',
		texto: 'Tip: You\'re carrying more than you can handle: you\'re slower and tire faster.',
		disparador: { condicion: (jugador) => nivelDeEncumbrance(jugador) !== 'normal' },
	},
	// Los dos, PCI-6 de `specs/archivo/50-partes-del-cuerpo.md`.
	{
		id: 'fractura',
		texto: 'Tip: A broken limb won\'t heal on its own. Craft a splint from branches and fiber.',
		disparador: alEvento('fractura', ({ actor }) => delJugador(actor)),
	},
	{
		id: 'dolor',
		texto: 'Tip: Pain weakens you and won\'t let you rest. It eases with time, and willow bark dulls it.',
		disparador: { condicion: (jugador) => leDuele(jugador, 'fuerte') },
	},
	// IAU-3 de `specs/archivo/51-ia-tactica.md`.
	{
		id: 'manada',
		texto: 'Tip: Wolves wait for the pack. Find a narrow spot before they attack together.',
		disparador: { condicion: (jugador) => actoresALaVista(jugador).some(acecha) },
	},
	// RNU-3 de `specs/archivo/53-renovacion-del-mundo.md`: el primer invierno, en la superficie.
	{
		id: 'invierno',
		texto: 'Tip: Nothing grows in winter. Stock up on preserved food and firewood.',
		disparador: { condicion: (jugador) => jugador.posicion?.cz === 0 && estacionEn() === 'invierno' },
	},
	// DUI-5 de `specs/archivo/54-desgaste-y-reparacion.md`: también si encontró algo ya gastado.
	{
		id: 'desgaste',
		texto: 'Tip: Gear wears out with use. Repair it with the same skill used to make it.',
		disparador: {
			condicion: (jugador) => [...itemsEquipados(jugador), ...(jugador.inventarioComp?.items ?? [])].some((item) => estadoDeDesgaste(item) !== 'entero'),
		},
	},
	// Los dos, AGRU-4 de `specs/archivo/55-agricultura-y-conservacion.md`.
	{
		id: 'agua_sucia',
		texto: 'Tip: Boil water in a pot by a fire before drinking it.',
		disparador: alEvento('efectoAplicado', ({ actor, efecto }) => delJugador(actor) && efecto.id === IDS_EFECTOS.aguaSucia),
	},
	{
		id: 'conservar_carne',
		texto: 'Tip: Smoke, dry or salt meat to keep it for weeks.',
		disparador: { condicion: (jugador) => (jugador.inventarioComp?.items ?? []).some(carnePorPudrirse) },
	},
	// REFI-4 de `specs/archivo/56-refugio-y-base.md`: al primer muro construido en la superficie (bajo tierra ya hay techo).
	{
		id: 'techo',
		texto: 'Tip: A roof keeps the rain off. Build one within 3 tiles of a wall.',
		disparador: alEvento('craftear', ({ actor, tile }) => delJugador(actor) && tile?.posicion.cz === 0 && esMuro(tile.terreno)),
	},
	// CRU-3 de `specs/archivo/61-criaturas.md`: al primer golpe suyo que resisten.
	{
		id: 'resistencia',
		texto: 'Tip: Some creatures resist certain weapons. Check the encyclopedia.',
		disparador: alEvento('ataque', ({ atacante, resistido, atraviesa }) => delJugador(atacante) && !!(resistido || atraviesa)),
	},
	// SUU-3 de `specs/archivo/63-subsuelo-profundo.md`.
	{
		id: 'subsuelo_profundo',
		texto: 'Tip: The deep is pitch dark and only gets more dangerous. Bring light, food and a way back.',
		disparador: { condicion: (jugador) => jugador.posicion?.cz > 1 },
	},
	{
		id: 'seguidor',
		texto: 'Tip: give orders with {ordenes}; it takes no time. Your companion eats from your pack, and hired ones want their pay every morning.',
		disparador: alEvento('seguidorSeUnio', ({ jefe }) => delJugador(jefe)),
	},
	// PEI-5 de `specs/archivo/67-pesca-y-botes.md`: el primer invierno con una caña encima.
	{
		id: 'pescar',
		texto: 'Tip: The lakes are frozen, but the fish are still there. Dig a hole in the ice to reach them.',
		disparador: { condicion: (jugador) => jugador.posicion?.cz === 0 && estacionEn() === 'invierno' && !!cañaDe(jugador) },
	},
	// Los dos, GNI-3 de `specs/archivo/68-domar-y-criar.md`.
	{
		id: 'corral',
		texto: 'Tip: Fence in some grass for your animals, with a gate. They graze until winter; a trough holds the rest of their food.',
		disparador: { condicion: (jugador) => ganadoDe(jugador).length > 0 },
	},
	{
		id: 'forraje',
		texto: 'Tip: Grass won\'t feed your animals in winter. Dry plant fiber into hay and fill the trough while you can.',
		disparador: { condicion: (jugador) => estacionEn() === 'otono' && ganadoDe(jugador).length > 0 },
	},
];

const POR_ID = new Map(CONSEJOS.map((consejo) => [consejo.id, consejo]));

/** Los comandos de un texto (`{comer}`), en orden. */
export function comandosDelTexto(texto: string): string[] {
	return [...texto.matchAll(/\{([^}]+)\}/g)].map(([, id]) => id);
}

/** El texto del consejo con la tecla en uso de cada comando (si tiene varias, la primera; sin ninguna, su nombre). */
export function textoDelConsejo(consejo: Consejo): string {
	return consejo.texto.replace(/\{([^}]+)\}/g, (entero, id: string) => {
		if (!(IDS_COMANDOS as readonly string[]).includes(id)) return entero;
		return teclaVisible(id as IdComando) || 'no key';
	});
}

/** Los consejos que esperan su turno para salir, el primero adelante. */
let fila: IdConsejo[] = [];
/** El turno del jugador en que se revisaron por última vez (`EventManager.turnoDelJugador`). */
let ultimoTurno: number | null = null;
/** El momento del día al empezar el turno anterior (para `noche`). */
let momentoAnterior: string | null = null;

export const Consejos = {

	/**
	 * Si los consejos están prendidos y este no se vio (ni se disparó con la partida terminada), lo pone en la fila y lo
	 * marca visto (CONS-3): sale en la consola al empezar el próximo turno del jugador, o en el siguiente si hay otro antes.
	 */
	disparar(id: IdConsejo): void {
		if (!Opciones.consejos() || Opciones.vioElConsejo(id) || EventManager.partidaTerminada()) return;
		fila.push(id);
		Opciones.marcarConsejoVisto(id);
	},

	/** Los que esperan en la fila, en orden. */
	enLaFila(): readonly IdConsejo[] {
		return fila;
	},

	/**
	 * Al empezar un turno del jugador: dispara los consejos cuya condición se cumple y publica el primero de la fila (uno
	 * por turno). Con la partida terminada, nada.
	 */
	alEmpezarElTurno(jugador: Entidad): void {
		if (EventManager.partidaTerminada()) {
			fila = [];
			return;
		}
		const momento = momentoDelDia();
		const contexto = { momento, momentoAnterior };
		momentoAnterior = momento;
		CONSEJOS.forEach((consejo) => {
			if ('condicion' in consejo.disparador && !Opciones.vioElConsejo(consejo.id) && consejo.disparador.condicion(jugador, contexto)) {
				Consejos.disparar(consejo.id);
			}
		});
		const siguiente = fila.shift();
		if (siguiente) useStore.getState().agregarMensajeALaConsola(MensajeConsola.consejo(textoDelConsejo(POR_ID.get(siguiente))));
	},

	/** Lo llama el game loop en cada frame (`sincronizarSidebar`): si empezó otro turno del jugador, `alEmpezarElTurno`. */
	revisar(jugador: Entidad | null): void {
		if (!jugador || !EventManager.esTurnoDelJugador()) return;
		const turno = EventManager.turnoDelJugador();
		if (turno === ultimoTurno) return;
		ultimoTurno = turno;
		Consejos.alEmpezarElTurno(jugador);
	},

	/** Una partida que empieza o se carga: sin consejos esperando, y el turno y el momento del día, de nuevo. */
	reiniciar(): void {
		fila = [];
		ultimoTurno = null;
		momentoAnterior = null;
	},

	/** Una partida nueva (no cargada): la bienvenida. */
	empezarPartidaNueva(): void {
		Consejos.reiniciar();
		CONSEJOS.filter((consejo) => 'partidaNueva' in consejo.disparador).forEach((consejo) => Consejos.disparar(consejo.id));
	},

};

/**
 * Suscribe los disparadores de los eventos (CONS-6): `GameScreenVC` lo hace mientras está montada, como
 * `escucharCombate`. Devuelve la función para soltarlos.
 */
export function escucharConsejos(): () => void {
	const bajas = CONSEJOS.flatMap((consejo) => {
		if (!('evento' in consejo.disparador)) return [];
		const { evento, cuando } = consejo.disparador;
		return [Eventos.suscribir(evento, (datos: never) => {
			if ((cuando as (datos: unknown) => boolean)(datos)) Consejos.disparar(consejo.id);
		})];
	});
	return () => bajas.forEach((baja) => baja());
}

/** Los textos de los consejos vistos, en el orden de `CONSEJOS`, con las teclas en uso (la sección `Tips` de la ayuda). */
export function consejosVistosParaLaAyuda(): string[] {
	return CONSEJOS.filter((consejo) => Opciones.vioElConsejo(consejo.id)).map(textoDelConsejo);
}
