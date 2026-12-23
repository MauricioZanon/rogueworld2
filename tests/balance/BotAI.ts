import Acciones from '../../src/entidades/acciones/Acciones';
import { enemigosALaVista } from '../../src/entidades/AI-states/percepcion';
import AIState from '../../src/entidades/AI-states/AIState';
import { itemParaCurar, necesitaCura } from '../../src/entidades/AI-states/consumibles';
import { siguientePaso } from '../../src/entidades/AI-states/MeleeCombatAI';
import { Peligrosidad, peligrosidadDeGrupo } from '../../src/entidades/combate';
import { armaADistancia, motivoParaNoDisparar, municionPara } from '../../src/entidades/distancia';
import Entidad from '../../src/entidades/Entidad';
import { Stats } from '../../src/entidades/stats/stats';
import { puedePisar } from '../../src/entidades/transitabilidad';
import { Direcciones } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { distanciaEntre, obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { puedeVer } from '../../src/utils/FOV/FOV';
import { estadoDeSalud } from '../../src/vistas/gamescreen/utils/describirTile';

/**
 * El bot que juega por el jugador en la arena (HBB de `specs/archivo/48-herramientas-de-balance.md`): un estado de IA que se le pone al
 * jugador en lugar del `PlayerAI`. Decide con lo que sabría el jugador (lo que ve, `describirTile` y `peligrosidad`) y solo actúa con
 * `Acciones`. Dos políticas, los dos extremos que el balance tiene que separar:
 * - `temerario`: ataca al enemigo más cercano que ve (si tiene un arma a distancia con munición y no está al lado, dispara) o avanza
 *   hacia él; nunca usa consumibles, nunca huye y nunca espera (si no ve a nadie, va a buscar). Si corre
 *   (`cambiarCorrer`), no deja de correr, pero no lo prende: llegaría a todas las peleas sin aliento, y no se vería lo que aporta cada enemigo.
 * - `prudente`: se trata con lo que lleva por debajo del 50 % de la vida o con un efecto perjudicial; se aleja de un grupo parejo, más
 *   fuerte o mortal mientras ninguno esté a su lado (puede romper el contacto) y, si no ve a nadie, descansa; pelea desde un paso estrecho si hay uno a 5 tiles o menos, y ataca primero al más herido de los
 *   que tiene al lado.
 */

export type Politica = 'temerario' | 'prudente';
export const POLITICAS: readonly Politica[] = ['temerario', 'prudente'];

/**
 * De qué grupos se aleja el prudente: de los más fuertes y los mortales (HBB-3) y también de los parejos, porque una pelea pareja es
 * jugarse la vida a una moneda.
 */
export const PELIGROS_DE_LOS_QUE_SE_ALEJA: readonly Peligrosidad[] = ['parejo', 'masFuerte', 'mortal'];
/** A cuántos tiles busca el prudente un paso estrecho para pelear desde ahí. */
export const DISTANCIA_AL_PASO_ESTRECHO = 5;
/** Hasta dónde mira el flujo de los enemigos al medir el frente de un tile. */
const ALCANCE_DEL_FRENTE = 12;
/** Los tiles que recorre como mucho al buscar adónde explorar. */
const MAX_TILES_DE_EXPLORACION = 4000;

/** Lo que el bot sabe además de lo que ve: contra quién pelea (los conejos no son enemigos) y adónde ir si no ve a nadie. */
export type OpcionesDeBot = {
	/** Los rivales de la pelea, aunque no sean enemigos de su facción: los ataca solo si los ve. */
	rivales?: () => readonly Entidad[],
};

export default class BotAI implements AIState {

	/** Dónde vio por última vez a un rival (y a cuál): si lo pierde de vista, va hasta ahí. */
	private ultimaPosicionVista?: PosicionLocal;
	private ultimoRival?: Entidad;
	/**
	 * El prudente: los rivales de los que se alejó con la vida entera. No va a buscarlos: si con toda la vida no les puede ganar,
	 * descansar no cambia nada.
	 */
	private readonly evitados = new Set<Entidad>();
	/**
	 * Los turnos seguidos en que no vio a nadie y no tuvo adónde ir: ya exploró todo lo que alcanza (lo que queda está detrás de un
	 * rastrillo o de una pared). La pelea lo usa para terminar en empate sin esperar al límite de turnos.
	 */
	public turnosSinNadaQueHacer = 0;
	/**
	 * El prudente: los turnos seguidos en que se alejó de alguien que no lo alcanza, con la vida entera. En una sala sin salida, contra un
	 * jefe tan rápido como él, no termina nunca: la pelea también lo usa para terminar en empate.
	 */
	public turnosHuyendoIleso = 0;

	public constructor(public readonly politica: Politica, private readonly opciones: OpcionesDeBot = {}) {}

	/** En este turno no tuvo nada que hacer: espera porque no le queda otra. */
	private ocioso = false;
	/** En este turno se alejó, ileso. */
	private huyoIleso = false;

	public actuar(jugador: Entidad): boolean {
		this.ocioso = false;
		this.huyoIleso = false;
		const consumio = this.politica === 'temerario' ? this.temerario(jugador) : this.prudente(jugador);
		this.turnosSinNadaQueHacer = this.ocioso ? this.turnosSinNadaQueHacer + 1 : 0;
		this.turnosHuyendoIleso = this.huyoIleso ? this.turnosHuyendoIleso + 1 : 0;
		return consumio;
	}

	/** Espera porque no tiene a quién atacar ni adónde ir (el rival que ve no tiene camino, ya exploró todo). */
	private nadaQueHacer(jugador: Entidad): boolean {
		this.ocioso = true;
		return Acciones.esperar(jugador);
	}

	/** Los rivales que ve, del más cercano al más lejano: sus enemigos y los de la pelea. */
	public rivalesALaVista(jugador: Entidad): Entidad[] {
		const vistos = new Set(enemigosALaVista(jugador));
		(this.opciones.rivales?.() ?? []).forEach((rival) => {
			if (rival.aiComp?.estaActivo !== false && rival.posicion && puedeVer(jugador, rival)) vistos.add(rival);
		});
		return [...vistos].sort((a, b) => distanciaEntre(jugador.posicion, a.posicion) - distanciaEntre(jugador.posicion, b.posicion));
	}

	private temerario(jugador: Entidad): boolean {
		const rivales = this.rivalesALaVista(jugador);
		if (!rivales.length) return this.buscar(jugador) || this.nadaQueHacer(jugador);
		const rival = rivales[0];
		this.recordar(rival);
		if (distanciaEntre(jugador.posicion, rival.posicion) === 1) return atacar(jugador, rival);
		return disparar(jugador, rival) || acercarse(jugador, rival.posicion, rivales) || this.nadaQueHacer(jugador);
	}

	private prudente(jugador: Entidad): boolean {
		// La misma elección que la IA (`consumibles.ts`): el que más le sirve, si lo necesita.
		const consumible = necesitaCura(jugador) ? itemParaCurar(jugador, jugador) : null;
		if (consumible && Acciones.usar(jugador, consumible)) return true;
		const rivales = this.rivalesALaVista(jugador);
		if (!rivales.length) {
			// Nadie lo ve: descansa hasta curarse, y después va a buscar.
			if (jugador.statsComp.salud.actual < Stats.valor(jugador, 'saludMaxima')) return Acciones.esperar(jugador);
			return this.buscar(jugador) || this.nadaQueHacer(jugador);
		}
		this.recordar(rivales[0]);
		const adyacentes = rivales.filter((rival) => distanciaEntre(jugador.posicion, rival.posicion) === 1);
		// Con uno al lado no rompe el contacto (casi todos lo alcanzan): pelea.
		if (!adyacentes.length && PELIGROS_DE_LOS_QUE_SE_ALEJA.includes(peligrosidadDeGrupo(rivales, jugador))) {
			const huida = pasoParaAlejarse(jugador, rivales);
			const ileso = jugador.statsComp.salud.actual >= Stats.valor(jugador, 'saludMaxima');
			if (ileso) rivales.forEach((rival) => this.evitados.add(rival));
			this.huyoIleso = !!huida && ileso;
			if (huida) return mover(jugador, huida);
			// Acorralado: pelea.
		}
		const puesto = puestoDeDefensa(jugador, rivales);
		if (puesto && puesto !== Mapa.obtenerTile(jugador.posicion)) {
			const paso = siguientePaso(jugador, puesto.posicion);
			if (paso && paso.estaLibre(jugador)) return mover(jugador, paso);
		}
		if (adyacentes.length) return atacar(jugador, masHerido(adyacentes));
		if (disparar(jugador, rivales[0])) return true;
		// En su puesto, espera que vengan de a uno (si no vienen, no tiene nada que hacer).
		if (puesto) return this.nadaQueHacer(jugador);
		return acercarse(jugador, rivales[0].posicion, rivales) || this.nadaQueHacer(jugador);
	}

	private recordar(rival: Entidad): void {
		this.ultimaPosicionVista = { ...rival.posicion };
		this.ultimoRival = rival;
	}

	/** Sin rivales a la vista: va adonde vio uno o, si llegó, a lo que todavía no conoce. */
	private buscar(jugador: Entidad): boolean {
		const destino = this.ultimaPosicionVista;
		if (destino && !this.evitados.has(this.ultimoRival) && distanciaEntre(jugador.posicion, destino) > 0) {
			if (acercarse(jugador, destino, [])) return true;
		}
		this.ultimaPosicionVista = undefined;
		const frontera = fronteraMasCercana(jugador);
		return !!frontera && acercarse(jugador, frontera.posicion, []);
	}

}

function atacar(jugador: Entidad, rival: Entidad): boolean {
	return Acciones.atacar(jugador, Mapa.obtenerTile(rival.posicion));
}

/** Dispara si tiene un arma a distancia con munición y el disparo se puede hacer. */
function disparar(jugador: Entidad, rival: Entidad): boolean {
	if (!armaADistancia(jugador) || !municionPara(jugador)) return false;
	const tile = Mapa.obtenerTile(rival.posicion);
	return !motivoParaNoDisparar(jugador, tile) && Acciones.disparar(jugador, tile);
}

/** Un paso hacia el destino por el A* (abre puertas); si en el paso hay un rival, lo ataca. */
function acercarse(jugador: Entidad, destino: PosicionLocal, rivales: readonly Entidad[]): boolean {
	const paso = siguientePaso(jugador, destino);
	if (!paso) return false;
	if (paso.actorVisible) return rivales.includes(paso.actorVisible) ? atacar(jugador, paso.actorVisible) : false;
	return mover(jugador, paso);
}

function mover(jugador: Entidad, tile: Tile): boolean {
	const direccion = Direcciones.obtenerDireccionDesde(jugador.posicion, tile.posicion);
	return !!direccion && Acciones.bump(jugador, direccion);
}

/** El de los que tiene al lado que se ve más herido (`badly wounded` antes que `wounded`); a igual herida, el más cercano. */
function masHerido(rivales: readonly Entidad[]): Entidad {
	const gravedad = (rival: Entidad): number => ({ 'badly wounded': 2, wounded: 1 }[estadoDeSalud(rival) ?? ''] ?? 0);
	return rivales.reduce((mejor, rival) => (gravedad(rival) > gravedad(mejor) ? rival : mejor));
}

/** Si se puede caminar por el tile (sin contar quién está): el terreno o una puerta que se abre. */
function caminable(jugador: Entidad, tile: Tile): boolean {
	return puedePisar(jugador, tile.terreno) || !!tile.terreno?.abrir;
}

function vecinos(tile: Tile): Tile[] {
	return Mapa.obtenerTilesAdyacentes(tile.posicion);
}

/**
 * El paso a un tile libre de al lado que lo lleva hacia el tile que ve más lejos de los rivales (la menor distancia a ellos, la mayor),
 * o `null` si ninguno lo aleja: está acorralado.
 */
function pasoParaAlejarse(jugador: Entidad, rivales: readonly Entidad[]): Tile | null {
	const lejania = (tile: Tile): number => Math.min(...rivales.map((rival) => distanciaEntre(tile.posicion, rival.posicion)));
	const visibles = [...(jugador.visionComp.tilesVisibles ?? [])].filter((tile) => tile.estaLibre(jugador));
	const aqui = Mapa.obtenerTile(jugador.posicion);
	let destino: Tile | null = null;
	for (const tile of visibles) {
		if (lejania(tile) > lejania(destino ?? aqui)) destino = tile;
	}
	if (!destino) return null;
	const paso = siguientePaso(jugador, destino.posicion);
	if (!paso || !paso.estaLibre(jugador) || lejania(paso) < lejania(aqui)) {
		// Sin camino, o el camino pasa al lado de ellos: el paso de al lado que más lo aleja.
		const mejor = vecinos(aqui).filter((tile) => tile.estaLibre(jugador)).sort((a, b) => lejania(b) - lejania(a))[0];
		return mejor && lejania(mejor) > lejania(aqui) ? mejor : null;
	}
	return paso;
}

/** Un paso estrecho: una puerta (o un tile `ESTRECHO`) o un tile caminable con dos vecinos caminables. */
export function esPasoEstrecho(jugador: Entidad, tile: Tile): boolean {
	if (!caminable(jugador, tile)) return false;
	if (tile.terreno.flags.has('ESTRECHO') || tile.terreno.abrir) return true;
	return vecinos(tile).filter((vecino) => caminable(jugador, vecino)).length === 2;
}

/**
 * Cuántos rivales le pueden pegar a la vez en ese tile: los vecinos caminables a los que llegan los rivales sin pasar por él ni por otro
 * vecino (el que llega a uno lo ocupa y tapa a los de atrás). En una sala abierta, 8; detrás de una puerta, 1.
 */
export function frente(jugador: Entidad, tile: Tile, rivales: readonly Entidad[]): number {
	const centro = obtenerGlobal(tile.posicion);
	const lindantes = new Set(vecinos(tile).filter((vecino) => caminable(jugador, vecino)));
	const alcanzados = new Set<Tile>();
	const vistos = new Set<Tile>([tile]);
	const pendientes: Tile[] = [];
	rivales.forEach((rival) => {
		const desde = Mapa.obtenerTile(rival.posicion);
		if (!vistos.has(desde)) {
			vistos.add(desde);
			pendientes.push(desde);
		}
	});
	while (pendientes.length) {
		const actual = pendientes.shift();
		if (lindantes.has(actual)) {
			alcanzados.add(actual);
			continue;
		}
		for (const vecino of vecinos(actual)) {
			if (vistos.has(vecino) || !caminable(jugador, vecino)) continue;
			const { x, y } = obtenerGlobal(vecino.posicion);
			if (Math.max(Math.abs(x - centro.x), Math.abs(y - centro.y)) > ALCANCE_DEL_FRENTE) continue;
			vistos.add(vecino);
			pendientes.push(vecino);
		}
	}
	return alcanzados.size;
}

/**
 * Desde dónde pelea el prudente: entre los pasos estrechos a `DISTANCIA_AL_PASO_ESTRECHO` tiles o menos y los tiles de al lado, el de
 * menor frente (a igual frente, el más cercano), si es menor que el del tile donde está y se puede llegar. Si no, `null`: pelea donde está.
 */
export function puestoDeDefensa(jugador: Entidad, rivales: readonly Entidad[]): Tile | null {
	const aqui = Mapa.obtenerTile(jugador.posicion);
	const { x: x0, y: y0, z } = obtenerGlobal(jugador.posicion);
	const candidatos = new Set<Tile>();
	for (let dx = -DISTANCIA_AL_PASO_ESTRECHO; dx <= DISTANCIA_AL_PASO_ESTRECHO; dx++) {
		for (let dy = -DISTANCIA_AL_PASO_ESTRECHO; dy <= DISTANCIA_AL_PASO_ESTRECHO; dy++) {
			const tile = Mapa.obtenerTile(obtenerLocal({ x: x0 + dx, y: y0 + dy, z }));
			if (!esPasoEstrecho(jugador, tile)) continue;
			[tile, ...vecinos(tile)].forEach((candidato) => {
				if (candidato === aqui || (caminable(jugador, candidato) && !candidato.actorVisible)) candidatos.add(candidato);
			});
		}
	}
	if (!candidatos.size) return null;
	let mejor = aqui;
	let mejorFrente = frente(jugador, aqui, rivales);
	let mejorDistancia = 0;
	for (const candidato of candidatos) {
		const suFrente = frente(jugador, candidato, rivales);
		const distancia = distanciaEntre(aqui.posicion, candidato.posicion);
		if (suFrente > mejorFrente || (suFrente === mejorFrente && distancia >= mejorDistancia)) continue;
		if (candidato !== aqui && !siguientePaso(jugador, candidato.posicion)) continue;
		mejor = candidato;
		mejorFrente = suFrente;
		mejorDistancia = distancia;
	}
	return mejorFrente < frente(jugador, aqui, rivales) || mejor === aqui ? mejor : null;
}

/**
 * El tile recordado y caminable más cercano (por la memoria del jugador, sin pasar por lo que no conoce) que está al lado de uno que
 * nunca vio: adonde va a explorar. `null` si ya conoce todo lo que puede alcanzar.
 */
export function fronteraMasCercana(jugador: Entidad): Tile | null {
	const memoria = jugador.visionComp.memoria;
	if (!memoria) return null;
	const origen = Mapa.obtenerTile(jugador.posicion);
	const vistos = new Set<Tile>([origen]);
	const pendientes: Tile[] = [origen];
	while (pendientes.length && vistos.size < MAX_TILES_DE_EXPLORACION) {
		const actual = pendientes.shift();
		const lindantes = vecinos(actual);
		if (actual !== origen && lindantes.some((vecino) => !memoria.has(vecino))) return actual;
		for (const vecino of lindantes) {
			if (vistos.has(vecino) || !memoria.has(vecino) || !caminable(jugador, vecino)) continue;
			vistos.add(vecino);
			pendientes.push(vecino);
		}
	}
	return null;
}
