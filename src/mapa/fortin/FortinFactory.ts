import Actor from '../../entidades/Actor';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La empalizada: un cuadrado de lado 2 × RADIO + 1 alrededor del centro. */
const RADIO = 12;
/** Las torres, en las esquinas de adentro: una plataforma de tablas de 3 × 3. */
const TORRES: [number, number][] = [[-9, 9], [9, 9], [-9, -9], [9, -9]];
/** Donde se vino abajo la empalizada, del lado este. */
const BRECHA: [number, number][] = [[RADIO, 1], [RADIO, 2]];
/** El cuartel: el rectángulo de sus paredes, con la puerta hacia el patio. */
const CUARTEL = { x0: -5, y0: -10, x1: 5, y1: -4 };
const PUERTA_DEL_CUARTEL: [number, number] = [0, -4];
const COFRE: [number, number] = [0, -9];
/** El capitán en el cuartel, los dos arqueros en las torres del portón y los demás en el patio y con él (`deserter_garrison`). */
const PUESTOS: [number, number][] = [[0, -7], [-9, 9], [9, 9], [2, -6], [0, 4], [4, 1], [-3, 2], [-9, -9], [9, -9]];

/**
 * El fortín de los desertores (LPB-1 de `specs/archivo/62-locaciones-por-nivel.md`): una empalizada con torres para los arqueros, el portón al sur trabado por dentro y una brecha tapada
 * por el derrumbe, que se despeja cavando. Adentro, el cuartel, donde está el capitán con sus armas de hierro en un cofre del que lleva la
 * llave.
 */
export default class FortinFactory {

	public porton: Tile | null = null;
	public readonly brecha: Tile[] = [];
	public puertaDelCuartel: Tile | null = null;
	public cofre: Tile | null = null;
	/** Los del grupo, con el capitán primero. */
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
		p.despejar(-RADIO - 2, -RADIO - 2, RADIO + 2, RADIO + 2);
		p.rectangulo(-RADIO, -RADIO, RADIO, RADIO, 'palisade', 'dirt_floor');
		// La tranca, del lado de adentro (al norte del portón).
		this.porton = p.terreno(0, RADIO, 'barred_door_north');
		BRECHA.forEach(([dx, dy]) => this.brecha.push(p.terreno(dx, dy, 'rubble')));
		TORRES.forEach(([x, y]) => {
			for (let dx = x - 1; dx <= x + 1; dx++) {
				for (let dy = y - 1; dy <= y + 1; dy++) p.piso(dx, dy, 'plank_floor');
			}
		});
		p.feature(0, 2, 'campfire');
		this.construirCuartel();
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return Math.max(Math.abs(dx), Math.abs(dy)) < RADIO && !tile.feature;
		};
		this.enemigos.push(...p.grupo(0, 0, 'deserter_garrison', this.nivel, { puestos: PUESTOS, aceptar: adentro }));
		if (this.enemigos.length) agregarAlInventario(this.enemigos[0], EntidadFactory.crearItem('iron_key'));
	}

	private construirCuartel(): void {
		const p = this.plano;
		p.rectangulo(CUARTEL.x0, CUARTEL.y0, CUARTEL.x1, CUARTEL.y1, 'wooden_wall', 'wooden_floor');
		this.puertaDelCuartel = p.terreno(...PUERTA_DEL_CUARTEL, 'closed_door');
		[[-4, -9], [-4, -7], [-4, -5], [4, -9], [4, -7]].forEach(([dx, dy]) => p.feature(dx, dy, 'straw_bed'));
		this.cofre = p.feature(...COFRE, 'iron_bound_chest');
		p.items(...COFRE, [{ id: 'iron_mace' }, { id: 'iron_spear' }, { id: 'iron_arrow', cantidad: 20 }, { id: 'iron_ingot', cantidad: 2 }]);
		p.botin(...COFRE, this.tabla, this.nivel, 2);
		p.feature(4, -5, 'barrel');
		p.items(4, -5, [{ id: 'bread' }, { id: 'bread' }, { id: 'flask_of_beer' }]);
	}

}
