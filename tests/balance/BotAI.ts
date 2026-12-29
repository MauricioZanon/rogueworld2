import Acciones from '../../src/entidades/acciones/Acciones';
import { enemigosALaVista } from '../../src/entidades/AI-states/percepcion';
import AIState from '../../src/entidades/AI-states/AIState';
import { itemParaCurar, necesitaCura, UMBRAL_PARA_CURARSE, valorCurativo } from '../../src/entidades/AI-states/consumibles';
import { siguientePaso } from '../../src/entidades/AI-states/MeleeCombatAI';
import { dañoEsperado } from '../../src/entidades/combate';
import { cambiarCorrer, COSTO_CORRIENDO, motivoParaNoCorrer } from '../../src/entidades/correr';
import { dañoParaMatar } from '../../src/entidades/cuerpo';
import { armaADistancia, motivoParaNoArrojar, motivoParaNoDisparar, municionPara } from '../../src/entidades/distancia';
import Entidad from '../../src/entidades/Entidad';
import Item from '../../src/entidades/Item';
import { staminaDe } from '../../src/entidades/stamina';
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
 * - `prudente`: lo que haría un jugador con cuidado. Se trata con lo que lleva; arroja lo que lleva para arrojar mientras se le acercan; pelea
 *   desde un paso estrecho si hay uno a 5 tiles o menos y ataca primero al más herido de los que tiene al lado; y si la pelea tiene una
 *   salida (`OpcionesDeBot.salida`), se retira por ella antes de una que va perdiendo (`riesgo`). Sin salida, pelea: huir en una
 *   sala cerrada es dejarse pegar. Si no ve a nadie, descansa.
 */

export type Politica = 'temerario' | 'prudente';
export const POLITICAS: readonly Politica[] = ['temerario', 'prudente'];

/**
 * El riesgo (la vida que espera perder sobre la que tiene, contando lo que se puede curar) desde el que el prudente se retira: de uno menor se
 * ocupa, y uno mayor es jugarse la vida.
 */
export const RIESGO_PARA_RETIRARSE = 0.8;
/** Con una salida, por debajo de esta fracción de la vida también se retira: irse a descansar cuesta menos que lo que lleva para curarse. */
export const VIDA_PARA_RETIRARSE = 0.6;
/** Lo mismo con el aliento. */
export const STAMINA_PARA_RETIRARSE = 0.4;
/**
 * Cuánto más rápido tiene que ser el que tiene al lado para que irse no valga la pena: uno igual de rápido lo sigue sin llegar a pegarle, y uno
 * apenas más rápido le pega una vez cada varios pasos, menos que si se queda.
 */
export const VENTAJA_QUE_ALCANZA = 1.25;
/** Sin nadie a la vista, descansa (o, con una salida, se va a descansar) hasta tener esta fracción de la vida: recién ahí va a buscar. */
export const VIDA_PARA_SEGUIR = 0.6;
/** Lo menos que tiene que curar algo para gastar un turno con un enemigo al lado. */
export const CURACION_QUE_VALE_UN_TURNO = 5;
/** Los turnos que el prudente espera a que se le acerquen: si no vienen (están al acecho, o no llegan), va a buscarlos. */
export const PACIENCIA = 15;
/** Lo que el prudente lleva para arrojar: lo demás (la daga, una espada de repuesto) no lo tira. */
export const PARA_ARROJAR: readonly string[] = ['stone_spear', 'javelin', 'throwing_axe'];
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
	/** Por dónde se va de la pelea, si se puede: el prudente se retira por ahí. */
	salida?: PosicionLocal,
};

export default class BotAI implements AIState {

	/** Dónde vio por última vez a un rival : si lo pierde de vista, va hasta ahí. */
	private ultimaPosicionVista?: PosicionLocal;
	/**
	 * Los turnos seguidos en que no vio a nadie y no tuvo adónde ir: ya exploró todo lo que alcanza (lo que queda está detrás de un
	 * rastrillo o de una pared). La pelea lo usa para terminar en empate sin esperar al límite de turnos.
	 */
	public turnosSinNadaQueHacer = 0;
	/** El prudente: va hacia la salida. Lo apaga `volver`, cuando la pelea lo da por afuera (un escenario). */
	public retirandose = false;

	public constructor(public readonly politica: Politica, private readonly opciones: OpcionesDeBot = {}) {}

	/** El prudente se cansó de esperar en su puesto: va a buscarlos, hasta tener uno al lado. */
	private impaciente = false;
	private losHizoVenir = false;

	/** En este turno no tuvo nada que hacer: espera porque no le queda otra. */
	private ocioso = false;

	public actuar(jugador: Entidad): boolean {
		this.ocioso = false;
		const consumio = this.politica === 'temerario' ? this.temerario(jugador) : this.prudente(jugador);
		this.turnosSinNadaQueHacer = this.ocioso ? this.turnosSinNadaQueHacer + 1 : 0;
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
		const rivales = this.rivalesALaVista(jugador);
		// Los que huyen ya no son un peligro: no lo hacen volver a su puesto, y los persigue.
		const amenazas = rivales.filter((rival) => rival.aiComp?.estadoActual !== 'flee');
		const adyacentes = rivales.filter((rival) => distanciaEntre(jugador.posicion, rival.posicion) === 1);
		if (rivales.length) this.recordar(rivales[0]);
		if (this.leConvieneRetirarse(jugador, amenazas)) {
			const paso = this.pasoDeRetirada(jugador, adyacentes);
			if (paso) {
				this.retirandose = true;
				// Corre si lo persiguen y le queda aliento.
				if (rivales.length && !motivoParaNoCorrer(jugador)) cambiarCorrer(jugador, true);
				return mover(jugador, paso);
			}
		}
		if (jugador.corriendo) cambiarCorrer(jugador, false);
		if (this.tratarse(jugador, adyacentes.length > 0)) return true;
		if (!rivales.length) {
			// Nadie lo ve: descansa, y después va a buscar.
			if (fraccionDeVida(jugador) < VIDA_PARA_SEGUIR) return Acciones.esperar(jugador);
			return this.buscar(jugador) || this.nadaQueHacer(jugador);
		}
		if (adyacentes.length) this.impaciente = false;
		// Los que estaban quietos lo descubrieron: vuelve a su puesto, una vez (si aun así no llegan, los va a buscar).
		if (this.impaciente && !this.losHizoVenir && amenazas.some((rival) => rival.aiComp?.estadoActual === 'combat')) {
			this.impaciente = false;
			this.losHizoVenir = true;
		}
		if (this.turnosSinNadaQueHacer >= PACIENCIA) this.impaciente = true;
		// A los que atacan de lejos no los espera: cada turno de espera es un tiro gratis.
		const vienen = !this.impaciente && amenazas.some((rival) => !atacaDeLejos(rival));
		const puesto = vienen && amenazas.length > 1 ? puestoDeDefensa(jugador, amenazas) : null;
		if (puesto && puesto !== Mapa.obtenerTile(jugador.posicion)) {
			const paso = siguientePaso(jugador, puesto.posicion);
			if (paso && paso.estaLibre(jugador)) return mover(jugador, paso);
		}
		if (adyacentes.length) return atacar(jugador, masHerido(adyacentes));
		if (disparar(jugador, rivales[0]) || (vienen && rivales.some((rival) => arrojar(jugador, rival)))) return true;
		// En su puesto, espera que vengan de a uno (si no vienen, no tiene nada que hacer).
		if (puesto) return this.nadaQueHacer(jugador);
		// Con algo para arrojar, deja que se le acerquen.
		if (vienen && paraArrojar(jugador) && rivales.some((rival) => rival.aiComp?.estadoActual === 'combat')) return this.nadaQueHacer(jugador);
		return acercarse(jugador, rivales[0].posicion, rivales) || this.nadaQueHacer(jugador);
	}

	/** Usa lo que más le sirve: con un enemigo al lado, solo con la mitad de la vida o menos y si cura bastante (vendarse puede esperar). */
	private tratarse(jugador: Entidad, conUnoAlLado: boolean): boolean {
		if (!necesitaCura(jugador)) return false;
		const consumible = itemParaCurar(jugador, jugador);
		if (!consumible) return false;
		if (conUnoAlLado && (fraccionDeVida(jugador) > UMBRAL_PARA_CURARSE || valorCurativo(consumible, jugador) < CURACION_QUE_VALE_UN_TURNO)) return false;
		return Acciones.usar(jugador, consumible);
	}

	private leConvieneRetirarse(jugador: Entidad, rivales: readonly Entidad[]): boolean {
		if (!this.opciones.salida) return false;
		if (this.retirandose) return true;
		if (!rivales.length) return fraccionDeVida(jugador) < VIDA_PARA_SEGUIR;
		// Después de quedarse sin aliento ya no se puede ir: cualquiera lo alcanza.
		return fraccionDeVida(jugador) <= VIDA_PARA_RETIRARSE || staminaDe(jugador) <= Stats.valor(jugador, 'staminaMaxima') * STAMINA_PARA_RETIRARSE || riesgo(jugador, rivales) > RIESGO_PARA_RETIRARSE;
	}

	/** El paso hacia la salida, o `null` si no puede romper el contacto: no llega, o el que tiene al lado es mucho más rápido. */
	private pasoDeRetirada(jugador: Entidad, adyacentes: readonly Entidad[]): Tile | null {
		const { salida } = this.opciones;
		if (distanciaEntre(jugador.posicion, salida) === 0) return null;
		const paso = siguientePaso(jugador, salida);
		if (!paso || !paso.estaLibre(jugador)) return null;
		const velocidad = Stats.valor(jugador, 'velocidad') / (motivoParaNoCorrer(jugador) ? 1 : COSTO_CORRIENDO);
		const loAlcanza = adyacentes.some((rival) => Stats.valor(rival, 'velocidad') > velocidad * VENTAJA_QUE_ALCANZA);
		return loAlcanza && distanciaEntre(jugador.posicion, salida) > 2 ? null : paso;
	}

	/** Volvió, descansado (un escenario): no recuerda dónde los vio. */
	public volver(): void {
		this.retirandose = false;
		this.impaciente = false;
		this.losHizoVenir = false;
		this.ultimaPosicionVista = undefined;
	}

	private recordar(rival: Entidad): void {
		this.ultimaPosicionVista = { ...rival.posicion };
	}

	/** Sin rivales a la vista: va adonde vio uno o, si llegó, a lo que todavía no conoce. */
	private buscar(jugador: Entidad): boolean {
		const destino = this.ultimaPosicionVista;
		if (destino && distanciaEntre(jugador.posicion, destino) > 0) {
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

/** Lo que lleva hecho para arrojar (jabalinas, lanzas de piedra), sin lo que tiene puesto. */
function paraArrojar(jugador: Entidad): Item | undefined {
	return jugador.inventarioComp.items.find((item) => PARA_ARROJAR.includes(item.idDefinicion) && !motivoParaNoArrojar(jugador, item));
}

/** Le arroja lo que lleva para eso, si el tiro se puede hacer. */
function arrojar(jugador: Entidad, rival: Entidad): boolean {
	const item = paraArrojar(jugador);
	return !!item && Acciones.arrojar(jugador, item, Mapa.obtenerTile(rival.posicion));
}

/** Si pelea a distancia: tiene un arco o lanza hechizos. */
function atacaDeLejos(rival: Entidad): boolean {
	return !!armaADistancia(rival) || !!rival.hechizosIniciales?.length;
}

function fraccionDeVida(actor: Entidad): number {
	return actor.statsComp.salud.actual / Stats.valor(actor, 'saludMaxima');
}

/** La vida que le devolvería lo que lleva encima, sin contar lo que le falta ahora. */
function curacionQueLleva(jugador: Entidad): number {
	return jugador.inventarioComp.items.reduce((total, item) => total + ((item.usoComp?.tiempo === undefined && item.usoComp?.curacion) || 0) * item.cantidad, 0);
}

/**
 * Lo que espera perder el jugador si pelea con esos rivales, sobre la vida que tiene y la que se puede curar: los mata de a uno, del más
 * débil al más fuerte, mientras le pegan los que entran en el frente de su puesto (`frente`) y los que atacan de lejos. Con valores esperados
 * (`dañoEsperado`), como `peligrosidadDeGrupo`.
 */
export function riesgo(jugador: Entidad, rivales: readonly Entidad[]): number {
	const cuentas = rivales.map((rival) => {
		const velocidad = Stats.valor(rival, 'velocidad') / Stats.valor(jugador, 'velocidad');
		const daño = dañoEsperado(jugador, rival);
		return { turnos: daño > 0 ? dañoParaMatar(rival) / daño : Infinity, daño: dañoEsperado(rival, jugador) * velocidad, deLejos: atacaDeLejos(rival) };
	}).sort((a, b) => a.turnos - b.turnos);
	if (cuentas.some(({ turnos }) => turnos === Infinity)) return Infinity;
	const puesto = rivales.length > 1 ? puestoDeDefensa(jugador, rivales) ?? Mapa.obtenerTile(jugador.posicion) : null;
	const entran = puesto ? Math.max(1, frente(jugador, puesto, rivales)) : 1;
	const perdida = cuentas.reduce((total, { turnos }, indice) => {
		const vivos = cuentas.slice(indice);
		const cerca = vivos.filter(({ deLejos }) => !deLejos).slice(0, entran);
		const lejos = vivos.filter(({ deLejos }) => deLejos);
		return total + (turnos * [...cerca, ...lejos].reduce((suma, { daño }) => suma + daño, 0));
	}, 0);
	return perdida / Math.max(1, dañoParaMatar(jugador) + curacionQueLleva(jugador));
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

/** Los vecinos de cada tile ya preguntado: no cambian mientras exista el mapa, y buscarlos era un tercio de lo que tarda una pelea del prudente. */
const VECINOS = new WeakMap<Tile, Tile[]>();

function vecinos(tile: Tile): Tile[] {
	const guardados = VECINOS.get(tile) ?? Mapa.obtenerTilesAdyacentes(tile.posicion);
	VECINOS.set(tile, guardados);
	return guardados;
}

/** Un paso estrecho: una puerta (o un tile `ESTRECHO`), un tile caminable con dos vecinos caminables o un hueco en una pared (cerrado a los dos lados). */
export function esPasoEstrecho(jugador: Entidad, tile: Tile): boolean {
	if (!caminable(jugador, tile)) return false;
	if (tile.terreno.flags.has('ESTRECHO') || tile.terreno.abrir) return true;
	if (vecinos(tile).filter((vecino) => caminable(jugador, vecino)).length === 2) return true;
	const { x, y, z } = obtenerGlobal(tile.posicion);
	const abierto = (dx: number, dy: number): boolean => caminable(jugador, Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z })));
	const [oeste, este, norte, sur] = [abierto(-1, 0), abierto(1, 0), abierto(0, -1), abierto(0, 1)];
	return oeste === este && norte === sur && oeste !== norte;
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
