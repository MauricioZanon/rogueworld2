import { PosicionLocal, obtenerGlobal } from '../Posicion';
import EntidadFactory from '../../entidades/EntidadFactory';
import Tile from '../Tile';
import HabitacionDungeon, { TilesDeHabitacion } from './HabitacionDungeon';
import { CANTIDAD_DE_ORIENTACIONES, dibujoDeRectangulo, Planta, plantaDe } from './planta';
import { RegistroDeHabitaciones } from './RegistroDeHabitaciones';
import RNG from '../../utils/RNG/RNG';
import { Direccion, Direcciones, ESTE, NORTE, OESTE, SUR } from '../Direcciones';
import { armarEstructura, Estructura } from '../locaciones/estructura';
import Mapa from '../Mapa';
import { IdEntidad } from '../../types/types';
import Entidad from '../../entidades/Entidad';

/**
 * Topes para los bucles de generación: si no hay lugar, el dungeon queda con menos habitaciones en vez de
 * colgar el juego.
 */
const MAX_INTENTOS_HABITACION = 1000;
const MAX_INTENTOS_ENTRADA = 1000;
/** Cada habitación, salvo la de entrada, tiene esta probabilidad de tener un item, elegido de ITEMS_DEL_DUNGEON. */
const CHANCE_ITEM_POR_HABITACION = 0.4;
/** Los pergaminos del dungeon (PERG-4 de `specs/archivo/34-mana-y-hechizos.md`), en el orden en que se reparten (ver `colocarPergaminos`). */
const PERGAMINOS_DEL_DUNGEON: IdEntidad[] = [
	'scroll_of_mend_wounds' as IdEntidad, 'scroll_of_light' as IdEntidad, 'scroll_of_shape_earth' as IdEntidad, 'scroll_of_daze' as IdEntidad, 'scroll_of_kindle' as IdEntidad,
];
/** Los items apilables tienen `cantidad`: la pila tiene entre esas dos cantidades (incluidas). */
const ITEMS_DEL_DUNGEON: { id: IdEntidad; cantidad?: [number, number] }[] = [
	{ id: 'rusty_dagger' },
	{ id: 'short_sword' },
	{ id: 'long_sword' },
	{ id: 'wooden_shield' },
	{ id: 'club' },
	{ id: 'axe' },
	{ id: 'spear' },
	{ id: 'short_bow' },
	{ id: 'sling' },
	{ id: 'leather_armor' },
	{ id: 'chain_mail' },
	{ id: 'bread' },
	{ id: 'berry', cantidad: [3, 10] },
	{ id: 'flask_of_water', cantidad: [1, 3] },
	{ id: 'healing_potion' },
	{ id: 'healing_herb', cantidad: [1, 3] },
	{ id: 'antidote' },
	{ id: 'bandage', cantidad: [1, 3] },
	{ id: 'sprig_of_yarrow', cantidad: [1, 3] },
	{ id: 'arrow', cantidad: [5, 20] },
	{ id: 'coin', cantidad: [3, 15] },
	{ id: 'torch' },
	{ id: 'flask_of_lamp_oil', cantidad: [1, 2] },
	{ id: 'lantern' },
	{ id: 'pickaxe' },
	{ id: 'shovel' },
	{ id: 'lockpick', cantidad: [1, 3] },
];
/** Lo que hay en el cofre cerrado con llave de la habitación más alejada (CTX-4 de `specs/archivo/24-contenedores.md`). */
const CONTENIDO_DEL_COFRE_CERRADO: { id: IdEntidad; cantidad?: number }[] = [
	{ id: 'leather_backpack' },
	{ id: 'healing_potion' },
	{ id: 'coin', cantidad: 20 },
];
/** Cuántas puertas trabadas pone como atajos, como máximo (BARI-5 de `specs/archivo/20-cerraduras-y-barreras.md`). */
const MAX_ATAJOS_TRABADOS = 2;
/** Un atajo une habitaciones a esta distancia o más por el árbol de puertas: entre dos vecinas no ahorra nada. */
const DISTANCIA_MINIMA_DEL_ATAJO = 2;
/** La puerta trabada con la tranca hacia cada lado: el lado es la dirección de la habitación de la tranca. */
const TRABADA_HACIA: [Direccion, IdEntidad][] = [
	[NORTE, 'barred_door_north'],
	[SUR, 'barred_door_south'],
	[ESTE, 'barred_door_east'],
	[OESTE, 'barred_door_west'],
];

/**
 * Un dungeon de habitaciones conectadas por puertas, bajo la escalera de `posicionEntrada`. La forma de cada una sale de
 * `habitaciones.json` (spec `specs/archivo/47-variantes-de-locaciones.md`, FOR-1).
 */
export default class DungeonFactory {
	public habitaciones: HabitacionDungeon[] = [];
	/** Las puertas entre habitaciones: una por cada habitación, salvo la de entrada. */
	public puertas: Tile[] = [];
	/** Los tiles donde dejó un item. */
	public tilesConItems: Tile[] = [];
	/** Los tiles donde puso un brasero. */
	public braseros: Tile[] = [];
	/** Los tiles donde puso un cofre con un item adentro (CTX-4 de `specs/archivo/24-contenedores.md`). */
	public cofres: Tile[] = [];
	/** Los tiles con un pergamino (PERG-4 de `specs/archivo/34-mana-y-hechizos.md`). */
	public pergaminos: Tile[] = [];
	/** El tile del cofre cerrado con llave de la habitación más alejada (CTX-4), si cupo. */
	public cofreCerrado: Tile | null = null;
	/** El tile del manual del flechero, en la habitación más alejada. */
	public manual: Tile | null = null;
	/** Las puertas trabadas que son atajos entre habitaciones lejanas por el camino. */
	public trabadas: Tile[] = [];
	/** Los esqueletos que guardan las habitaciones (spec `specs/archivo/30-locaciones-procedurales.md`, LOCF-1): ninguno, salvo que se pidan. */
	public esqueletos: Entidad[] = [];
	private subida: Tile;
	/** De qué habitación sale la puerta de cada una (por índice; la de entrada no tiene: -1). */
	private readonly padres: number[] = [];
	/** Cuántas puertas hay entre cada habitación y la de entrada. */
	private readonly profundidades: number[] = [];
	/** Las paredes y los macizos de todas las habitaciones: el piso de una nueva no los puede pisar. */
	private readonly paredesPuestas = new Set<Tile>();

	public constructor(private readonly preferencias: PreferenciasDungeon) { }

	public crearDungeon(): void {
		this.colocarEscaleras();
		this.crearHabitacionDeEntrada(this.preferencias.posicionEntrada);

		const { minimo, maximo } = this.preferencias.preferenciasHabitacion;
		const cantidadHabitaciones = RNG.getRandomEntre(minimo, maximo);
		for (let intento = 0; this.habitaciones.length < cantidadHabitaciones && intento < MAX_INTENTOS_HABITACION; intento++) {
			this.crearHabitacion();
		}
		this.colocarBraseros();
		this.colocarItems();
		this.colocarAtajosTrabados();
		this.colocarManual();
		this.colocarPergaminos();
		this.colocarEsqueletos(this.preferencias.esqueletos ?? 0);
	}

	/** El dungeon, para los cambios de su variante (VARE-1 de `specs/archivo/47-variantes-de-locaciones.md`). Su fondo es el tile del manual. */
	public estructura(): Estructura {
		return armarEstructura({
			subida: this.subida,
			pisos: this.habitaciones.flatMap(({ pisos }) => [...pisos]),
			puertas: this.puertas,
			fondo: this.manual,
		});
	}

	/**
	 * Los esqueletos (LOCF-1 de `specs/archivo/30-locaciones-procedurales.md`): cada uno en un piso libre al azar de una habitación que no es la
	 * de entrada, repartidos por su orden. Al final, para no cambiar lo de antes cuando no hay ninguno.
	 */
	private colocarEsqueletos(cantidad: number): void {
		const otras = this.habitaciones.slice(1);
		for (let i = 0; i < cantidad && otras.length; i++) {
			const habitacion = otras[i % otras.length];
			const libres = [...habitacion.pisos].filter((tile) => tile.terreno.flags.has('PISO') && tile.estaLibre() && !tile.quema());
			if (!libres.length) continue;
			const esqueleto = EntidadFactory.crearEntidad('skeleton');
			RNG.getElementoRandom(libres).actor = esqueleto;
			this.esqueletos.push(esqueleto);
		}
	}

	/**
	 * El manual del flechero (APC-4 de `specs/archivo/22-aprender-recetas.md`) en la habitación más alejada de la entrada por el árbol de
	 * puertas (a igual distancia, la última), en el piso sin feature más cercano a su centro: sin azar. Después de los
	 * atajos, que cambian paredes y pisos.
	 */
	private colocarManual(): void {
		let lejana = -1;
		this.habitaciones.forEach((_habitacion, i) => {
			if (lejana < 0 || this.profundidades[i] >= this.profundidades[lejana]) lejana = i;
		});
		if (lejana < 0) return;
		const pisos = [...this.habitaciones[lejana].pisos].filter((tile) => tile.terreno.flags.has('PISO') && !tile.feature);
		if (!pisos.length) return;
		const centro = obtenerGlobal(this.habitaciones[lejana].centro.posicion);
		const distancia = (tile: Tile): number => {
			const { x, y } = obtenerGlobal(tile.posicion);
			return Math.max(Math.abs(x - centro.x), Math.abs(y - centro.y));
		};
		const [tile, siguiente] = [...pisos].sort((a, b) => distancia(a) - distancia(b));
		tile.agregarItem(EntidadFactory.crearItem('fletchers_handbook'));
		this.tilesConItems.push(tile);
		this.manual = tile;
		if (siguiente) this.colocarCofreCerrado(siguiente);
	}

	/**
	 * Un pergamino en el suelo de una de cada tres habitaciones (la tercera, la sexta...; PERG-4 de `specs/archivo/34-mana-y-hechizos.md`), de
	 * `PERGAMINOS_DEL_DUNGEON` por su orden, en el piso libre sin feature ni items más cercano a su centro: sin azar. Después del
	 * manual, para no taparle el lugar.
	 */
	private colocarPergaminos(): void {
		this.habitaciones.forEach((habitacion, i) => {
			if (i === 0 || i % 3 !== 2) return;
			const pisos = [...habitacion.pisos].filter((tile) => tile.terreno.flags.has('PISO') && !tile.feature && tile.items.length === 0);
			if (!pisos.length) return;
			const centro = obtenerGlobal(habitacion.centro.posicion);
			const distancia = (tile: Tile): number => {
				const { x, y } = obtenerGlobal(tile.posicion);
				return Math.max(Math.abs(x - centro.x), Math.abs(y - centro.y));
			};
			const [tile] = pisos.sort((a, b) => distancia(a) - distancia(b));
			const id = PERGAMINOS_DEL_DUNGEON[this.pergaminos.length % PERGAMINOS_DEL_DUNGEON.length];
			tile.agregarItem(EntidadFactory.crearItem(id));
			this.pergaminos.push(tile);
		});
	}

	/**
	 * Al lado del manual, el cofre cerrado con llave (CTX-4 de `specs/archivo/24-contenedores.md`), sin llave: se fuerza con una ganzúa
	 * o con la pata de cabra de la cueva. Adentro, la mochila de cuero, una poción de curación y monedas.
	 */
	private colocarCofreCerrado(tile: Tile): void {
		tile.feature = EntidadFactory.obtenerDefinicion('locked_wooden_chest');
		CONTENIDO_DEL_COFRE_CERRADO.forEach(({ id, cantidad }) => tile.agregarItem(EntidadFactory.crearItem(id, cantidad)));
		this.cofreCerrado = tile;
	}

	/**
	 * Hasta MAX_ATAJOS_TRABADOS puertas trabadas en paredes que separan dos habitaciones lejanas por el camino (BARI-5 de
	 * `specs/archivo/20-cerraduras-y-barreras.md`): un atajo que se abre solo desde la más alejada de la entrada, donde está la tranca.
	 * Una pared simple pasa a ser la puerta; en una doble, la puerta va del lado de la tranca y el otro tile pasa a ser
	 * piso. Prefiere las que unen habitaciones más lejanas y, a igual distancia, las simples; dos atajos no unen el mismo
	 * par ni quedan juntos. Sin azar.
	 */
	private colocarAtajosTrabados(): void {
		const habitacionDe = new Map<Tile, number>();
		this.habitaciones.forEach((habitacion, i) => habitacion.pisos.forEach((tile) => {
			if (tile.terreno.flags.has('PISO')) habitacionDe.set(tile, i);
		}));
		const candidatos: AtajoPosible[] = [];
		this.habitaciones.forEach((habitacion) => habitacion.paredes.forEach((pared) => {
			[[NORTE, SUR], [OESTE, ESTE]].forEach(([d1, d2]) => {
				const atajo = this.atajoPorLaPared(pared, d1, d2, habitacionDe);
				if (atajo) candidatos.push(atajo);
			});
		}));
		candidatos.sort((x, y) => (y.distancia - x.distancia) || (x.paredes.length - y.paredes.length));
		const pares = new Set<string>();
		for (const { paredes, hacia, par } of candidatos) {
			if (this.trabadas.length >= MAX_ATAJOS_TRABADOS) break;
			if (pares.has(par) || paredes.some((tile) => tile.terreno.flags.has('PISO') || this.tienePuertaAlLado(tile))) continue;
			// La puerta, la pared del lado de la tranca; la otra (en una pared doble), piso.
			const [puerta, otra] = paredes;
			puerta.terreno = EntidadFactory.obtenerDefinicion(TRABADA_HACIA.find(([direccion]) => direccion === hacia)[1]);
			if (otra) otra.terreno = EntidadFactory.obtenerDefinicion('brick_floor');
			this.trabadas.push(puerta);
			pares.add(par);
		}
	}

	/**
	 * El atajo que se puede abrir en la pared, en el eje de `d1` y `d2`: la pared (o ella y la siguiente hacia `d2`)
	 * separa un piso de una habitación hacia `d1` de uno de otra hacia `d2`, sin tocar otros pisos de costado, y las dos
	 * habitaciones están lejos por el árbol de puertas. `paredes` empieza por la que va del lado de la tranca.
	 */
	private atajoPorLaPared(pared: Tile, d1: Direccion, d2: Direccion, habitacionDe: Map<Tile, number>): AtajoPosible | null {
		const esPared = (tile: Tile): boolean => (
			!tile.terreno.flags.has('PISO') && !tile.terreno.abrir && !tile.terreno.tranca
			&& !this.esMacizo(tile)
		);
		const pisosAlCostado = (tile: Tile): boolean => Mapa.obtenerTilesAdyacentesOrtogonales(tile.posicion)
			.filter((vecino) => vecino.terreno.flags.has('PISO')).some((vecino) => {
				const direccion = Direcciones.obtenerDireccionDesde(tile.posicion, vecino.posicion);
				return direccion !== d1 && direccion !== d2;
			});
		if (!esPared(pared) || pisosAlCostado(pared)) return null;
		const a = habitacionDe.get(Mapa.obtenerTile(pared.posicion, d1));
		if (a === undefined) return null;
		let paredes = [pared];
		let b = habitacionDe.get(Mapa.obtenerTile(pared.posicion, d2));
		if (b === undefined) {
			const segunda = Mapa.obtenerTile(pared.posicion, d2);
			if (!esPared(segunda) || pisosAlCostado(segunda)) return null;
			b = habitacionDe.get(Mapa.obtenerTile(segunda.posicion, d2));
			paredes = [pared, segunda];
		}
		if (b === undefined || a === b) return null;
		const distancia = this.distanciaEntreHabitaciones(a, b);
		if (distancia < DISTANCIA_MINIMA_DEL_ATAJO) return null;
		// La tranca, del lado de la más alejada de la entrada (a igual distancia, la última que se creó).
		const delLadoDeA = this.profundidades[a] > this.profundidades[b];
		return {
			paredes: delLadoDeA ? paredes : [...paredes].reverse(),
			hacia: delLadoDeA ? d1 : d2,
			distancia,
			par: [a, b].sort((x, y) => x - y).join(','),
		};
	}

	/** Si es una columna o un bloque de adentro de una habitación: ahí no va una puerta. */
	private esMacizo(tile: Tile): boolean {
		return this.habitaciones.some(({ macizos }) => macizos.has(tile));
	}

	/** Cuántas puertas hay que cruzar entre las dos habitaciones por el árbol que forman las puertas. */
	private distanciaEntreHabitaciones(a: number, b: number): number {
		let x = a;
		let y = b;
		let distancia = 0;
		while (x !== y) {
			if (this.profundidades[x] >= this.profundidades[y]) x = this.padres[x];
			else y = this.padres[y];
			distancia++;
		}
		return distancia;
	}

	/** Si hay una puerta (de cualquier tipo) en alguno de los 8 tiles de al lado. */
	private tienePuertaAlLado(tile: Tile): boolean {
		return Mapa.obtenerTilesAdyacentes(tile.posicion).some(({ terreno }) => terreno?.abrir || terreno?.tranca || terreno?.cerrar);
	}

	/**
	 * Un brasero en el centro de una de cada dos habitaciones (la de entrada, a oscuras; LUZI-8 de `specs/archivo/16-luz-y-fuego.md`),
	 * si no tiene feature: sin azar. Antes de los items, que no van en un tile con feature.
	 */
	private colocarBraseros(): void {
		this.habitaciones.forEach((habitacion, i) => {
			if (i % 2 === 0) return;
			const { centro } = habitacion;
			if (centro.feature) return;
			centro.feature = EntidadFactory.obtenerDefinicion('brazier');
			this.braseros.push(centro);
		});
	}

	/** Al final, con todas las habitaciones hechas. */
	private colocarItems(): void {
		this.habitaciones.slice(1).forEach((habitacion) => {
			if (RNG.getRandom() >= CHANCE_ITEM_POR_HABITACION) return;
			const pisos = [...habitacion.pisos].filter((tile) => tile.terreno.flags.has('PISO') && !tile.feature);
			if (!pisos.length) return;
			const tile = RNG.getElementoRandom(pisos);
			const { id, cantidad } = RNG.getElementoRandom(ITEMS_DEL_DUNGEON);
			tile.agregarItem(EntidadFactory.crearItem(id, cantidad ? RNG.getRandomEntre(...cantidad) : 1));
			this.tilesConItems.push(tile);
			// Uno de cada dos, en un cofre (CTX-4 de `specs/archivo/24-contenedores.md`): por su orden, sin azar.
			if (this.tilesConItems.length % 2 === 0) {
				tile.feature = EntidadFactory.obtenerDefinicion('wooden_chest');
				this.cofres.push(tile);
			}
		});
	}

	private colocarEscaleras(): void {
		const posicion = this.preferencias.posicionEntrada;
		const tileEntrada: Tile = Mapa.obtenerTile(posicion);
		tileEntrada.feature = EntidadFactory.obtenerDefinicion('downstairs');
		posicion.cz++;

		const tileSalida: Tile = Mapa.obtenerTile(posicion);
		tileSalida.feature = EntidadFactory.obtenerDefinicion('upstairs');
		this.subida = tileSalida;
	}

	/** La habitación que contiene a la escalera de subida, en uno de sus pisos (FOR-6). */
	private crearHabitacionDeEntrada(posicion: PosicionLocal): void {
		const { forma, planta } = this.elegirPlanta();
		const { x, y, z } = obtenerGlobal(posicion);
		const piso = RNG.getElementoRandom(planta.pisos);
		this.agregarHabitacion(forma, HabitacionDungeon.tilesDe(planta, { x: x - piso.x, y: y - piso.y, z }), -1);
	}

	/**
	 * Una habitación nueva al lado de otra, si entra (FOR-4): una pared de la de antes se hace coincidir con una de la nueva
	 * que da a un solo piso hacia el otro lado. Ahí va la puerta.
	 */
	private crearHabitacion(): void {
		const posible = this.encontrarPosibleEntrada();
		if (!posible) return;
		const { entrada, piso, padre } = posible;
		const { forma, planta } = this.elegirPlanta();
		const haciaAfuera = Direcciones.obtenerDireccionDesde(piso.posicion, entrada.posicion);
		const lugares = planta.puertas.filter(({ haciaElPiso }) => haciaElPiso.x === haciaAfuera.x && haciaElPiso.y === haciaAfuera.y);
		const { pared } = RNG.getElementoRandom(lugares);
		const { x, y, z } = obtenerGlobal(entrada.posicion);
		const tiles = HabitacionDungeon.tilesDe(planta, { x: x - pared.x, y: y - pared.y, z });
		if (!this.entra(tiles)) return;

		this.agregarHabitacion(forma, tiles, padre);
		entrada.terreno = EntidadFactory.obtenerDefinicion('closed_door');
		this.puertas.push(entrada);
	}

	private agregarHabitacion(forma: string, tiles: TilesDeHabitacion, padre: number): void {
		const habitacion = new HabitacionDungeon(forma, tiles);
		this.habitaciones.push(habitacion);
		[...habitacion.paredes, ...habitacion.macizos].forEach((tile) => this.paredesPuestas.add(tile));
		this.padres.push(padre);
		this.profundidades.push(padre < 0 ? 0 : this.profundidades[padre] + 1);
	}

	/** Una forma de `habitaciones.json` por su peso, en una orientación al azar; un rectángulo, de un tamaño al azar (FOR-3). */
	private elegirPlanta(): { forma: string; planta: Planta } {
		const { id, planta, lados } = RegistroDeHabitaciones.porPeso(RNG.getRandom());
		const dibujo = planta ?? dibujoDeRectangulo(RNG.getRandomEntre(lados.min, lados.max), RNG.getRandomEntre(lados.min, lados.max));
		return { forma: id, planta: plantaDe(dibujo, RNG.getRandomHasta(CANTIDAD_DE_ORIENTACIONES)) };
	}

	/**
	 * Una pared de alguna habitación que da a un solo piso, con ese piso y el índice de su habitación (`padre`: la
	 * pared puede ser de dos), o `null` si no aparece ninguna en `MAX_INTENTOS_ENTRADA`.
	 */
	private encontrarPosibleEntrada(): { entrada: Tile; piso: Tile; padre: number } | null {
		for (let intento = 0; intento < MAX_INTENTOS_ENTRADA; intento++) {
			const habitacion: HabitacionDungeon = RNG.getElementoRandom(this.habitaciones);
			const entrada: Tile = RNG.getElementoRandom([...habitacion.paredes]);
			const pisos = Mapa.obtenerTilesAdyacentesOrtogonales(entrada.posicion).filter((tile) => tile.terreno.flags.has('PISO'));
			const padre = this.habitaciones.findIndex((otra) => otra.pisos.has(pisos[0]));
			if (pisos.length === 1 && padre >= 0 && !this.esMacizo(entrada)) return { entrada, piso: pisos[0], padre };
		}
		return null;
	}

	/**
	 * La habitación no pisa pisos ni puertas de otra (taparía la puerta y dejaría habitaciones sin salida), y sus pisos no pisan
	 * las paredes de otra: pueden compartir paredes, pero no comunicarse sin una puerta (FOR-5).
	 */
	private entra({ pisos, macizos, paredes }: TilesDeHabitacion): boolean {
		return ![...pisos, ...macizos, ...paredes].some(({ terreno }) => terreno?.flags.has('PISO') || terreno?.abrir || terreno?.cerrar)
			&& !pisos.some((tile) => this.paredesPuestas.has(tile));
	}
}

/** Un atajo trabado posible: la pared o las dos paredes que atraviesa (primero, la de la tranca) y a qué habitaciones une. */
type AtajoPosible = { paredes: Tile[]; hacia: Direccion; distancia: number; par: string };

export type PreferenciasDungeon = {
	posicionEntrada: PosicionLocal,
	preferenciasHabitacion: PreferenciasHabitacionDungeon,
	preferenciasPasillos?: PreferenciasPasillosDungeon;
	/** Cuántos esqueletos guardan las habitaciones: por defecto, ninguno. */
	esqueletos?: number;
};

type PreferenciasHabitacionDungeon = {
	minimo: number,
	maximo: number,
};

type PreferenciasPasillosDungeon = {
	largoMinimo: number,
	largoMaximo: number;
};
