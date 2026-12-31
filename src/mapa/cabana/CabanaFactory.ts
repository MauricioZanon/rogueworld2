import Actor from '../../entidades/Actor';
import { obtenerGlobal, toString } from '../Posicion';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ponerAcompañante } from '../locaciones/compañia';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La cabaña: el rectángulo de sus paredes, con la puerta en el medio del lado sur. */
const CABANA = { x0: -4, y0: -4, x1: 4, y1: 2 };
const PUERTA: [number, number] = [0, 2];
/** Los lazos que dejó puestos el cazador. */
const LAZOS: [number, number][] = [[-8, 4], [7, 6]];
/** Dónde anda la manada (relativo al centro): cerca, pero fuera de la vista desde la puerta. */
const MANADA: [number, number] = [-10, -11];
/** Donde está atado el sabueso. */
const SABUESO: [number, number] = [6, 3];
/** Los lobos que rondan en el nivel 1 (uno: es un duelo), y cuántos más, como mucho, con los niveles. */
const LOBOS = 1;
const LOBOS_DE_MAS = 3;

/**
 * La cabaña de un cazador (LPA-1 de `specs/archivo/62-locaciones-por-nivel.md`): techada y con chimenea, así que es un refugio; afuera, un ahumadero y dos lazos; adentro, un cofre con un
 * cuchillo de desollar, flechas y con qué armar más trampas. No tiene enemigos propios: ronda una manada de lobos, que es fauna de
 * ese chunk (con su `origen`) aunque a él no le tocara ninguna.
 */
export default class CabanaFactory {

	public puerta: Tile | null = null;
	public chimenea: Tile | null = null;
	public ahumadero: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly lazos: Tile[] = [];
	public readonly lobos: Actor[] = [];
	public sabueso: Actor | null = null;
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
		p.despejar(-9, -7, 9, 8);
		p.rectangulo(CABANA.x0, CABANA.y0, CABANA.x1, CABANA.y1, 'wooden_wall', 'wooden_floor');
		this.puerta = p.terreno(...PUERTA, 'closed_door');
		this.chimenea = p.feature(0, -3, 'fireplace');
		p.feature(-3, -3, 'straw_bed');
		this.cofre = p.feature(3, -3, 'wooden_chest');
		p.items(3, -3, [{ id: 'skinning_knife' }, { id: 'arrow', cantidad: 12 }, { id: 'plant_fiber', cantidad: 6 }, { id: 'branch', cantidad: 6 }]);
		if (this.nivel > 1) p.botin(3, -3, this.tabla, this.nivel, 1);
		this.ahumadero = p.feature(6, 0, 'smoking_rack');
		p.feature(6, -2, 'barrel');
		p.items(6, -2, [{ id: 'piece_of_dried_meat' }, { id: 'piece_of_dried_meat' }]);
		LAZOS.forEach(([dx, dy]) => this.lazos.push(p.feature(dx, dy, 'snare')));
		this.ponerLobos();
		// El perro del cazador, atado afuera (SEC-4 de `specs/archivo/66-seguidores.md`).
		this.sabueso = ponerAcompañante(p, 'hound', SABUESO);
		if (this.sabueso) this.sabueso.atado = true;
	}

	private ponerLobos(): void {
		const cuantos = LOBOS + Math.min(LOBOS_DE_MAS, this.nivel - 1);
		const origen = toString(this.plano.posicion(...MANADA));
		const { x: xDelCentro } = obtenerGlobal(this.plano.posicion(0, 0));
		for (let i = 0; i < cuantos; i++) {
			// Del lado de la manada: ninguno aparece adentro de la cabaña ni en la puerta.
			const lobo = this.plano.actor(...MANADA, 'wolf', 0, 5, (tile) => obtenerGlobal(tile.posicion).x < xDelCentro + CABANA.x0);
			if (!lobo) continue;
			lobo.origen = origen;
			this.lobos.push(lobo);
		}
	}

}
