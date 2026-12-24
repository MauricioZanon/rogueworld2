import Actor from '../../entidades/Actor';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import { obtenerGlobal, PosicionGlobal } from '../Posicion';
import { abrirPaso } from '../subsuelo/entradas';
import Tile from '../Tile';

type Sala = { x0: number, y0: number, x1: number, y1: number };

/** La sala del medio y las cuatro de alrededor. */
const SALA: Sala = { x0: -6, y0: -6, x1: 6, y1: 6 };
const ENTRADA: Sala = { x0: -3, y0: 9, x1: 3, y1: 15 };
const GUARDIA: Sala = { x0: -15, y0: -4, x1: -9, y1: 4 };
const FORJA: Sala = { x0: 9, y0: -5, x1: 15, y1: 5 };
const TESORO: Sala = { x0: -4, y0: -15, x1: 4, y1: -9 };
/** Los pasillos, de una sala a otra, con las dos paredes que cruzan. */
const PASILLOS: readonly [number, number][][] = [
	[[0, 6], [0, 7], [0, 8], [0, 9]],
	[[-6, 0], [-7, 0], [-8, 0], [-9, 0]],
	[[6, 0], [7, 0], [8, 0], [9, 0]],
	[[0, -6], [0, -7], [0, -8], [0, -9]],
];
/** Las puertas de piedra: la de la forja y la del tesoro. Las levanta la palanca de la sala de guardia. */
const RASTRILLOS: readonly [number, number][] = [[7, 0], [0, -7]];
const PALANCA: [number, number] = [-14, 0];
const PUERTA: [number, number] = [0, 15];
const COLUMNAS: readonly [number, number][] = [[-3, -3], [3, -3], [-3, 3], [3, 3]];
const COFRE_DEL_TESORO: [number, number] = [0, -14];
const COFRE_DE_LA_GUARDIA: [number, number] = [-14, 3];
const LUGAR_DE_LA_FORJA: [number, number] = [14, 0];
/** Los gólems: el de la forja, los de la sala, el del tesoro y el de la guardia. Los de los niveles bajos son los primeros. */
const GOLEMS: readonly [number, number][] = [[0, -4], [12, 2], [4, 1], [0, -12], [-4, 1]];
/** Cuántos hay en el nivel 1; cada `NIVELES_POR_GOLEM` niveles, uno más. */
const GOLEMS_MINIMOS = 2;
const NIVELES_POR_GOLEM = 3;
/** Lo mejor que dejaron: una pieza del último escalón del equipo. */
const PIEZAS: readonly IdEntidad[] = ['mithril_sword', 'mithril_shirt', 'adamantine_axe', 'adamantine_shield', 'mithril_longbow'];

/**
 * Las ruinas enanas (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`), del tercer subsuelo para abajo: salas y pasillos de mampostería, que cuidan
 * gólems rúnicos. Una palanca en la sala de guardia, al oeste, levanta las puertas de piedra de la forja abandonada, al este, y del tesoro, al norte.
 * Se entra por el sur, por un paso que sale a las cavernas. Su centro ya está bajo tierra: lo construye en su nivel.
 */
export default class RuinasEnanasFactory {

	public puerta: Tile | null = null;
	public palanca: Tile | null = null;
	public readonly rastrillos: Tile[] = [];
	public forja: Tile | null = null;
	/** El del tesoro. */
	public cofre: Tile | null = null;
	public readonly enemigos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly faccion: string;
	private readonly tabla: string;
	private readonly centro: PosicionGlobal;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.centro = obtenerGlobal(contexto.centro);
		this.nivel = contexto.nivel;
		this.faccion = contexto.faccion ?? 'constructs';
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		this.construirSalas();
		this.amueblar();
		this.ponerGolems();
	}

	private construirSalas(): void {
		const p = this.plano;
		[SALA, ENTRADA, GUARDIA, FORJA, TESORO].forEach(({ x0, y0, x1, y1 }) => p.rectangulo(x0, y0, x1, y1, 'masonry_wall', 'brick_floor'));
		PASILLOS.forEach((pasillo) => {
			// Las paredes, solo de los dos tiles de afuera de las salas: los de los extremos ya son huecos en las suyas.
			pasillo.slice(1, -1).forEach(([dx, dy]) => {
				const alCostado: [number, number] = pasillo[0][0] === 0 ? [1, 0] : [0, 1];
				[-1, 1].forEach((lado) => p.terreno(dx + (alCostado[0] * lado), dy + (alCostado[1] * lado), 'masonry_wall'));
			});
			pasillo.forEach(([dx, dy]) => p.piso(dx, dy, 'brick_floor'));
		});
		COLUMNAS.forEach(([dx, dy]) => p.terreno(dx, dy, 'masonry_wall'));
		RASTRILLOS.forEach(([dx, dy]) => {
			const rastrillo = p.terreno(dx, dy, 'portcullis');
			if (rastrillo) this.rastrillos.push(rastrillo);
		});
		this.puerta = p.piso(...PUERTA, 'brick_floor');
		const { x, y, z } = this.centro;
		const afuera = y + PUERTA[1] + 1;
		abrirPaso({ x: x + PUERTA[0], y: afuera, z }, (lugar) => lugar.y > afuera);
	}

	private amueblar(): void {
		const p = this.plano;
		this.palanca = p.feature(...PALANCA, 'lever_up');
		this.forja = p.feature(...LUGAR_DE_LA_FORJA, 'forge');
		p.feature(LUGAR_DE_LA_FORJA[0] - 1, 1, 'anvil');
		p.feature(LUGAR_DE_LA_FORJA[0], -3, 'furnace');
		p.items(LUGAR_DE_LA_FORJA[0] - 2, -4, [{ id: 'steel_ingot', cantidad: 2 }, { id: 'mithril_ingot' }]);
		p.feature(...COFRE_DE_LA_GUARDIA, 'wooden_chest');
		p.botin(...COFRE_DE_LA_GUARDIA, this.tabla, this.nivel, 2);
		this.cofre = p.feature(...COFRE_DEL_TESORO, 'wooden_chest');
		p.items(...COFRE_DEL_TESORO, [{ id: RNG.getElementoRandom([...PIEZAS]) }, { id: 'mithril_ingot', cantidad: 2 }, { id: 'orichalcum_ingot' }]);
		p.botin(...COFRE_DEL_TESORO, this.tabla, this.nivel, 3);
		[[-12, -2], [2, 11], [-2, 4]].forEach(([dx, dy]) => p.feature(dx, dy, 'pile_of_bones'));
	}

	private ponerGolems(): void {
		const cuantos = Math.min(GOLEMS.length, GOLEMS_MINIMOS + Math.floor(this.nivel / NIVELES_POR_GOLEM));
		GOLEMS.slice(0, cuantos).forEach(([dx, dy]) => {
			this.enemigos.push(...this.plano.encuentro(dx, dy, this.faccion, this.nivel, {
				radio: 2, aceptar: (tile) => !tile.feature && tile.terreno.id === 'brick_floor',
			}));
		});
	}

}
