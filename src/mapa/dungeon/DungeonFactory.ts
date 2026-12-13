import { PosicionLocal, modificarTx, modificarTy, obtenerGlobal } from '../Posicion';
import EntidadFactory from '../../entidades/EntidadFactory';
import Tile from '../Tile';
import HabitacionDungeon from './HabitacionDungeon';
import RNG from '../../utils/RNG/RNG';
import { Direccion, Direcciones, ESTE, NORTE, OESTE, SUR } from '../Direcciones';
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
/** Los pergaminos del dungeon (PERG-4 de `specs/archivo/mana-y-hechizos.md`), en el orden en que se reparten (ver `colocarPergaminos`). */
const PERGAMINOS_DEL_DUNGEON: IdEntidad[] = [
	'pergamino_curar_heridas' as IdEntidad, 'pergamino_luz' as IdEntidad, 'pergamino_moldear_tierra' as IdEntidad, 'pergamino_aturdir' as IdEntidad, 'pergamino_chispa' as IdEntidad,
];
/** Los items apilables tienen `cantidad`: la pila tiene entre esas dos cantidades (incluidas). */
const ITEMS_DEL_DUNGEON: { id: IdEntidad; cantidad?: [number, number] }[] = [
	{ id: 'daga_oxidada' },
	{ id: 'espada_corta' },
	{ id: 'espada_larga' },
	{ id: 'escudo_madera' },
	{ id: 'garrote' },
	{ id: 'hacha' },
	{ id: 'lanza' },
	{ id: 'arco_corto' },
	{ id: 'honda' },
	{ id: 'armadura_cuero' },
	{ id: 'cota_malla' },
	{ id: 'pan' },
	{ id: 'baya', cantidad: [3, 10] },
	{ id: 'frasco_agua', cantidad: [1, 3] },
	{ id: 'pocion_curacion' },
	{ id: 'hierba_curativa', cantidad: [1, 3] },
	{ id: 'antidoto' },
	{ id: 'venda', cantidad: [1, 3] },
	{ id: 'milenrama', cantidad: [1, 3] },
	{ id: 'flecha', cantidad: [5, 20] },
	{ id: 'moneda', cantidad: [3, 15] },
	{ id: 'antorcha' },
	{ id: 'aceite', cantidad: [1, 2] },
	{ id: 'farol' },
	{ id: 'pico' },
	{ id: 'pala' },
	{ id: 'ganzua', cantidad: [1, 3] },
];
/** Lo que hay en el cofre cerrado con llave de la habitación más alejada (CTX-4 de `specs/archivo/contenedores.md`). */
const CONTENIDO_DEL_COFRE_CERRADO: { id: IdEntidad; cantidad?: number }[] = [
	{ id: 'mochila_cuero' },
	{ id: 'pocion_curacion' },
	{ id: 'moneda', cantidad: 20 },
];
/** Cuántas puertas trabadas pone como atajos, como máximo (BARI-5 de `specs/archivo/cerraduras-y-barreras.md`). */
const MAX_ATAJOS_TRABADOS = 2;
/** Un atajo une habitaciones a esta distancia o más por el árbol de puertas: entre dos vecinas no ahorra nada. */
const DISTANCIA_MINIMA_DEL_ATAJO = 2;
/** La puerta trabada con la tranca hacia cada lado: el lado es la dirección de la habitación de la tranca. */
const TRABADA_HACIA: [Direccion, IdEntidad][] = [
	[NORTE, 'puerta_trabada_norte'],
	[SUR, 'puerta_trabada_sur'],
	[ESTE, 'puerta_trabada_este'],
	[OESTE, 'puerta_trabada_oeste'],
];

/**
 * Un dungeon de habitaciones rectangulares conectadas por puertas, bajo la escalera de `posicionEntrada`.
 * En todo el archivo, `ancho` es la extensión en x y `alto` en y.
 */
export default class DungeonFactory {
	public habitaciones: HabitacionDungeon[] = [];
	/** Las puertas entre habitaciones: una por cada habitación, salvo la de entrada. */
	public puertas: Tile[] = [];
	/** Los tiles donde dejó un item. */
	public tilesConItems: Tile[] = [];
	/** Los tiles donde puso un brasero. */
	public braseros: Tile[] = [];
	/** Los tiles donde puso un cofre con un item adentro (CTX-4 de `specs/archivo/contenedores.md`). */
	public cofres: Tile[] = [];
	/** Los tiles con un pergamino (PERG-4 de `specs/archivo/mana-y-hechizos.md`). */
	public pergaminos: Tile[] = [];
	/** El tile del cofre cerrado con llave de la habitación más alejada (CTX-4), si cupo. */
	public cofreCerrado: Tile | null = null;
	/** Las puertas trabadas que son atajos entre habitaciones lejanas por el camino. */
	public trabadas: Tile[] = [];
	/** Los esqueletos que guardan las habitaciones (spec `specs/archivo/locaciones-procedurales.md`, LOCF-1): ninguno, salvo que se pidan. */
	public esqueletos: Entidad[] = [];
	/** De qué habitación sale la puerta de cada una (por índice; la de entrada no tiene: -1). */
	private readonly padres: number[] = [];
	/** Cuántas puertas hay entre cada habitación y la de entrada. */
	private readonly profundidades: number[] = [];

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

	/**
	 * Los esqueletos (LOCF-1 de `specs/archivo/locaciones-procedurales.md`): cada uno en un piso libre al azar de una habitación que no es la
	 * de entrada, repartidos por su orden. Al final, para no cambiar lo de antes cuando no hay ninguno.
	 */
	private colocarEsqueletos(cantidad: number): void {
		const otras = this.habitaciones.slice(1);
		for (let i = 0; i < cantidad && otras.length; i++) {
			const habitacion = otras[i % otras.length];
			const libres = [...habitacion.pisos].filter((tile) => tile.terreno.flags.has('PISO') && tile.estaLibre());
			if (!libres.length) continue;
			const esqueleto = EntidadFactory.crearEntidad('esqueleto');
			RNG.getElementoRandom(libres).actor = esqueleto;
			this.esqueletos.push(esqueleto);
		}
	}

	/**
	 * El manual del flechero (APC-4 de `specs/archivo/aprender-recetas.md`) en la habitación más alejada de la entrada por el árbol de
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
		const centro = obtenerGlobal((centroDe(this.habitaciones[lejana]) ?? pisos[0]).posicion);
		const distancia = (tile: Tile): number => {
			const { x, y } = obtenerGlobal(tile.posicion);
			return Math.max(Math.abs(x - centro.x), Math.abs(y - centro.y));
		};
		const [tile, siguiente] = [...pisos].sort((a, b) => distancia(a) - distancia(b));
		tile.agregarItem(EntidadFactory.crearItem('libro_flecheria'));
		this.tilesConItems.push(tile);
		if (siguiente) this.colocarCofreCerrado(siguiente);
	}

	/**
	 * Un pergamino en el suelo de una de cada tres habitaciones (la tercera, la sexta...; PERG-4 de `specs/archivo/mana-y-hechizos.md`), de
	 * `PERGAMINOS_DEL_DUNGEON` por su orden, en el piso libre sin feature ni items más cercano a su centro: sin azar. Después del
	 * manual, para no taparle el lugar.
	 */
	private colocarPergaminos(): void {
		this.habitaciones.forEach((habitacion, i) => {
			if (i === 0 || i % 3 !== 2) return;
			const pisos = [...habitacion.pisos].filter((tile) => tile.terreno.flags.has('PISO') && !tile.feature && tile.items.length === 0);
			if (!pisos.length) return;
			const centro = obtenerGlobal((centroDe(habitacion) ?? pisos[0]).posicion);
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
	 * Al lado del manual, el cofre cerrado con llave (CTX-4 de `specs/archivo/contenedores.md`), sin llave: se fuerza con una ganzúa
	 * o con la pata de cabra de la cueva. Adentro, la mochila de cuero, una poción de curación y monedas.
	 */
	private colocarCofreCerrado(tile: Tile): void {
		tile.feature = EntidadFactory.obtenerDefinicion('cofre_cerrado');
		CONTENIDO_DEL_COFRE_CERRADO.forEach(({ id, cantidad }) => tile.agregarItem(EntidadFactory.crearItem(id, cantidad)));
		this.cofreCerrado = tile;
	}

	/**
	 * Hasta MAX_ATAJOS_TRABADOS puertas trabadas en paredes que separan dos habitaciones lejanas por el camino (BARI-5 de
	 * `specs/archivo/cerraduras-y-barreras.md`): un atajo que se abre solo desde la más alejada de la entrada, donde está la tranca.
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
			if (otra) otra.terreno = EntidadFactory.obtenerDefinicion('piso_ladrillo');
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
		const esPared = (tile: Tile): boolean => !tile.terreno.flags.has('PISO') && !tile.terreno.abrir && !tile.terreno.tranca;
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
	 * Un brasero en el centro de una de cada dos habitaciones (la de entrada, a oscuras; LUZI-8 de `specs/archivo/luz-y-fuego.md`),
	 * si el centro es un piso sin feature: sin azar. Antes de los items, que no van en un tile con feature.
	 */
	private colocarBraseros(): void {
		this.habitaciones.forEach((habitacion, i) => {
			if (i % 2 === 0) return;
			const centro = centroDe(habitacion);
			if (!centro || !centro.terreno.flags.has('PISO') || centro.feature) return;
			centro.feature = EntidadFactory.obtenerDefinicion('brasero');
			this.braseros.push(centro);
		});
	}

	/** Al final, con todas las habitaciones hechas: una habitación posterior puede pisar las paredes de otra. */
	private colocarItems(): void {
		this.habitaciones.slice(1).forEach((habitacion) => {
			if (RNG.getRandom() >= CHANCE_ITEM_POR_HABITACION) return;
			const pisos = [...habitacion.pisos].filter((tile) => tile.terreno.flags.has('PISO') && !tile.feature);
			if (!pisos.length) return;
			const tile = RNG.getElementoRandom(pisos);
			const { id, cantidad } = RNG.getElementoRandom(ITEMS_DEL_DUNGEON);
			tile.agregarItem(EntidadFactory.crearItem(id, cantidad ? RNG.getRandomEntre(...cantidad) : 1));
			this.tilesConItems.push(tile);
			// Uno de cada dos, en un cofre (CTX-4 de `specs/archivo/contenedores.md`): por su orden, sin azar.
			if (this.tilesConItems.length % 2 === 0) {
				tile.feature = EntidadFactory.obtenerDefinicion('cofre');
				this.cofres.push(tile);
			}
		});
	}

	private colocarEscaleras(): void {
		const posicion = this.preferencias.posicionEntrada;
		const tileEntrada: Tile = Mapa.obtenerTile(posicion);
		tileEntrada.feature = EntidadFactory.obtenerDefinicion('escalera_bajada');
		posicion.cz++;

		const tileSalida: Tile = Mapa.obtenerTile(posicion);
		tileSalida.feature = EntidadFactory.obtenerDefinicion('escalera_subida');
	}

	/** La habitación que contiene a la escalera de subida, siempre en su interior (no en la pared). */
	private crearHabitacionDeEntrada(posicion: PosicionLocal): void {
		const { tamañoMaximo, tamañoMinimo } = this.preferencias.preferenciasHabitacion;
		const ancho = RNG.getRandomEntre(tamañoMinimo, tamañoMaximo);
		const alto = RNG.getRandomEntre(tamañoMinimo, tamañoMaximo);

		// La escalera queda entre la columna 1 y la ancho - 2 (y lo mismo en y): la 0 y la última son pared.
		modificarTx(posicion, -RNG.getRandomEntre(1, ancho - 2));
		modificarTy(posicion, -RNG.getRandomEntre(1, alto - 2));

		const areaHabitacion: Tile[][] = Mapa.obtenerAreaCuadrada(posicion, alto, ancho);

		this.habitaciones.push(new HabitacionDungeon(areaHabitacion));
		this.padres.push(-1);
		this.profundidades.push(0);
	}

	private crearHabitacion(): void {
		const posible = this.encontrarPosibleEntrada();
		if (!posible) return;
		const { entrada, padre } = posible;
		const { tamañoMaximo, tamañoMinimo } = this.preferencias.preferenciasHabitacion;
		const ancho = RNG.getRandomEntre(tamañoMinimo, tamañoMaximo);
		const alto = RNG.getRandomEntre(tamañoMinimo, tamañoMaximo);
		const pos00 = this.encontrarPos00DeNuevaHabitacion(entrada, ancho, alto);

		const areaHabitacion: Tile[][] = Mapa.obtenerAreaCuadrada(pos00, alto, ancho);

		if (this.validarAreaParaHabitacion(areaHabitacion)) {
			this.habitaciones.push(new HabitacionDungeon(areaHabitacion));
			this.padres.push(padre);
			this.profundidades.push(this.profundidades[padre] + 1);
			entrada.terreno = EntidadFactory.obtenerDefinicion('puerta_cerrada');
			this.puertas.push(entrada);
		}
	}

	/**
	 * Una pared de alguna habitación que da a un solo piso, con el índice de la habitación de ese piso (`padre`: la
	 * pared puede ser de dos), o `null` si no aparece ninguna en `MAX_INTENTOS_ENTRADA`.
	 */
	private encontrarPosibleEntrada(): { entrada: Tile; padre: number } | null {
		for (let intento = 0; intento < MAX_INTENTOS_ENTRADA; intento++) {
			const habitacion: HabitacionDungeon = RNG.getElementoRandom(this.habitaciones);
			const entrada: Tile = RNG.getElementoRandom(habitacion.paredes);
			if (this.entradaAHabitacionValida(entrada)) {
				const piso = Mapa.obtenerTilesAdyacentesOrtogonales(entrada.posicion).find((t) => t.terreno.flags.has('PISO'));
				// La última que lo tiene: una habitación posterior puede convertir en piso la pared de otra.
				const padre = this.habitaciones.map((otra) => otra.pisos.has(piso)).lastIndexOf(true);
				return { entrada, padre };
			}
		}
		return null;
	}

	private encontrarPos00DeNuevaHabitacion(entrada: Tile, ancho: number, alto: number): PosicionLocal {
		const tileHabitacionAdyacente = Mapa.obtenerTilesAdyacentesOrtogonales(entrada.posicion).find((t) => t.terreno.flags.has('PISO'));
		const direccionDeLaHabitacion = Direcciones.obtenerDireccionDesde(tileHabitacionAdyacente.posicion, entrada.posicion);
		const pos00: PosicionLocal = { ...entrada.posicion };

		if (direccionDeLaHabitacion.x < 0) {
			modificarTx(pos00, -(ancho - 1));
			modificarTy(pos00, -(RNG.getRandomHasta(alto - 3) + 1));
		} else if (direccionDeLaHabitacion.x > 0) {
			const y = -RNG.getRandomEntre(1, alto - 3);
			modificarTy(pos00, y);
		} else if (direccionDeLaHabitacion.y < 0) {
			modificarTy(pos00, -(alto - 1));
			modificarTx(pos00, -(RNG.getRandomHasta(ancho - 3) + 1));
		} else if (direccionDeLaHabitacion.y > 0) {
			const x = -RNG.getRandomEntre(1, ancho - 3);
			modificarTx(pos00, x);
		}
		
		return pos00;
	}

	private entradaAHabitacionValida(tile: Tile): boolean {
		const adyacentes: Tile[] = Mapa.obtenerTilesAdyacentesOrtogonales(tile.posicion);
		const pisosAdyacentes = adyacentes.filter((t) => t.terreno.flags.has('PISO'));

		return pisosAdyacentes.length === 1;
	}

	/** El área no pisa pisos ni puertas de otra habitación: taparía la puerta y dejaría habitaciones sin salida. */
	private validarAreaParaHabitacion(area: Tile[][]): boolean {
		return !area.flat().some(({ terreno }) => terreno?.flags.has('PISO') || terreno?.abrir || terreno?.cerrar);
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
	tamañoMinimo: number,
	tamañoMaximo: number,
	minimo: number,
	maximo: number,
};

type PreferenciasPasillosDungeon = {
	largoMinimo: number,
	largoMaximo: number;
};

/** El tile del medio del rectángulo que ocupan los pisos de la habitación (con sus paredes), o `null` si no tiene. */
function centroDe(habitacion: HabitacionDungeon): Tile | null {
	const tiles = [...habitacion.pisos].map((tile) => ({ tile, global: obtenerGlobal(tile.posicion) }));
	if (!tiles.length) return null;
	const xs = tiles.map(({ global }) => global.x);
	const ys = tiles.map(({ global }) => global.y);
	const x = Math.floor((Math.min(...xs) + Math.max(...xs)) / 2);
	const y = Math.floor((Math.min(...ys) + Math.max(...ys)) / 2);
	return tiles.find(({ global }) => global.x === x && global.y === y)?.tile ?? null;
}
