import Actor from '../../entidades/Actor';
import RNG from '../../utils/RNG/RNG';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import { obtenerGlobal, PosicionGlobal } from '../Posicion';
import { abrirPaso } from '../subsuelo/entradas';
import Tile from '../Tile';

/** Hasta qué distancia euclídea del centro llega la caverna, y su pared. */
const CAVERNA = 9.5;
const PARED = 11.5;
/** La garganta, al sur: el único paso. */
const GARGANTA = { desde: 9, hasta: 11 };
/** Lo que juntó: al norte, detrás de ella. */
const TESORO: [number, number] = [0, -8];
const LUGAR_DE_LA_REINA: [number, number] = [0, -5];
/** La reina, primero, y las suyas alrededor. */
const PUESTOS: [number, number][] = [[0, 0], [-4, 1], [4, 1], [-3, 5], [3, 5], [-6, 4], [6, 4], [0, 7]];
/** Los restos de los que comieron. */
const MONTONES_DE_HUESOS = 9;

/**
 * La guarida de la reina araña (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`), en las cavernas de hongos: una caverna redonda con una garganta al sur por
 * único paso, llena de huesos. La reina (el jefe) y su cría la cuidan, con lo que llevaban los que cayeron. Su centro ya está bajo tierra.
 */
export default class NidoDeAranasFactory {

	/** El tile de la garganta que da a la caverna. */
	public entrada: Tile | null = null;
	public cofre: Tile | null = null;
	/** La reina, primero, y sus arañas. */
	public readonly enemigos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly tabla: string;
	private readonly centro: PosicionGlobal;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.centro = obtenerGlobal(contexto.centro);
		this.nivel = contexto.nivel;
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		const p = this.plano;
		const pisos: Tile[] = [];
		const hasta = Math.ceil(PARED);
		for (let dx = -hasta; dx <= hasta; dx++) {
			for (let dy = -hasta; dy <= hasta; dy++) {
				const distancia = Math.hypot(dx, dy);
				if (distancia < CAVERNA) {
					pisos.push(p.piso(dx, dy, 'dirt_floor'));
				} else if (distancia < PARED) {
					p.terreno(dx, dy, 'stone_wall');
				}
			}
		}
		for (let dy = GARGANTA.desde; dy <= GARGANTA.hasta; dy++) p.piso(0, dy, 'dirt_floor');
		this.entrada = p.tile(0, GARGANTA.desde);
		const { x, y, z } = this.centro;
		const afuera = y + GARGANTA.hasta + 1;
		abrirPaso({ x, y: afuera, z }, (lugar) => lugar.y > afuera);

		this.cofre = p.feature(...TESORO, 'wooden_chest');
		p.items(...TESORO, [{ id: 'antidote' }, { id: 'antidote' }]);
		p.botin(...TESORO, this.tabla, this.nivel, 4);
		const libres = pisos.filter((tile) => !tile.feature);
		for (let i = 0; i < MONTONES_DE_HUESOS && libres.length; i++) {
			const { dx, dy } = p.relativa(libres.splice(RNG.getRandomHasta(libres.length), 1)[0]);
			p.feature(dx, dy, 'pile_of_bones');
		}
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return Math.hypot(dx, dy) < CAVERNA && tile !== this.cofre;
		};
		this.enemigos.push(...p.grupo(...LUGAR_DE_LA_REINA, 'spider_queens_brood', this.nivel, { puestos: PUESTOS, aceptar: adentro }));
	}

}
