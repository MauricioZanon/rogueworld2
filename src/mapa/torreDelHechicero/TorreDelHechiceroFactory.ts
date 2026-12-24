import Actor from '../../entidades/Actor';
import { ponerVecino } from '../aldea/vecinos';
import { botin, TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** El muro de la torre: los tiles a esta distancia euclídea del centro, del interior (excluido) al exterior (excluido). */
const MURO = { interior: 5.5, exterior: 6.5 };
const PUERTA: [number, number] = [0, 6];
/** El cuarto sellado, pegado a la torre por el este: comparte su pared oeste, donde está el sello. */
const CUARTO = { x0: 6, y0: -3, x1: 12, y1: 3 };
/** Lo que cuidan los gólems: el medio del cuarto (con el `radio` de su `guarda`, todo). */
const MEDIO_DEL_CUARTO: [number, number] = [9, 0];
const GOLEMS: [number, number][] = [[9, -2], [9, 2]];
const COFRE: [number, number] = [11, 0];

/**
 * La torre de un hechicero (LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`): su dueño, que no se mete con nadie, enseña lo más alto de dos escuelas y vende grimorios. El cuarto de al
 * lado, donde guarda lo mejor, está sellado y lo cuidan dos gólems que atacan a quien entra sin permiso: el sello lo abre el hechicero, a
 * quien ya confía en él, o se rompe con magia. Es el «piso de arriba» de la spec: en el mapa no hay niveles sobre la superficie.
 */
export default class TorreDelHechiceroFactory {

	public hechicero: Actor | null = null;
	public puerta: Tile | null = null;
	public sello: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly golems: Actor[] = [];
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
		p.despejar(-9, -9, 14, 9);
		for (let dx = -7; dx <= 7; dx++) {
			for (let dy = -7; dy <= 7; dy++) {
				const distancia = Math.hypot(dx, dy);
				if (distancia < MURO.interior) {
					p.piso(dx, dy, 'brick_floor');
				} else if (distancia < MURO.exterior) {
					p.terreno(dx, dy, 'brick_wall');
				}
			}
		}
		this.construirCuarto();
		this.puerta = p.terreno(...PUERTA, 'closed_door');
		p.feature(0, -3, 'brazier');
		p.feature(-3, -3, 'straw_bed');
		p.feature(-4, 1, 'alchemy_bench');
		[[-2, -4], [2, -4], [3, -3], [3, 3]].forEach(([dx, dy]) => p.feature(dx, dy, 'bookshelf'));
		this.hechicero = ponerVecino(p, { id: 'sorcerer', cama: [-3, -3], trabajo: [0, 0] }, this.nivel, this.tabla);
	}

	private construirCuarto(): void {
		const p = this.plano;
		p.rectangulo(CUARTO.x0, CUARTO.y0, CUARTO.x1, CUARTO.y1, 'brick_wall', 'brick_floor');
		this.sello = p.terreno(CUARTO.x0, 0, 'sealed_door');
		this.cofre = p.feature(...COFRE, 'wooden_chest');
		p.items(...COFRE, [...botin('magic', this.nivel, 2), ...botin('grimoires', this.nivel, 1)]);
		p.botin(...COFRE, this.tabla, this.nivel, 1);
		GOLEMS.forEach(([dx, dy]) => {
			const golem = p.actor(dx, dy, 'tower_golem', 0, 1);
			if (!golem) return;
			golem.aiComp.trabajo = p.posicion(...MEDIO_DEL_CUARTO);
			this.golems.push(golem);
		});
	}

}
