import { PosicionLocal, modificarTx, modificarTy } from '../Posicion';
import EntidadFactory from '../../entidades/EntidadFactory';
import Tile from '../Tile';
import HabitacionDungeon from './HabitacionDungeon';
import RNG from '../../utils/RNG/RNG';
import { Direcciones } from '../Direcciones';
import Mapa from '../Mapa';
import { IdEntidad } from '../../types/types';

/**
 * Topes para los bucles de generación: si no hay lugar, el dungeon queda con menos habitaciones en vez de
 * colgar el juego.
 */
const MAX_INTENTOS_HABITACION = 1000;
const MAX_INTENTOS_ENTRADA = 1000;
/** Cada habitación, salvo la de entrada, tiene esta probabilidad de tener un item, elegido de ITEMS_DEL_DUNGEON. */
const CHANCE_ITEM_POR_HABITACION = 0.4;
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
	{ id: 'pocion_curacion' },
	{ id: 'hierba_curativa', cantidad: [1, 3] },
	{ id: 'antidoto' },
	{ id: 'flecha', cantidad: [5, 20] },
	{ id: 'moneda', cantidad: [3, 15] },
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

	public constructor(private readonly preferencias: PreferenciasDungeon) { }

	public crearDungeon(): void {
		this.colocarEscaleras();
		this.crearHabitacionDeEntrada(this.preferencias.posicionEntrada);

		const { minimo, maximo } = this.preferencias.preferenciasHabitacion;
		const cantidadHabitaciones = RNG.getRandomEntre(minimo, maximo);
		for (let intento = 0; this.habitaciones.length < cantidadHabitaciones && intento < MAX_INTENTOS_HABITACION; intento++) {
			this.crearHabitacion();
		}
		this.colocarItems();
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
	}

	private crearHabitacion(): void {
		const entrada: Tile | null = this.encontrarPosibleEntrada();
		if (!entrada) return;
		const { tamañoMaximo, tamañoMinimo } = this.preferencias.preferenciasHabitacion;
		const ancho = RNG.getRandomEntre(tamañoMinimo, tamañoMaximo);
		const alto = RNG.getRandomEntre(tamañoMinimo, tamañoMaximo);
		const pos00 = this.encontrarPos00DeNuevaHabitacion(entrada, ancho, alto);

		const areaHabitacion: Tile[][] = Mapa.obtenerAreaCuadrada(pos00, alto, ancho);

		if (this.validarAreaParaHabitacion(areaHabitacion)) {
			this.habitaciones.push(new HabitacionDungeon(areaHabitacion));
			entrada.terreno = EntidadFactory.obtenerDefinicion('puerta_cerrada');
			this.puertas.push(entrada);
		}
	}

	/** Una pared de alguna habitación que da a un solo piso, o `null` si no aparece ninguna en `MAX_INTENTOS_ENTRADA`. */
	private encontrarPosibleEntrada(): Tile | null {
		for (let intento = 0; intento < MAX_INTENTOS_ENTRADA; intento++) {
			const habitacion: HabitacionDungeon = RNG.getElementoRandom(this.habitaciones);
			const entrada: Tile = RNG.getElementoRandom(habitacion.paredes);
			if (this.entradaAHabitacionValida(entrada)) {
				return entrada;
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

export type PreferenciasDungeon = {
	posicionEntrada: PosicionLocal,
	preferenciasHabitacion: PreferenciasHabitacionDungeon,
	preferenciasPasillos?: PreferenciasPasillosDungeon;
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
