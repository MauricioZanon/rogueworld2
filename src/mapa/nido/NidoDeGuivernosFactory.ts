import Actor from '../../entidades/Actor';
import RNG from '../../utils/RNG/RNG';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La cumbre y la ladera: hasta qué distancia euclídea del centro llega cada una. */
const CUMBRE = 6.5;
const LADERA = 13.5;
/** Cuánto de la ladera es nieve: se puede buscar por dónde subir sin que cada paso cueste tres. */
const CHANCE_DE_NIEVE_EN_LA_LADERA = 0.2;
/** Los nidos, en la cumbre. */
const NIDOS: [number, number][] = [[-3, -3], [4, -1], [0, 4]];
const PUESTOS: [number, number][] = [[0, 0], [-4, 1], [3, 3]];

/**
 * El nido de los guivernos (LPD-2 de `specs/archivo/62-locaciones-por-nivel.md`): una cumbre nevada, donde toda nevada es una ventisca (`expuesto`), a la que se llega por una ladera en la que
 * cada paso cuesta como tres. Arriba, el guiverno mayor (el jefe) y los suyos, y los nidos con lo que se llevaron.
 */
export default class NidoDeGuivernosFactory {

	public readonly nidos: Tile[] = [];
	public readonly ladera: Tile[] = [];
	/** Los del grupo, con el mayor primero. */
	public readonly enemigos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		const p = this.plano;
		const hasta = Math.ceil(LADERA);
		for (let dx = -hasta; dx <= hasta; dx++) {
			for (let dy = -hasta; dy <= hasta; dy++) {
				const distancia = Math.hypot(dx, dy);
				if (distancia >= LADERA) continue;
				const nevado = distancia < CUMBRE || RNG.getRandom() < CHANCE_DE_NIEVE_EN_LA_LADERA;
				const tile = p.piso(dx, dy, nevado ? 'windswept_snow' : 'steep_slope');
				if (distancia >= CUMBRE) this.ladera.push(tile);
			}
		}
		NIDOS.forEach(([dx, dy]) => {
			this.nidos.push(p.feature(dx, dy, 'wyvern_nest'));
			p.botin(dx, dy, this.tabla, this.nivel, 2);
		});
		// En uno, lo que brilla.
		p.items(...NIDOS[0], [{ id: 'mithril_ingot', cantidad: 1 }]);
		const enLaCumbre = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return Math.hypot(dx, dy) < CUMBRE && !tile.feature;
		};
		this.enemigos.push(...p.grupo(0, 0, 'wyvern_flight', this.nivel, { puestos: PUESTOS, aceptar: enLaCumbre }));
	}

}
