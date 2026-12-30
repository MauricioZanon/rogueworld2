import type { DatosReceta } from '../../src/datos/esquemas/recetas';
import Acciones from '../../src/entidades/acciones/Acciones';
import { frascoVacioDe, motivoParaNoLlenar } from '../../src/entidades/acciones/Llenar';
import Actor from '../../src/entidades/Actor';
import { itemParaCurar } from '../../src/entidades/AI-states/consumibles';
import { enemigosALaVista } from '../../src/entidades/AI-states/percepcion';
import { Actividades, IdActividad, OpcionesDeActividad } from '../../src/entidades/actividades/Actividades';
import { CANSANCIO_PARA_DORMIR } from '../../src/entidades/actividades/dormir';
import { aguaDe } from '../../src/entidades/agua';
import { cantidadQueEntra, contenedorDe } from '../../src/entidades/contenedores';
import { itemsCercanos, lugaresParaConstruir, motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import type { Cualidad } from '../../src/entidades/cualidades';
import { partesDe, tiempoParaCurarse } from '../../src/entidades/cuerpo';
import { motivoParaNoArrojar } from '../../src/entidades/distancia';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import Entidad from '../../src/entidades/Entidad';
import { itemEn, motivoParaNoEquipar, ranuraDe } from '../../src/entidades/equipo';
import { sonEnemigos } from '../../src/entidades/Facciones';
import { herramientaPara } from '../../src/entidades/herramientas';
import { cantidadQuePuedeCargar, pesoCargado } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { motivoParaNoRecolectar, Recurso, recursosDe } from '../../src/entidades/recoleccion';
import { cambiarSigilo, loDescubrio, motivoParaNoAndarSigiloso } from '../../src/entidades/sigilo';
import { Stats } from '../../src/entidades/stats/stats';
import { calorCercano, partesDeLaSensacion } from '../../src/entidades/temperatura/temperatura';
import { esPeligroso, puedePisar } from '../../src/entidades/transitabilidad';
import { Direcciones } from '../../src/mapa/Direcciones';
import { estaTechado, tieneApoyo } from '../../src/mapa/habitaciones';
import { LOCACIONES_DEL_INICIO } from '../../src/mapa/locaciones/locacionesDelInicio';
import Mapa from '../../src/mapa/Mapa';
import { distanciaEntre, obtenerGlobal, obtenerLocal, PosicionGlobal, PosicionLocal, sonIguales } from '../../src/mapa/Posicion';
import type Tile from '../../src/mapa/Tile';
import { aStar } from '../../src/utils/path-finding/AStar';
import { diaDeJuego, estacionEn, fechaDelJuego, horaDelDia } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import BotAI, { riesgo, VENTAJA_QUE_ALCANZA } from './BotAI';

/**
 * El bot que vive solo (BSV-1 de `specs/archivo/65-balance-de-supervivencia.md`): el que juega los días del simulador (`simuladorDeDias.ts`). Decide con
 * lo que sabría el jugador (lo que ve ahora y lo que recuerda haber visto) y solo hace cosas con `Acciones` y las actividades.
 *
 * Lo que hace, por orden: pelear o huir (el prudente de `BotAI`), curarse, calentarse, beber, comer, dormir de noche al lado de un fuego y,
 * de día, trabajar: las herramientas de piedra, una fogata cerca del agua, comida, un techo y ropa. No entra a las locaciones ni
 * comercia. Dos políticas:
 * - `al_dia`: junta la comida del día y no guarda.
 * - `previsor`: desde el fin del verano llena una despensa con comida que dura, hasta tener la de `DIAS_DE_RESERVA`.
 */

export type PoliticaDeSupervivencia = 'previsor' | 'al_dia';
export const POLITICAS_DE_SUPERVIVENCIA: readonly PoliticaDeSupervivencia[] = ['previsor', 'al_dia'];

/** Lo que come en un día, en minutos de hambre: 16 horas despierto y 8 durmiendo. */
export const HAMBRE_POR_DIA = 1200;
/** Los días de comida que quiere guardar el previsor (la decisión de la spec). */
export const DIAS_DE_RESERVA = 30;
/** Desde qué día del verano junta reservas el previsor. */
const DIA_EN_QUE_EMPIEZA_A_GUARDAR = 15;
/** Con cuánta hambre, sed y frío (en minutos) se ocupa de eso. */
const HAMBRE_PARA_COMER = 240;
const SED_PARA_BEBER = 300;
const FRIO_PARA_CALENTARSE = 60;
const CALOR_PARA_IRSE = 40;
/** Con esta sensación térmica (sin el fuego) o más, no necesita dormir ni descansar al lado de uno. */
const TEMPERATURA_SIN_FUEGO = 10;
/** El fuego más lejos que esto no le sirve: prende otro. */
const DISTANCIA_AL_FUEGO = 60;
const CERCA_DE_LA_BASE = 150;
/** Cada cuántos tiles vuelve a anotar lo que ve. */
const PASOS_ENTRE_MIRADAS = 6;
/** Cuántos pasos camina por día buscando comida, como mucho: el resto del día trabaja en la base o descansa. */
const PASOS_POR_DIA = 600;
/** Un lugar con enemigos que no puede vencer se evita estos tiles alrededor. */
const RADIO_DEL_PELIGRO = 35;
/** Lo que construyó otro, si no se ve a nadie pacífico. */
const RADIO_DE_LO_CONSTRUIDO = 14;
/** Los puntos adonde explora están a esta distancia: ve casi 20 tiles para cada lado. */
const PASO_DE_EXPLORACION = 28;
/** Cuánto pesa, al explorar, no alejarse de la base (o del inicio) frente a caminar poco. */
const APEGO = 1.5;
/** El peligro crece con la distancia al inicio (`docs/niveles-del-mundo.md`): más lejos que esto no explora, salvo que no tenga de dónde beber. */
const DISTANCIA_SEGURA = 125;
/** Más riesgo que este (`riesgo` de `BotAI`) y no caza al animal. */
const RIESGO_PARA_CAZAR = 0.3;
/** Con menos vida que esto no caza y, con menos que la otra, descansa. */
const VIDA_PARA_CAZAR = 0.85;
const VIDA_PARA_SEGUIR = 0.85;
/** Con esta sed o esta hambre no se queda descansando. */
const SED_URGENTE = 720;
const HAMBRE_URGENTE = 1440;
/** Con esta hambre, busca comida aunque todavía no tenga base. */
const HAMBRE_SIN_BASE = 720;
/** Cuántas veces por día busca milenrama: si no puede juntarla (los brazos no le dan), no recorre el mundo. */
const BUSQUEDAS_DE_MILENRAMA = 3;
const DIAS_PARA_VOLVER = 3;
const TURNOS_DE_CAZA = 60;
/** Los kilos libres que quiere al salir a buscar comida. */
const PESO_PARA_LA_COMIDA = 6;
/** La aldea que está siempre cerca del inicio, y dónde acampa el que bebe de su pozo: entre ella y el claro. */
const ALDEA = LOCACIONES_DEL_INICIO.find(({ tipo }) => tipo === 'village').centro;
const DISTANCIA_A_LA_ALDEA = 28;
const CAMPAMENTO = obtenerLocal({ ...obtenerGlobal(ALDEA), x: obtenerGlobal(ALDEA).x - DISTANCIA_A_LA_ALDEA });
const MS_POR_MINUTO = 60_000;
const MS_POR_HORA = 60 * MS_POR_MINUTO;

const CARNE_CRUDA = ['chunk_of_raw_meat', 'chunk_of_raw_fish'];
const COCINAR: Readonly<Record<string, string>> = { chunk_of_raw_meat: 'piece_of_roasted_meat', chunk_of_raw_fish: 'piece_of_roasted_fish' };
const FEATURES: Readonly<Record<string, Cosa>> = {
	berry_bush: 'bayas', wild_onion: 'cebollas', yarrow_plant: 'milenrama', loose_stones: 'piedras', campfire: 'fuego', snare: 'lazo', sprung_snare: 'lazo',
};
const MUROS = ['wooden_wall', 'brick_wall', 'iron_fence', 'palisade'];
const DE_COMER: readonly Cosa[] = ['cadaver', 'bayas', 'cebollas', 'comida'];

/** Lo que el bot anota de lo que ve. */
type Cosa = 'agua' | 'barro' | 'bayas' | 'cebollas' | 'milenrama' | 'piedras' | 'arbol' | 'fuego' | 'lazo' | 'cadaver' | 'comida' | 'rama' | 'piedra' | 'tronco' | 'cuero';
type Conocido = { cosa: Cosa, posicion: PosicionLocal, x: number, y: number };

/** Adónde va y qué hace al llegar (al lado, o en el lugar). */
type Tarea = { destino: PosicionLocal, encima: boolean, alLlegar: (jugador: Entidad) => boolean | null, pasos: number, limite: number };

/** Lo que decidió: `true` si consumió el turno, `false` si empezó una actividad, `null` si no había nada que hacer. */
type Decision = boolean | null;

export default class SupervivienteAI {

	public readonly politica: PoliticaDeSupervivencia;
	/** Dónde vive: el fuego al que vuelve a dormir. */
	public base?: PosicionLocal;
	public despensa?: PosicionLocal;
	/** Los minutos de hambre que quita lo que tenía la despensa la última vez que la vio. */
	public guardado = 0;
	public pasosDeHoy = 0;
	private busquedasDeHoy = 0;

	/** Dónde empezó: hasta tener una base, explora alrededor. */
	private inicio?: PosicionLocal;
	private readonly conocidos = new Map<string, Conocido>();
	private readonly descartados = new Map<string, number>();
	/** Los lugares que ya recorrió, con el día: a los `DIAS_PARA_VOLVER` puede haber algo nuevo. */
	private readonly explorados = new Map<string, number>();
	private peligros: { x: number, y: number, hasta: number, radio: number }[] = [];
	private tarea?: Tarea;
	private camino: PosicionGlobal[] = [];
	private destinoDelCamino?: PosicionLocal;
	private pelea?: BotAI;
	private presa?: { animal: Entidad, turnos: number };
	private ultimaMirada?: { posicion: PosicionLocal, momento: number };
	private dia = -1;
	/** Si sabe dónde está el pozo de la aldea del inicio. */
	private readonly conoceElPozo: boolean;

	/** Con `pozo`, sabe lo que cualquiera que ya jugó una partida: que al este del inicio hay una aldea con un pozo. Sin él, bebe de los lagos. */
	public constructor(politica: PoliticaDeSupervivencia = 'previsor', { pozo = true }: { pozo?: boolean } = {}) {
		this.politica = politica;
		this.conoceElPozo = pozo;
	}

	/** Su turno: hace algo (`true` si lo consumió) o empieza una actividad (`false`). Nunca se queda sin decidir: si no, espera. */
	public actuar(jugador: Entidad): boolean {
		if (diaDeJuego() !== this.dia) {
			this.dia = diaDeJuego();
			this.pasosDeHoy = 0;
			this.busquedasDeHoy = 0;
		}
		this.inicio ??= { ...jugador.posicion };
		this.mirar(jugador);
		return this.decidir(jugador) ?? Acciones.esperar(jugador);
	}

	private decidir(jugador: Entidad): Decision {
		const enemigos = enemigosALaVista(jugador);
		if (enemigos.length) return this.pelear(jugador, enemigos);
		this.pelea = undefined;
		const curado = this.curarse(jugador);
		if (curado !== null) return curado;
		const reposo = this.reponerse(jugador);
		if (reposo !== null) return reposo;
		if (this.presa) {
			const cazo = this.cazar(jugador);
			if (cazo !== null) return cazo;
		}
		const enTarea = this.seguirConLaTarea(jugador);
		if (enTarea !== null) return enTarea;
		return this.refrescarse(jugador) ?? this.calentarse(jugador) ?? this.beber(jugador) ?? this.comer(jugador) ?? this.dormir(jugador) ?? this.trabajar(jugador) ?? this.descansar(jugador);
	}

	/** Anota lo que ve (si caminó desde la última vez): dónde hay agua, plantas, árboles y lo que le sirve del suelo. */
	public mirar(jugador: Entidad): void {
		const ahora = Tiempo.obtenerTranscurrido();
		const ultima = this.ultimaMirada;
		if (ultima && ahora - ultima.momento < MS_POR_HORA && distanciaEntre(ultima.posicion, jugador.posicion) < PASOS_ENTRE_MIRADAS) return;
		this.volverAMirar(jugador);
	}

	private volverAMirar(jugador: Entidad): void {
		this.ultimaMirada = { posicion: { ...jugador.posicion }, momento: Tiempo.obtenerTranscurrido() };
		let construido: { x: number, y: number } | undefined;
		let habitado = false;
		jugador.visionComp.tilesVisibles?.forEach((tile) => {
			const { x, y } = obtenerGlobal(tile.posicion);
			const clave = `${ x },${ y }`;
			// Lo que construyó otro (una cabaña, unas ruinas) no se explora: salvo que viva alguien pacífico.
			if (MUROS.includes(tile.terreno.id)) construido ??= { x, y };
			const otro = tile.actorVisible;
			if (otro && otro !== jugador && !otro.flags.has('ANIMAL') && !sonEnemigos(otro, jugador)) habitado = true;
			const cosa = queEs(tile);
			if (cosa) {
				this.conocidos.set(clave, { cosa, posicion: tile.posicion, x, y });
			} else {
				this.conocidos.delete(clave);
			}
		});
		if (construido && !habitado && (!this.base || distanciaEntre(jugador.posicion, this.base) > 50)) this.evitar(construido.x, construido.y, Infinity, RADIO_DE_LO_CONSTRUIDO);
		if (habitado) this.olvidarPeligros(jugador);
		const { x, y } = obtenerGlobal(jugador.posicion);
		this.explorados.set(claveDeExploracion(x, y), this.dia);
	}

	private evitar(x: number, y: number, dias: number, radio = RADIO_DEL_PELIGRO): void {
		if (!this.esPeligroso(x, y)) this.peligros.push({ x, y, hasta: this.dia + dias, radio });
	}

	/** Donde vive gente (una aldea) no hay nada que evitar. */
	private olvidarPeligros(jugador: Entidad): void {
		const { x, y } = obtenerGlobal(jugador.posicion);
		this.peligros = this.peligros.filter((peligro) => peligro.radio === RADIO_DEL_PELIGRO || Math.max(Math.abs(peligro.x - x), Math.abs(peligro.y - y)) > 60);
	}

	// ---- Peligro y heridas ----

	private pelear(jugador: Entidad, enemigos: readonly Entidad[]): boolean {
		this.tarea = undefined;
		this.presa = undefined;
		if (jugador.sigiloso) cambiarSigilo(jugador, false);
		if (!this.pelea) {
			if (riesgo(jugador, enemigos) > RIESGO_PARA_CAZAR) {
				const { x, y } = obtenerGlobal(enemigos[0].posicion);
				this.evitar(x, y, 5);
				// Si todavía no lo descubrieron, se va por donde vino.
				const salida = enemigos.some((enemigo) => loDescubrio(enemigo, jugador)) ? undefined : this.salidaDe(jugador, enemigos[0]);
				const paso = salida && this.pasoHacia(jugador, salida);
				if (paso) return paso;
			}
			// Al que es más rápido (un lobo) no se le escapa: huir es cansarse y que le pegue por la espalda.
			const masRapido = enemigos.some((enemigo) => Stats.valor(enemigo, 'velocidad') > Stats.valor(jugador, 'velocidad') * VENTAJA_QUE_ALCANZA);
			this.pelea = new BotAI('prudente', masRapido ? {} : { salida: this.salidaDe(jugador, enemigos[0]) });
		}
		return this.pelea.actuar(jugador);
	}

	/** Por dónde se va de una pelea: lejos del enemigo, por un lugar que se pisa. */
	private salidaDe(jugador: Entidad, enemigo: Entidad): PosicionLocal | undefined {
		const yo = obtenerGlobal(jugador.posicion);
		const el = obtenerGlobal(enemigo.posicion);
		const largo = Math.max(1, Math.hypot(yo.x - el.x, yo.y - el.y));
		for (const distancia of [18, 14, 10]) {
			const lejos = obtenerLocal({ x: Math.round(yo.x + ((yo.x - el.x) / largo * distancia)), y: Math.round(yo.y + ((yo.y - el.y) / largo * distancia)), z: yo.z });
			if (seRecuerda(jugador, lejos) && sePisa(jugador, Mapa.obtenerTile(lejos))) return lejos;
		}
		return undefined;
	}

	/** Se trata con lo que lleva; lo que falta (una venda, una férula, milenrama), lo hace o lo junta. */
	private curarse(jugador: Entidad): Decision {
		const activos = Efectos.activos(jugador).map(({ id }) => id);
		const tiene = (...ids: string[]): boolean => ids.some((id) => activos.includes(id));
		if (tiene('bleeding', 'fractured', 'wounded', 'infected', 'septic', 'poisoned')) {
			const item = itemParaCurar(jugador, jugador);
			if (item) return Acciones.usar(jugador, item);
		}
		if (tiene('fractured')) {
			const hecha = this.hacer(jugador, 'splint') ?? this.juntarPara(jugador, { branch: 2, plant_fiber: 2 });
			if (hecha !== null) return hecha;
		}
		// Lo lastimado sana mejor vendado.
		const lastimada = partesDe(jugador).some(({ id }) => (tiempoParaCurarse(jugador, id) ?? 0) > 24 * MS_POR_HORA);
		const vendas = cuantos(jugador, 'bandage');
		if (lastimada && !tiene('tended') && vendas > 0) return Acciones.usar(jugador, deId(jugador, 'bandage')) || null;
		if (vendas === 0 && (tiene('bleeding') || lastimada)) {
			const hecha = this.hacer(jugador, 'bandage');
			if (hecha !== null) return hecha;
		}
		if (tiene('wounded', 'infected', 'septic') && !this.tarea && this.busquedasDeHoy++ < BUSQUEDAS_DE_MILENRAMA) return this.irPor(jugador, ['milenrama'], 120);
		return null;
	}

	/** Después de una pelea, descansa donde está antes de seguir: con la vida a medias, la próxima lo mata. */
	private reponerse(jugador: Entidad): Decision {
		const apurado = (Necesidades.carencia(jugador, 'thirst') ?? 0) >= SED_URGENTE || (Necesidades.carencia(jugador, 'hunger') ?? 0) >= HAMBRE_URGENTE
			|| (Necesidades.carencia(jugador, 'cold') ?? 0) >= FRIO_PARA_CALENTARSE || (Necesidades.carencia(jugador, 'heat') ?? 0) >= CALOR_PARA_IRSE;
		if (apurado || fraccionDeVida(jugador) >= VIDA_PARA_SEGUIR) return null;
		if (jugador.sigiloso) cambiarSigilo(jugador, false);
		this.presa = undefined;
		return this.beber(jugador) ?? this.comer(jugador) ?? this.dormir(jugador) ?? this.esperar(jugador, MS_POR_HORA);
	}

	// ---- Ir de un lado al otro ----

	/** Un paso hacia el destino por lo que recuerda (lo que no vio lo supone transitable), o `null` si no llega. */
	private pasoHacia(jugador: Entidad, destino: PosicionLocal): Decision {
		if (!this.destinoDelCamino || !sonIguales(this.destinoDelCamino, destino) || !this.sirveElCamino(jugador)) {
			this.camino = this.caminoA(jugador, destino) ?? [];
			this.destinoDelCamino = { ...destino };
		}
		const siguiente = this.camino.shift();
		if (!siguiente) return null;
		this.pasosDeHoy++;
		const direccion = Direcciones.obtenerDireccionDesde(jugador.posicion, obtenerLocal(siguiente));
		if (direccion && Acciones.bump(jugador, direccion)) {
			// Abrir una puerta no lo mueve: el paso queda para el próximo turno.
			if (distanciaEntre(jugador.posicion, obtenerLocal(siguiente)) > 0) this.camino.unshift(siguiente);
			return true;
		}
		this.destinoDelCamino = undefined;
		return null;
	}

	private sirveElCamino(jugador: Entidad): boolean {
		const [siguiente] = this.camino;
		if (!siguiente || distanciaEntre(jugador.posicion, obtenerLocal(siguiente)) !== 1) return false;
		const tile = Mapa.obtenerTile(obtenerLocal(siguiente));
		return !tile.actorVisible && sePisa(jugador, tile);
	}

	private caminoA(jugador: Entidad, destino: PosicionLocal): PosicionGlobal[] | null {
		const lejos = distanciaEntre(jugador.posicion, destino);
		const opciones = {
			actor: jugador,
			maxNodos: Math.min(20_000, 1500 + (lejos * 100)),
			abrePuertas: true,
			puedePasar: (tile: Tile) => !tile.actorVisible && !esPeligroso(jugador, tile),
			supuesto: (posicion: PosicionGlobal) => !seRecuerda(jugador, obtenerLocal(posicion)),
		};
		return aStar(obtenerGlobal(jugador.posicion), obtenerGlobal(destino), opciones);
	}

	/** Se pone en camino: al llegar (al lado, o `encima`) hace lo que dice la tarea. */
	private ir(jugador: Entidad, destino: PosicionLocal, alLlegar: Tarea['alLlegar'], encima = false): Decision {
		this.tarea = { destino: { ...destino }, encima, alLlegar, pasos: 0, limite: 20 + (distanciaEntre(jugador.posicion, destino) * 4) };
		return this.seguirConLaTarea(jugador);
	}

	private seguirConLaTarea(jugador: Entidad): Decision {
		const { tarea } = this;
		if (!tarea) return null;
		const distancia = distanciaEntre(jugador.posicion, tarea.destino);
		if (distancia === 0 || (!tarea.encima && distancia === 1)) {
			this.tarea = undefined;
			return tarea.alLlegar(jugador);
		}
		// Lo urgente primero: el frío y la sed no esperan a que termine de juntar bayas.
		if (tarea.pasos++ > tarea.limite) {
			this.descartar(tarea.destino);
			this.tarea = undefined;
			return null;
		}
		const meta = tarea.encima ? tarea.destino : this.alLadoDe(jugador, tarea.destino);
		const paso = meta && this.pasoHacia(jugador, meta);
		if (paso === null || paso === undefined) {
			this.descartar(tarea.destino);
			this.tarea = undefined;
			return null;
		}
		return paso;
	}

	/** Un tile al lado del destino que se pise (o el destino mismo si se pisa y no quema): el más cercano. */
	private alLadoDe(jugador: Entidad, destino: PosicionLocal): PosicionLocal | null {
		if (this.destinoDelCamino && this.camino.length && distanciaEntre(this.destinoDelCamino, destino) <= 1) return this.destinoDelCamino;
		if (!seRecuerda(jugador, destino)) return destino;
		const candidatos = [Mapa.obtenerTile(destino), ...Mapa.obtenerTilesAdyacentes(destino)].filter((tile) => sePisa(jugador, tile) && !tile.actorVisible);
		return masCercanoA(jugador.posicion, candidatos.map(({ posicion }) => posicion));
	}

	private descartar(posicion: PosicionLocal): void {
		const { x, y } = obtenerGlobal(posicion);
		this.destinoDelCamino = undefined;
		// Al pozo se vuelve: si no llegó, es que había alguien en el camino.
		if (this.conoceElPozo && distanciaEntre(posicion, ALDEA) <= 1) return;
		this.descartados.set(`${ x },${ y }`, this.dia + 2);
		this.explorados.set(claveDeExploracion(x, y), this.dia);
	}

	// ---- Lo que conoce ----

	/** Lo conocido más cercano de esas cosas, a esa distancia o menos y lejos de los peligros. */
	private masCercano(jugador: Entidad, cosas: readonly Cosa[], maximo = Infinity): Conocido | null {
		const { x, y } = obtenerGlobal(jugador.posicion);
		let mejor: Conocido | null = null;
		let mejorDistancia = maximo + 1;
		this.conocidos.forEach((conocido, clave) => {
			if (!cosas.includes(conocido.cosa)) return;
			const distancia = Math.max(Math.abs(conocido.x - x), Math.abs(conocido.y - y));
			if (distancia >= mejorDistancia || (this.descartados.get(clave) ?? -1) >= this.dia || this.esPeligroso(conocido.x, conocido.y)) return;
			mejor = conocido;
			mejorDistancia = distancia;
		});
		return mejor;
	}

	private esPeligroso(x: number, y: number): boolean {
		// En la aldea hay guardias: si es de donde bebe, siempre puede volver.
		if (this.conoceElPozo && distanciaEntre(obtenerLocal({ x, y, z: 0 }), ALDEA) <= DISTANCIA_A_LA_ALDEA) return false;
		return this.peligros.some((peligro) => peligro.hasta >= this.dia && Math.max(Math.abs(peligro.x - x), Math.abs(peligro.y - y)) < peligro.radio);
	}

	/** Va a la cosa más cercana y la junta: la recolecta, o la levanta del suelo. */
	private irPor(jugador: Entidad, cosas: readonly Cosa[], maximo = Infinity): Decision {
		const conocido = this.masCercano(jugador, cosas, maximo);
		if (!conocido) return null;
		return this.ir(jugador, conocido.posicion, (actor) => {
			const tile = Mapa.obtenerTile(conocido.posicion);
			const recurso = recursosDe(tile)[0];
			if (recurso && !motivoParaNoRecolectar(actor, tile, recurso)) return this.recolectar(actor, tile, recurso);
			const item = tile.itemsVisibles.find((otro) => cosas.includes(queItemEs(otro)) && cantidadQuePuedeCargar(actor, otro, 1) > 0);
			if (item && Acciones.recoger(actor, item, cantidadQuePuedeCargar(actor, item, 1), tile)) return true;
			this.descartar(conocido.posicion);
			return null;
		});
	}

	private recolectar(jugador: Entidad, tile: Tile, recurso: Recurso): Decision {
		const { parte, definicion, cual } = recurso;
		this.ultimaMirada = undefined;
		return this.empezar(jugador, 'recolectar', { origen: tile.posicion, parte, recurso: definicion.id, cual });
	}

	/** Camina a un lugar que no conoce: el más cercano a donde está y a su base. Si le falta el agua, primero al pozo de la aldea. */
	private explorar(jugador: Entidad): Decision {
		const faltaElAgua = !this.masCercano(jugador, ['agua']);
		if (this.conoceElPozo && faltaElAgua && distanciaEntre(jugador.posicion, ALDEA) > 10) return this.ir(jugador, ALDEA, () => null);
		const { x, y } = obtenerGlobal(jugador.posicion);
		const centro = obtenerGlobal(this.base ?? this.inicio);
		const inicio = obtenerGlobal(this.inicio);
		const seguro = (punto: { x: number, y: number }): boolean => Math.max(Math.abs(punto.x - inicio.x), Math.abs(punto.y - inicio.y)) <= DISTANCIA_SEGURA;
		const [cx, cy] = [Math.round(x / PASO_DE_EXPLORACION), Math.round(y / PASO_DE_EXPLORACION)];
		let mejor: { x: number, y: number } | null = null;
		let menor = Infinity;
		for (let radio = 1; radio <= 6 && !mejor; radio++) {
			for (let dx = -radio; dx <= radio; dx++) {
				for (let dy = -radio; dy <= radio; dy++) {
					const punto = { x: (cx + dx) * PASO_DE_EXPLORACION, y: (cy + dy) * PASO_DE_EXPLORACION };
					if ((this.explorados.get(claveDeExploracion(punto.x, punto.y)) ?? -Infinity) > this.dia - DIAS_PARA_VOLVER || this.esPeligroso(punto.x, punto.y)) continue;
					if ((!faltaElAgua || this.conoceElPozo) && !seguro(punto)) continue;
					const costo = Math.hypot(punto.x - x, punto.y - y) + (APEGO * Math.hypot(punto.x - centro.x, punto.y - centro.y));
					if (costo >= menor) continue;
					mejor = punto;
					menor = costo;
				}
			}
		}
		if (!mejor) return null;
		const destino = obtenerLocal({ ...mejor, z: 0 });
		this.explorados.set(claveDeExploracion(mejor.x, mejor.y), this.dia);
		return this.ir(jugador, destino, () => null);
	}

	// ---- Las necesidades ----

	/** Con calor, lejos del fuego hasta que se le pase. */
	private refrescarse(jugador: Entidad): Decision {
		const calor = Necesidades.carencia(jugador, 'heat') ?? 0;
		if (calor < CALOR_PARA_IRSE) return null;
		const lugar = this.lejosDelFuego(jugador);
		if (lugar && calorCercano(jugador) > 0) return this.ir(jugador, lugar, () => this.esperar(jugador, MS_POR_HORA), true);
		return this.esperar(jugador, MS_POR_HORA);
	}

	/** Un tile a unos pasos del fuego: adonde no llega su calor. */
	private lejosDelFuego(jugador: Entidad): PosicionLocal | null {
		const lugares = tilesAlrededor(jugador.posicion, 6).filter((tile) => sePisa(jugador, tile) && !tile.actorVisible && !tile.feature
			&& tilesAlrededor(tile.posicion, 4).every(({ feature }) => !feature?.calor));
		return masCercanoA(jugador.posicion, lugares.map(({ posicion }) => posicion));
	}

	/** Si al lado del fuego haría demasiado calor: con el aire y lo que lleva puesto ya está bien. */
	private sobraElFuego(jugador: Entidad): boolean {
		const { aire, abrigo } = partesDeLaSensacion(jugador);
		return aire + abrigo > TEMPERATURA_SIN_FUEGO;
	}

	/** Con frío, al fuego: el que conoce cerca, o uno nuevo donde está. */
	private calentarse(jugador: Entidad): Decision {
		const frio = Necesidades.carencia(jugador, 'cold') ?? 0;
		if (calorCercano(jugador) > 0) return frio > 5 ? this.esperar(jugador, MS_POR_HORA / 2) : null;
		return frio >= FRIO_PARA_CALENTARSE ? this.irAlFuego(jugador, () => this.esperar(jugador, MS_POR_HORA)) : null;
	}

	/** Va al lado de un fuego y hace eso; si no hay uno cerca, lo prende. */
	private irAlFuego(jugador: Entidad, alLlegar: Tarea['alLlegar']): Decision {
		const fuego = this.masCercano(jugador, ['fuego'], DISTANCIA_AL_FUEGO);
		if (fuego) {
			if (distanciaEntre(jugador.posicion, fuego.posicion) <= 1) return alLlegar(jugador);
			return this.ir(jugador, fuego.posicion, alLlegar);
		}
		return this.prenderFuego(jugador);
	}

	private prenderFuego(jugador: Entidad): Decision {
		const hecho = this.hacer(jugador, 'campfire');
		if (hecho !== null) return hecho;
		return this.juntarPara(jugador, this.materialesDelFuego(jugador));
	}

	private materialesDelFuego(jugador: Entidad): Record<string, number> {
		const conRamas = cuantos(jugador, 'log') === 0 && (!conQue(jugador, 'TALAR') || cuantos(jugador, 'branch') >= 5);
		return conRamas ? { stone: 3, branch: 5 } : { stone: 3, log: 1 };
	}

	private beber(jugador: Entidad): Decision {
		const sed = Necesidades.carencia(jugador, 'thirst') ?? 0;
		const agua = this.masCercano(jugador, ['agua'], sed >= SED_PARA_BEBER * 2 ? Infinity : 200);
		if (agua && distanciaEntre(jugador.posicion, agua.posicion) <= 2 && sed >= SED_PARA_BEBER / 3) return this.beberDe(jugador, agua.posicion);
		if (sed < SED_PARA_BEBER) return null;
		// Lejos del agua, de lo que lleva.
		if (!agua || distanciaEntre(jugador.posicion, agua.posicion) > 40) {
			const frasco = deId(jugador, 'flask_of_water') ?? deId(jugador, 'flask_of_unboiled_water');
			if (frasco) return this.empezar(jugador, 'beber', { item: frasco.idInstancia });
		}
		if (agua) return this.beberDe(jugador, agua.posicion);
		if (sed >= SED_PARA_BEBER * 2) {
			const barro = this.masCercano(jugador, ['barro'], 200);
			if (barro) return this.beberDe(jugador, barro.posicion);
		}
		return this.explorar(jugador);
	}

	private beberDe(jugador: Entidad, posicion: PosicionLocal): Decision {
		return this.ir(jugador, posicion, (actor) => {
			const bebe = this.empezar(actor, 'beber', { origen: posicion });
			if (bebe === null) this.descartar(posicion);
			return bebe;
		});
	}

	/** Llena los frascos vacíos si está al lado del agua. */
	private llenarFrascos(jugador: Entidad): Decision {
		const frasco = frascoVacioDe(jugador);
		if (!frasco) return null;
		const tile = Mapa.obtenerTilesAdyacentes(jugador.posicion).find((otro) => !motivoParaNoLlenar(jugador, frasco, otro));
		return tile && Acciones.llenar(jugador, frasco, tile) ? true : null;
	}

	private comer(jugador: Entidad): Decision {
		const hambre = Necesidades.carencia(jugador, 'hunger') ?? 0;
		if (hambre < HAMBRE_PARA_COMER) return null;
		const cocido = this.cocinar(jugador);
		if (cocido !== null) return cocido;
		const comidas = comidasDe(jugador).filter((item) => !CARNE_CRUDA.includes(item.id) || hambre >= 1440);
		const comida = comidas.filter((item) => alivioDe(item) <= hambre + 60).sort((a, b) => cuantoDura(a) - cuantoDura(b))[0] ?? (hambre >= 720 ? comidas[0] : undefined);
		if (comida) {
			if (comida.usoComp.tiempo !== undefined) return this.empezar(jugador, 'comer', { item: comida.idInstancia });
			return Acciones.usar(jugador, comida) || null;
		}
		// De la despensa, para varios días.
		if (this.despensa && this.guardado > 0) return this.ir(jugador, this.despensa, (actor) => this.sacarDeLaDespensa(actor));
		// Lo congelado se descongela al lado del fuego.
		if (jugador.inventarioComp.items.some((item) => alivioDe(item) > 0 && item.congelado)) return this.irAlFuego(jugador, () => this.esperar(jugador, MS_POR_HORA));
		return null;
	}

	/** Asa la carne cruda que lleva, si está al lado del fuego o lo tiene cerca. */
	private cocinar(jugador: Entidad): Decision {
		const cruda = jugador.inventarioComp.items.find((item) => CARNE_CRUDA.includes(item.id) && !item.podrido);
		if (!cruda) return null;
		if (cruda.congelado) return this.irAlFuego(jugador, () => this.esperar(jugador, MS_POR_HORA));
		return this.hacer(jugador, COCINAR[cruda.id]) ?? this.irAlFuego(jugador, () => this.hacer(jugador, COCINAR[cruda.id]));
	}

	private sacarDeLaDespensa(jugador: Entidad): Decision {
		const tile = Mapa.obtenerTile(this.despensa);
		if (!contenedorDe(tile)) {
			this.despensa = undefined;
			return null;
		}
		const comida = [...tile.items].filter((item) => alivioDe(item) > 0 && !item.podrido).sort((a, b) => cuantoDura(a) - cuantoDura(b))[0];
		this.guardado = comida ? minutosDe(tile.items) : 0;
		if (!comida) return null;
		const cantidad = Math.min(comida.cantidad, Math.ceil(HAMBRE_POR_DIA / alivioDe(comida)), cantidadQuePuedeCargar(jugador, comida, 1));
		return cantidad > 0 && Acciones.recoger(jugador, comida, cantidad, tile) ? true : null;
	}

	/** De noche (o rendido), al lado del fuego de la base, o de uno que prende donde está. */
	private dormir(jugador: Entidad): Decision {
		const cansancio = Necesidades.carencia(jugador, 'fatigue') ?? 0;
		const hora = horaDelDia();
		const deNoche = hora >= 20 || hora < 5;
		if (!deNoche && cansancio < 960) return null;
		const acostarse = (actor: Entidad): Decision => {
			if ((Necesidades.carencia(actor, 'fatigue') ?? 0) < CANSANCIO_PARA_DORMIR) return this.empezar(actor, 'esperar', { objetivo: 'amanecer' });
			return this.empezar(actor, 'dormir') ?? this.esperar(actor, MS_POR_HORA);
		};
		// En una noche templada, cerca de la base pero sin el calor del fuego.
		if (this.sobraElFuego(jugador) && calorCercano(jugador) > 0) {
			const fresco = this.lejosDelFuego(jugador);
			if (fresco) return this.ir(jugador, fresco, acostarse, true);
		}
		if (this.sobraElFuego(jugador) && (!this.base || distanciaEntre(jugador.posicion, this.base) <= 8)) return acostarse(jugador);
		if (this.base && distanciaEntre(jugador.posicion, this.base) <= CERCA_DE_LA_BASE && this.dondeDormir) {
			const lugar = this.dondeDormir;
			if (distanciaEntre(jugador.posicion, lugar) === 0) return acostarse(jugador);
			const va = this.ir(jugador, lugar, acostarse, true);
			if (va !== null) return va;
		}
		if (calorCercano(jugador) > 0) return acostarse(jugador);
		return this.irAlFuego(jugador, acostarse) ?? acostarse(jugador);
	}

	/** Al lado del fuego de la base: el lugar que techa. */
	private dondeDormir?: PosicionLocal;

	// ---- El trabajo del día ----

	private trabajar(jugador: Entidad): Decision {
		const frascos = this.llenarFrascos(jugador);
		if (frascos !== null) return frascos;
		return this.hacerHerramientas(jugador)
			?? this.fundarLaBase(jugador)
			?? this.buscarComida(jugador)
			?? this.mejorarLaBase(jugador)
			?? this.vestirse(jugador)
			?? this.conservar(jugador);
	}

	/** El cuchillo para carnear, el hacha para talar y el martillo para construir: lo que se hace el primer día. */
	private hacerHerramientas(jugador: Entidad): Decision {
		const faltan: [Cualidad, string, Record<string, number>][] = [
			['CARNEAR', 'stone_knife', { stone: 1, branch: 1, plant_fiber: 2 }],
			['TALAR', 'stone_axe', { stone: 2, branch: 1, plant_fiber: 3 }],
			['MARTILLAR', 'stone_hammer', { stone: 1, branch: 1, plant_fiber: 2 }],
		];
		for (const [cualidad, receta, materiales] of faltan) {
			if (conQue(jugador, cualidad)) continue;
			const hecha = this.hacer(jugador, receta) ?? this.juntarPara(jugador, materiales, 60);
			if (hecha !== null) return hecha;
		}
		return null;
	}

	/** Cuando conoce el agua, una fogata a pocos pasos: ahí vive. */
	private fundarLaBase(jugador: Entidad): Decision {
		if (this.base) return null;
		const agua = this.masCercano(jugador, ['agua']);
		if (!agua) return this.pasosDeHoy < PASOS_POR_DIA * 5 ? this.explorar(jugador) : null;
		// Con hambre, primero comida: la base puede esperar.
		if ((Necesidades.carencia(jugador, 'hunger') ?? 0) >= HAMBRE_SIN_BASE && this.pasosDeHoy < PASOS_POR_DIA) return null;
		// Los materiales, antes de ir: así no va y viene.
		const materiales = this.materialesDelFuego(jugador);
		if (Object.entries(materiales).some(([id, cantidad]) => cuantos(jugador, id) < cantidad) && !this.masCercano(jugador, ['fuego'], 20)) return this.juntarPara(jugador, materiales);
		// El pozo es de la aldea: acampa afuera, a unos pasos.
		const campamento = distanciaEntre(agua.posicion, ALDEA) < DISTANCIA_A_LA_ALDEA ? CAMPAMENTO : agua.posicion;
		if (distanciaEntre(jugador.posicion, campamento) > 12) return this.ir(jugador, campamento, () => null);
		const fuego = this.masCercano(jugador, ['fuego'], 20);
		if (!fuego) return this.prenderFuego(jugador);
		this.base = { ...fuego.posicion };
		const lugares = Mapa.obtenerTilesAdyacentes(fuego.posicion).filter((tile) => sePisa(jugador, tile) && !tile.feature);
		this.dondeDormir = masCercanoA(jugador.posicion, lugares.map(({ posicion }) => posicion)) ?? undefined;
		return null;
	}

	/** Los minutos de hambre que quiere tener: los del día, o las reservas del previsor cuando se acerca el frío. */
	private comidaQueQuiere(): number {
		const { dia } = fechaDelJuego();
		const estacion = estacionEn();
		const guarda = this.politica === 'previsor' && (estacion === 'otono' || (estacion === 'verano' && dia >= DIA_EN_QUE_EMPIEZA_A_GUARDAR));
		return guarda ? HAMBRE_POR_DIA * DIAS_DE_RESERVA : HAMBRE_POR_DIA;
	}

	private buscarComida(jugador: Entidad): Decision {
		const lleva = minutosDe(jugador.inventarioComp.items);
		if (lleva >= HAMBRE_POR_DIA * 2 && this.politica === 'previsor') {
			const guarda = this.guardar(jugador);
			if (guarda !== null) return guarda;
		}
		const hambriento = (Necesidades.carencia(jugador, 'hunger') ?? 0) >= HAMBRE_SIN_BASE;
		// Lo que cazó no se deja.
		const cadaver = this.irPor(jugador, ['cadaver'], 25);
		if (cadaver !== null) return cadaver;
		if (lleva + this.guardado >= this.comidaQueQuiere() || this.pasosDeHoy >= PASOS_POR_DIA * (hambriento ? 2 : 1)) return null;
		const aliviado = this.aliviarLaCarga(jugador);
		if (aliviado) return true;
		// Los animales a la vista primero: se van.
		const presa = this.elegirPresa(jugador);
		if (presa) {
			this.presa = { animal: presa, turnos: 0 };
			return this.cazar(jugador);
		}
		return this.irPor(jugador, DE_COMER, hambriento ? 150 : 60) ?? this.explorar(jugador);
	}

	/** Si no le entra comida, deja los troncos y las piedras que lleva: hay más. */
	private aliviarLaCarga(jugador: Entidad): boolean {
		if (Stats.valor(jugador, 'pesoMaximo') - pesoCargado(jugador) >= PESO_PARA_LA_COMIDA) return false;
		const deMas = deId(jugador, 'log') ?? deId(jugador, 'stone') ?? deId(jugador, 'branch');
		return !!deMas && Acciones.soltar(jugador, deMas);
	}

	/** El animal a la vista que puede matar y da carne: el jabalí pelea; los que huyen, si los tiene cerca. */
	private elegirPresa(jugador: Entidad): Entidad | null {
		if (!conQue(jugador, 'CARNEAR') || fraccionDeVida(jugador) < VIDA_PARA_CAZAR) return null;
		const animales = [...jugador.visionComp.tilesVisibles ?? []].map(({ actorVisible }) => actorVisible)
			.filter((otro): otro is Entidad => !!otro && otro !== jugador && otro.flags.has('ANIMAL') && !!otro.cadaver && otro.aiComp?.estaActivo !== false)
			.filter((otro) => (this.descartados.get(`presa ${ (otro as Actor).idInstancia }`) ?? -1) < this.dia && riesgo(jugador, [otro]) <= RIESGO_PARA_CAZAR);
		const posicion = masCercanoA(jugador.posicion, animales.map((animal) => animal.posicion));
		return animales.find((animal) => animal.posicion === posicion) ?? null;
	}

	/** Se acerca sin hacer ruido al que huye, le arroja lo que tiene y lo ataca; al que pelea, lo ataca. */
	private cazar(jugador: Entidad): Decision {
		const { animal, turnos } = this.presa;
		const distancia = animal.posicion ? distanciaEntre(jugador.posicion, animal.posicion) : Infinity;
		const visible = animal.posicion && jugador.visionComp.tilesVisibles?.has(Mapa.obtenerTile(animal.posicion));
		if (animal.aiComp?.estaActivo === false || !visible || turnos >= TURNOS_DE_CAZA) {
			this.dejarLaCaza(jugador, animal);
			return null;
		}
		this.presa.turnos++;
		const huye = !!animal.aiComp.distanciaDeHuida;
		if (huye && !jugador.sigiloso && !loDescubrio(animal, jugador) && !motivoParaNoAndarSigiloso(jugador)) cambiarSigilo(jugador, true);
		const tile = Mapa.obtenerTile(animal.posicion);
		if (distancia === 1) return Acciones.atacar(jugador, tile) || null;
		const arma = huye && distancia <= 5 ? jugador.inventarioComp.items.find((item) => ['stone_spear', 'stone'].includes(item.id) && !motivoParaNoArrojar(jugador, item, tile)) : undefined;
		if (arma && Acciones.arrojar(jugador, arma, tile)) return true;
		if (huye && loDescubrio(animal, jugador)) {
			this.dejarLaCaza(jugador, animal);
			return null;
		}
		const meta = this.alLadoDe(jugador, animal.posicion);
		const paso = meta && this.pasoHacia(jugador, meta);
		if (paso) return paso;
		this.dejarLaCaza(jugador, animal);
		return null;
	}

	private dejarLaCaza(jugador: Entidad, animal: Entidad): void {
		if (jugador.sigiloso) cambiarSigilo(jugador, false);
		this.descartados.set(`presa ${ (animal as Actor).idInstancia }`, this.dia);
		this.presa = undefined;
		this.destinoDelCamino = undefined;
		this.volverAMirar(jugador);
	}

	/** Un techo sobre donde duerme (un muro al lado lo sostiene), lazos para los conejos y, el previsor, la despensa. */
	private mejorarLaBase(jugador: Entidad): Decision {
		if (!this.base || !this.dondeDormir) return null;
		const cama = Mapa.obtenerTile(this.dondeDormir);
		if (!estaTechado(cama)) {
			if (!tieneApoyo(cama)) return this.construirEnLaBase(jugador, 'wooden_wall', { log: 3, plant_fiber: 4 }, (tile) => distanciaEntre(tile.posicion, cama.posicion) === 1);
			return this.construirEnLaBase(jugador, 'roof', { log: 2, branch: 4 }, (tile) => tile === cama);
		}
		if (this.politica === 'previsor' && !this.despensa) {
			return this.construirEnLaBase(jugador, 'pantry', { log: 5 }, (tile) => distanciaEntre(tile.posicion, this.base) > 1 && distanciaEntre(tile.posicion, cama.posicion) > 1);
		}
		return null;
	}

	/** Junta los materiales, vuelve a la base y lo construye en un tile de al lado que sirva. */
	private construirEnLaBase(jugador: Entidad, id: string, materiales: Record<string, number>, sirve: (tile: Tile) => boolean): Decision {
		if (Object.entries(materiales).some(([material, cantidad]) => cuantos(jugador, material) < cantidad)) return this.juntarPara(jugador, materiales, CERCA_DE_LA_BASE);
		const receta = RegistroDeRecetas.obtener(id);
		const cerca = distanciaEntre(jugador.posicion, this.base) <= 3;
		const lugar = cerca ? lugaresParaConstruir(jugador, receta).find(sirve) : undefined;
		if (lugar) return this.empezar(jugador, 'craftear', { receta: id, origen: lugar.posicion });
		// Desde cada tile alrededor de la base se alcanzan otros.
		const puestos = tilesAlrededor(this.base, 3).filter((tile) => sePisa(jugador, tile) && !tile.actorVisible && distanciaEntre(tile.posicion, jugador.posicion) > 0
			&& (this.descartados.get(`puesto ${ id } ${ tile.posicion.cx },${ tile.posicion.cy },${ tile.posicion.tx },${ tile.posicion.ty }`) ?? -1) < this.dia);
		const puesto = masCercanoA(jugador.posicion, puestos.map(({ posicion }) => posicion));
		if (!puesto) return null;
		this.descartados.set(`puesto ${ id } ${ puesto.cx },${ puesto.cy },${ puesto.tx },${ puesto.ty }`, this.dia);
		return this.ir(jugador, puesto, () => null, true);
	}

	/** Con cuero, una gorra y botas: la aguja se hace de un hueso. */
	private vestirse(jugador: Entidad): Decision {
		const { items } = jugador.inventarioComp;
		const paraPonerse = items.find((item) => item.armaduraComp && ranuraDe(item) && !itemEn(jugador, ranuraDe(item)) && !motivoParaNoEquipar(jugador, item));
		if (paraPonerse) return Acciones.equipar(jugador, paraPonerse) || null;
		if (cuantos(jugador, 'hide') === 0) return null;
		if (!conQue(jugador, 'COSER')) return this.hacer(jugador, 'bone_needle');
		const ropa = [['leather_cap', 'cabeza'], ['leather_boots', 'pies'], ['leather_trousers', 'piernas']]
			.find(([id, ranura]) => !itemEn(jugador, ranura as never) && !motivoParaNoCraftear(jugador, RegistroDeRecetas.obtener(id)));
		return ropa ? this.hacer(jugador, ropa[0]) : null;
	}

	/** El previsor: ahúma la carne (con el ahumadero) o la asa, y la guarda. */
	private conservar(jugador: Entidad): Decision {
		const asada = this.cocinar(jugador);
		if (asada !== null) return asada;
		return this.politica === 'previsor' ? this.guardar(jugador) : null;
	}

	/** Deja en la despensa lo que lleva de más: se queda con la comida del día. */
	private guardar(jugador: Entidad): Decision {
		if (!this.despensa) return null;
		const lleva = minutosDe(jugador.inventarioComp.items);
		const [item] = comidasDe(jugador).sort((a, b) => cuantoDura(b) - cuantoDura(a));
		if (!item) return null;
		const cantidad = Math.floor(Math.min(item.cantidad, (lleva - HAMBRE_POR_DIA) / alivioDe(item)));
		if (cantidad < 1) return null;
		return this.ir(jugador, this.despensa, (actor) => {
			const tile = Mapa.obtenerTile(this.despensa);
			const entran = Math.min(cantidad, item.cantidad, cantidadQueEntra(tile, item));
			const guardo = entran > 0 && Acciones.soltar(actor, item, entran, tile);
			this.guardado = minutosDe(tile.items);
			return guardo || null;
		});
	}

	/** Nada que hacer: espera cerca del fuego, si lo tiene a mano. */
	private descansar(jugador: Entidad): Decision {
		if (this.sobraElFuego(jugador) && calorCercano(jugador) > 0) {
			const fresco = this.lejosDelFuego(jugador);
			if (fresco) return this.ir(jugador, fresco, () => this.esperar(jugador, 2 * MS_POR_HORA), true);
		}
		const yaVolvio = this.sobraElFuego(jugador) ? 8 : 0;
		if (this.dondeDormir && distanciaEntre(jugador.posicion, this.dondeDormir) > yaVolvio && distanciaEntre(jugador.posicion, this.dondeDormir) <= CERCA_DE_LA_BASE) {
			const vuelve = this.ir(jugador, this.dondeDormir, () => this.esperar(jugador, 2 * MS_POR_HORA), true);
			if (vuelve !== null) return vuelve;
		}
		return this.esperar(jugador, 2 * MS_POR_HORA);
	}

	// ---- Hacer cosas ----

	private empezar(jugador: Entidad, id: IdActividad, opciones: OpcionesDeActividad = {}): Decision {
		return Actividades.empezar(jugador, id, opciones) ? false : null;
	}

	private esperar(jugador: Entidad, duracion: number): Decision {
		return this.empezar(jugador, 'esperar', { objetivo: 'horas', duracion });
	}

	/** Hace la receta si puede ahora (si se construye, en el primer lugar que sirva). */
	private hacer(jugador: Entidad, id: string): Decision {
		const receta: DatosReceta = RegistroDeRecetas.obtener(id);
		if (motivoParaNoCraftear(jugador, receta)) return null;
		const lugar = lugaresParaConstruir(jugador, receta)[0];
		this.ultimaMirada = undefined;
		return this.empezar(jugador, 'craftear', { receta: id, ...(lugar ? { origen: lugar.posicion } : {}) });
	}

	/** Junta lo que falta de esos materiales: del suelo, de los árboles, cortando pasto. `null` si no sabe dónde hay. */
	private juntarPara(jugador: Entidad, materiales: Record<string, number>, maximo = 80): Decision {
		for (const [id, cantidad] of Object.entries(materiales)) {
			if (cuantosCerca(jugador, id) >= cantidad) continue;
			const busca = id === 'plant_fiber' ? this.cortarPasto(jugador) : this.irPor(jugador, deDondeSale(jugador, id), maximo);
			if (busca !== null) return busca;
			return this.pasosDeHoy < PASOS_POR_DIA ? this.explorar(jugador) : null;
		}
		return null;
	}

	/** Corta pasto donde está o al lado; si no hay (bajo la nieve no se corta), no tiene fibra. */
	private cortarPasto(jugador: Entidad): Decision {
		for (const tile of [Mapa.obtenerTile(jugador.posicion), ...Mapa.obtenerTilesAdyacentes(jugador.posicion)]) {
			const recurso = recursosDe(tile).find(({ recoleccion }) => recoleccion.da.some(({ id }) => id === 'plant_fiber'));
			if (recurso && !motivoParaNoRecolectar(jugador, tile, recurso)) return this.recolectar(jugador, tile, recurso);
		}
		return null;
	}

	/** Los minutos de hambre que quita la comida que tiene, encima y en la despensa. */
	public comida(jugador: Entidad): number {
		return minutosDe(jugador.inventarioComp.items) + this.guardado;
	}

}

/** Lo que le interesa al bot del tile, o `null`. */
function queEs(tile: Tile): Cosa | null {
	const { feature, terreno } = tile;
	if (feature && FEATURES[feature.id]) return FEATURES[feature.id];
	const agua = aguaDe(tile);
	if (agua && !agua.salada && !agua.helada) return agua.llenaFrascos ? 'agua' : 'barro';
	if (terreno?.recolecciones?.some(({ da }) => da.some(({ id }) => id === 'log'))) return 'arbol';
	for (const item of tile.itemsVisibles) {
		const cosa = queItemEs(item);
		if (cosa) return cosa;
	}
	return null;
}

function queItemEs(item: Item): Cosa | null {
	if (item.podrido) return null;
	if (item.recoleccion?.da.some(({ id }) => CARNE_CRUDA.includes(id))) return 'cadaver';
	if (alivioDe(item) > 0) return 'comida';
	return ({ branch: 'rama', stone: 'piedra', log: 'tronco', hide: 'cuero' } as Record<string, Cosa>)[item.id] ?? null;
}

/** De dónde saca un material: el suelo, los montones de piedras o, con un hacha, los árboles. */
function deDondeSale(jugador: Entidad, id: string): Cosa[] {
	const tala = !!conQue(jugador, 'TALAR');
	if (id === 'stone') return ['piedra', 'piedras'];
	if (id === 'branch') return tala ? ['rama', 'arbol'] : ['rama'];
	return tala ? ['tronco', 'arbol'] : ['tronco'];
}

/** Los minutos de hambre que quita una unidad. */
function alivioDe(item: Item): number {
	return item.usoComp?.alivia?.hunger ?? 0;
}

function minutosDe(items: readonly Item[]): number {
	return items.reduce((total, item) => total + (item.podrido ? 0 : alivioDe(item) * item.cantidad), 0);
}

/** Lo que falta para que se pudra, en segundos a temperatura normal. */
function cuantoDura(item: Item): number {
	return item.perecedero === undefined ? Infinity : item.perecedero - (item.podredumbre ?? 0);
}

function comidasDe(jugador: Entidad): Item[] {
	return jugador.inventarioComp.items.filter((item) => alivioDe(item) > 0 && !item.podrido && !item.congelado);
}

/** La herramienta que lleva con esa cualidad, o nada. */
function conQue(jugador: Entidad, cualidad: Cualidad): Item | undefined {
	return herramientaPara(jugador, cualidad, 1);
}

function deId(jugador: Entidad, id: string): Item | undefined {
	return jugador.inventarioComp.items.find((item) => item.id === id);
}

function cuantos(jugador: Entidad, id: string): number {
	return jugador.inventarioComp.items.reduce((total, item) => total + (item.id === id ? item.cantidad : 0), 0);
}

function cuantosCerca(jugador: Entidad, id: string): number {
	return itemsCercanos(jugador).reduce((total, { item }) => total + (item.id === id ? item.cantidad : 0), 0);
}

function seRecuerda(jugador: Entidad, posicion: PosicionLocal): boolean {
	return !!jugador.visionComp.memoria?.has(posicion);
}

function sePisa(jugador: Entidad, tile: Tile): boolean {
	return (puedePisar(jugador, tile.terrenoEfectivo) || !!tile.terreno?.abrir) && !esPeligroso(jugador, tile);
}

function masCercanoA(origen: PosicionLocal, posiciones: readonly PosicionLocal[]): PosicionLocal | null {
	let mejor: PosicionLocal | null = null;
	let menor = Infinity;
	posiciones.forEach((posicion) => {
		const distancia = distanciaEntre(origen, posicion);
		if (distancia >= menor) return;
		mejor = posicion;
		menor = distancia;
	});
	return mejor;
}

function tilesAlrededor(centro: PosicionLocal, radio: number): Tile[] {
	const { x, y, z } = obtenerGlobal(centro);
	const tiles: Tile[] = [];
	for (let dx = -radio; dx <= radio; dx++) {
		for (let dy = -radio; dy <= radio; dy++) tiles.push(Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z })));
	}
	return tiles;
}

function claveDeExploracion(x: number, y: number): string {
	return `${ Math.round(x / PASO_DE_EXPLORACION) },${ Math.round(y / PASO_DE_EXPLORACION) }`;
}

/** La fracción de la vida que tiene, para el registro. */
export function fraccionDeVida(jugador: Entidad): number {
	return Math.max(0, jugador.statsComp.salud.actual) / Stats.valor(jugador, 'saludMaxima');
}
