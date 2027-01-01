import { delLadoDeLaTranca } from '../../../entidades/acciones/puertas';
import { estaEscondido } from '../../../entidades/AI-states/horario';
import { acecha } from '../../../entidades/AI-states/manada';
import { duermeElNPC } from '../../../entidades/AI-states/rutina';
import { nombreConOficio } from '../../../entidades/conversacion';
import { duerme } from '../../../entidades/actividades/durmiendo';
import Definiciones from '../../../entidades/Definiciones';
import { Peligrosidad, peligrosidad } from '../../../entidades/combate';
import { impide } from '../../../entidades/cuerpo';
import { VisionComp } from '../../../entidades/componentes/VisionComp';
import { esManso } from '../../../entidades/domar';
import Entidad from '../../../entidades/Entidad';
import { sonEnemigos } from '../../../entidades/Facciones';
import Item from '../../../entidades/Item';
import { pistasParaElPeligro, pistasParaPasar } from '../../../entidades/magia/barreras';
import { esSuya } from '../../../entidades/monturas';
import { jefeDe } from '../../../entidades/registroDeSeguidores';
import { NivelDeSospecha, nivelDeSospecha } from '../../../entidades/sigilo';
import { estaAgitado } from '../../../entidades/stamina';
import { peligrosPara, puedePisar } from '../../../entidades/transitabilidad';
import { Stats } from '../../../entidades/stats/stats';
import { trampaDe } from '../../../entidades/trampas';
import { estaTechado } from '../../../mapa/habitaciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import { estacionEnQueVuelveACrecer, msHastaRebrotar } from '../../../mapa/rebrotes';
import Tile from '../../../mapa/Tile';
import { MS_POR_DIA_DE_JUEGO, NOMBRES_DE_ESTACIONES } from '../../../utils/tiempo/calendario';
import { describirCultivo } from './describirCultivo';
import { loQueLleva } from './describirEquipo';
import { textoDelHechizoQueEnsena } from './describirItem';
import { describirCorral, describirDomable } from './describirGanado';
import { describirLosPeces } from './describirPesca';
import { velocidadComparada } from './describirVelocidad';
import { queSeVe } from './queSeVe';

/**
 * Lo que el jugador sabe de un tile (el modo mirar), una línea por cosa: el actor, los items (los de arriba primero,
 * hasta MAX_ITEMS_DESCRITOS), la feature y el terreno.
 * Usa lo mismo que el dibujado (`queSeVe`): de un tile que no ve, solo describe lo que recuerda, y de uno que
 * nunca vio, nada. El `jugador`, si está en el tile, se describe como "Tú"; otro actor, con lo que lleva puesto, qué
 * tan peligroso parece para él y si no es hostil (si se pasa el jugador); de una puerta trabada, de qué lado está la
 * tranca. Si el jugador duerme, solo lo que recuerda.
 */
export function describirTile(tile: Tile, vision: VisionComp, jugador?: Entidad): string[] {
	const vista = queSeVe(tile, vision, !!jugador && duerme(jugador));
	if (vista.tipo === 'desconocido') {
		return ['You don\'t know what\'s there.'];
	}
	if (vista.tipo === 'recordado') {
		// La memoria guarda solo el símbolo: lo que haya ahora (un actor, un piso excavado) no se ve.
		return ['You can\'t see it from here.', `You remember it like this: ${ vista.simbolo }`];
	}
	const lineas: string[] = [];
	// Uno oculto no se ve (IAE-1 de `specs/archivo/51-ia-tactica.md`).
	const actor = tile.actorVisible;
	if (actor) {
		lineas.push(actor === jugador ? 'You' : describirActor(actor, jugador));
		const lleva = actor === jugador ? null : loQueLleva(actor);
		if (lleva) {
			lineas.push(lleva);
		}
		if (jugador && actor !== jugador && actor.statsComp?.salud && jugador.statsComp?.salud) {
			lineas.push(TEXTOS_DE_PELIGROSIDAD[peligrosidad(actor, jugador)]);
		}
		// Un animal tranquilo no ataca (FAUI-1 de `specs/archivo/18-fauna-y-caza.md`): el jugador decide si lo caza.
		if (jugador && actor.domable) lineas.push(...describirDomable(actor, jugador));
		if (jugador && actor !== jugador && jefeDe(actor) === jugador && !esManso(actor)) {
			lineas.push('Your companion');
		} else if (jugador && actor !== jugador && !actor.domable && !sonEnemigos(actor, jugador)) {
			lineas.push('Not hostile');
		}
	}
	lineas.push(...describirItems(tile.itemsVisibles));
	if (tile.feature) {
		lineas.push(nombre(tile.feature));
		// Un cofre cerrado con llave lo dice; lo de adentro no se ve (CTI-6 de `specs/archivo/24-contenedores.md`).
		if (tile.feature.contenedor && tile.feature.cerradura) lineas.push('It\'s locked.');
		// Lo que enseña un santuario (APHI-5 de `specs/archivo/35-aprender-hechizos.md`): `It teaches fireball (needs elements 2).`
		if (tile.feature.santuario) {
			lineas.push(`It teaches ${ tile.feature.santuario.hechizos.map((id) => textoDelHechizoQueEnsena(id, jugador ?? null)).join(', ') }.`);
		}
		lineas.push(...cuandoVuelveADar(tile), ...describirCultivo(tile));
		// Lo que haría caer en una trampa (TRP-3 de `specs/archivo/56-refugio-y-base.md`): `The pit is full of sharpened stakes.`
		const trampa = trampaDe(tile);
		if (trampa) lineas.push(trampa.aviso);
	}
	// El terreno efectivo: el pasto nevado se describe como nieve (RNI-3 de `specs/archivo/53-renovacion-del-mundo.md`).
	const terreno = tile.terrenoEfectivo;
	if (terreno) {
		// `Wooden floor, under a roof` (REFI-1 de `specs/archivo/56-refugio-y-base.md`); bajo tierra no hace falta decirlo.
		lineas.push(`${ nombre(terreno) }${ tile.posicion.cz === 0 && estaTechado(tile) ? ', under a roof' : '' }`);
		// Si el jugador no lo puede pisar y qué le haría (TRAU-2 de `specs/archivo/36-transitabilidad-por-actor.md`): `You can't swim.`, `You'll get soaked.`
		// También si está parado en él: el hielo se derritió debajo de él.
		if (jugador && terreno.paso && !puedePisar(jugador, terreno)) lineas.push(terreno.paso.motivo);
		// Y qué hechizo lo abriría, lo dejaría pasar o lo protegería (BMI-1 de `specs/archivo/37-barreras-magicas.md`): sabe qué buscar.
		if (jugador) lineas.push(...pistasParaPasar(jugador, terreno));
		// Cuántos peces quedan (PEI-4 de `specs/archivo/67-pesca-y-botes.md`), también bajo el hielo.
		if (jugador) lineas.push(...describirLosPeces(tile, jugador));
		if (jugador) lineas.push(...peligrosPara(jugador, tile).map(({ aviso }) => aviso), ...pistasParaElPeligro(jugador, tile));
	}
	// Cómo está el corral, desde el comedero o la tranquera (GNI-2 de `specs/archivo/68-domar-y-criar.md`).
	lineas.push(...describirCorral(tile));
	// De qué lado está la tranca de una puerta trabada (BARI-4 de `specs/archivo/20-cerraduras-y-barreras.md`).
	if (tile.terreno?.tranca && jugador?.posicion) {
		lineas.push(delLadoDeLaTranca(jugador.posicion, tile) ? 'The bar is on this side.' : 'It\'s barred from the other side.');
	}
	return lineas;
}

/**
 * Cuándo vuelve a dar una planta cosechada (RNU-1 de `specs/archivo/53-renovacion-del-mundo.md`): `It should bear berries again in about
 * 6 days.` o, fuera de sus estaciones, `It won't bear berries until spring.`. Sin una feature que rebrota, nada.
 */
function cuandoVuelveADar(tile: Tile): string[] {
	const rebrota = tile.feature?.rebrota;
	const ms = msHastaRebrotar(tile);
	if (!rebrota || ms === null) return [];
	const da = Definiciones.obtener(rebrota.a).recoleccion?.da[0];
	const nombreDeLoQueDa = da ? Definiciones.obtener(da.id).nombreComp : undefined;
	const que = nombreDeLoQueDa?.plural ?? nombreDeLoQueDa?.nombre ?? 'fruit';
	const estacion = estacionEnQueVuelveACrecer(tile);
	if (estacion) return [`It won't bear ${ que } until ${ NOMBRES_DE_ESTACIONES[estacion] }.`];
	const dias = Math.max(1, Math.round(ms / MS_POR_DIA_DE_JUEGO));
	return [`It should bear ${ que } again in about ${ dias } ${ dias === 1 ? 'day' : 'days' }.`];
}

/** `describirTile` con lo que ve y recuerda el jugador, para el tile en esa posición. */
export function describirParaElJugador(posicion: PosicionLocal, jugador: Entidad): string[] {
	return describirTile(Mapa.obtenerTile(posicion), jugador.visionComp ?? { rango: 0 }, jugador);
}

const TEXTOS_DE_PELIGROSIDAD: Record<Peligrosidad, string> = {
	inofensivo: 'Looks harmless',
	masDebil: 'Looks weaker than you',
	parejo: 'Looks as strong as you',
	masFuerte: 'Looks stronger than you',
	mortal: 'Looks deadly',
};

const TEXTOS_DE_SOSPECHA: Record<NivelDeSospecha, string> = {
	desprevenido: 'unaware',
	notando: 'noticing you',
	sospecha: 'suspicious',
};

/** Más items que estos en un tile se resumen en una línea con cuántos más hay. */
const MAX_ITEMS_DESCRITOS = 3;

/** Los items de arriba hacia abajo, hasta MAX_ITEMS_DESCRITOS. */
function describirItems(items: readonly Item[]): string[] {
	const deArriba = [...items].reverse();
	const lineas = deArriba.slice(0, MAX_ITEMS_DESCRITOS).map((item) => capitalizar(item.nombreConCantidad()));
	const resto = deArriba.length - MAX_ITEMS_DESCRITOS;
	if (resto > 0) {
		lineas.push(`And ${ resto } more ${ resto === 1 ? 'thing' : 'things' }`);
	}
	return lineas;
}

/**
 * El nombre con su salud, si huye (IAI-3 de `specs/archivo/14-ia-ampliada.md`) y si duerme: `Goblin (badly wounded, fleeing)`. Un NPC con
 * nombre propio, con su oficio (ALDI-6 de `specs/archivo/32-aldeas-npc-y-comercio.md`): `Aldric, the merchant (asleep)`. Del que vigila
 * al jugador y no lo descubrió, cuánto sospecha (SIGI-4 de `specs/archivo/39-sigilo.md`): `Goblin (unaware)`. La montura del jugador,
 * `Horse (yours)` (MONI-5 de `specs/archivo/43-monturas-y-carros.md`). Si es más rápido o más lento que el jugador, `fast` o `slow` (VEL-2 de
 * `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). Con una pierna malherida o peor, `limping`; con un brazo inutilizado, `one arm hanging`
 * (PCI-4 de `specs/archivo/50-partes-del-cuerpo.md`). De su táctica (IAU-1 de `specs/archivo/51-ia-tactica.md`): `stalking`, si espera a su manada;
 * `hiding`, si está escondido hasta su hora; `tracking you`, un rastreador que busca; `winded`, con poca stamina.
 */
function describirActor(actor: Entidad, jugador?: Entidad): string {
	const sospecha = jugador ? nivelDeSospecha(actor, jugador) : null;
	const estados = [
		estadoDeSalud(actor),
		actor.aiComp?.estadoActual === 'flee' ? 'fleeing' : null,
		acecha(actor) ? 'stalking' : null,
		estaEscondido(actor) ? 'hiding' : null,
		actor.aiComp?.rastrea && actor.aiComp.estadoActual === 'searching' ? 'tracking you' : null,
		estaAgitado(actor) ? 'winded' : null,
		impide(actor, 'correr') ? 'limping' : null,
		impide(actor, 'dosManos') ? 'one arm hanging' : null,
		duermeElNPC(actor) ? 'asleep' : null,
		sospecha ? TEXTOS_DE_SOSPECHA[sospecha] : null,
		jugador && actor !== jugador && actor.statsComp ? velocidadComparada(actor, jugador) : null,
		jugador && esSuya(actor, jugador) ? 'yours' : null,
		actor.atado ? 'tied up' : null,
	].filter((estado) => estado);
	const titulo = actor.nombrePropio ? nombreConOficio(actor) : nombre(actor);
	return estados.length ? `${ titulo } (${ estados.join(', ') })` : titulo;
}

/**
 * Sin estado si está ileso; `herido` mientras le quede más de la mitad de la salud y `malherido` después. Es todo lo que el
 * jugador sabe de la vida de otro actor (también los bots de los tests de balance).
 */
export function estadoDeSalud(actor: Entidad): string | null {
	const salud = actor.statsComp?.salud;
	if (!salud) return null;
	const maxima = Stats.valor(actor, 'saludMaxima');
	if (salud.actual >= maxima) return null;
	return salud.actual > maxima / 2 ? 'wounded' : 'badly wounded';
}

function nombre(entidad: Entidad): string {
	return capitalizar(entidad.nombreComp?.nombre ?? entidad.id);
}

function capitalizar(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}
