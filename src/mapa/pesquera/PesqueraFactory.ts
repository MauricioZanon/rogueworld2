import EntidadFactory from '../../entidades/EntidadFactory';
import type { IdEntidad } from '../../types/types';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La casilla: el rectángulo de sus paredes, con la puerta del lado del agua. */
const CASILLA = { x0: -8, y0: -3, x1: -2, y1: 3 };
const PUERTA: [number, number] = [-2, 0];
/** La tierra que la rodea. */
const ORILLA = { x0: -10, y0: -6, x1: 1, y1: 6 };
/** El agua, al este: la orilla es poco profunda. */
const AGUA = { x0: 2, y0: -6, x1: 12, y1: 6 };
const ANCHO_DE_LA_ORILLA = 2;
/** El muelle, desde la orilla. */
const MUELLE = { x0: 0, x1: 7 };
/** La balsa, amarrada al costado del muelle, y las nasas. */
const BALSA: [number, number] = [6, 1];
const NASAS: [number, number][] = [[2, -4], [3, 4]];
/** Hasta dónde busca tierra el vado, si la casilla quedó en el medio de un lago. */
const FIN_DEL_VADO = -14;
/** Cuánto le queda a la caña que dejaron. */
const USOS_DE_LA_CAÑA = 12;

/**
 * La casilla de un pescador (PEI-1 de `specs/archivo/67-pesca-y-botes.md`), en un lago o en la costa: un muelle de tablones sobre el agua profunda, una
 * balsa amarrada, dos nasas en la orilla y, adentro, una caña gastada, carnada y el manual básico. No tiene enemigos. En el medio de un lago, un
 * vado va hacia el oeste hasta la tierra, si está cerca.
 */
export default class PesqueraFactory {

	public puerta: Tile | null = null;
	public balsa: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly muelle: Tile[] = [];
	public readonly nasas: Tile[] = [];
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
		this.construirVado();
		this.construirOrilla();
		for (let dx = AGUA.x0; dx <= AGUA.x1; dx++) {
			for (let dy = AGUA.y0; dy <= AGUA.y1; dy++) this.agua(dx, dy, dx < AGUA.x0 + ANCHO_DE_LA_ORILLA ? 'shallow_water' : 'deep_water');
		}
		for (let dx = MUELLE.x0; dx <= MUELLE.x1; dx++) this.muelle.push(p.piso(dx, 0, 'plank_floor' as IdEntidad));
		this.balsa = p.feature(...BALSA, 'raft' as IdEntidad);
		NASAS.forEach(([dx, dy]) => this.nasas.push(p.feature(dx, dy, 'fish_trap' as IdEntidad)));

		p.rectangulo(CASILLA.x0, CASILLA.y0, CASILLA.x1, CASILLA.y1, 'wooden_wall', 'wooden_floor');
		this.puerta = p.terreno(...PUERTA, 'closed_door');
		p.feature(-7, -2, 'straw_bed');
		p.feature(-7, 2, 'barrel');
		p.items(-7, 2, [{ id: 'piece_of_smoked_fish' as IdEntidad }, { id: 'piece_of_smoked_fish' as IdEntidad }]);
		this.cofre = p.feature(-3, -2, 'wooden_chest');
		p.items(-3, -2, [{ id: 'anglers_primer' as IdEntidad }, { id: 'worm' as IdEntidad, cantidad: 8 }, { id: 'plant_fiber', cantidad: 6 }]);
		const caña = EntidadFactory.crearItem('fishing_rod' as IdEntidad);
		caña.durabilidad = USOS_DE_LA_CAÑA;
		this.cofre.agregarItem(caña);
		if (this.nivel > 1) p.botin(-3, -2, this.tabla, this.nivel, 1);
	}

	/** El suelo que rodea la casilla: lo que era agua o no se pisaba pasa a arena. */
	private construirOrilla(): void {
		const p = this.plano;
		for (let dx = ORILLA.x0; dx <= ORILLA.x1; dx++) {
			for (let dy = ORILLA.y0; dy <= ORILLA.y1; dy++) {
				const { flags } = p.tile(dx, dy).terreno;
				if (flags.has('AGUA') || flags.has('INTRANSITABLE')) p.piso(dx, dy, 'sand' as IdEntidad);
			}
		}
	}

	private construirVado(): void {
		for (let dx = ORILLA.x0 - 1; dx >= FIN_DEL_VADO; dx--) {
			const { terreno } = this.plano.tile(dx, 0);
			if (!terreno.flags.has('INTRANSITABLE')) continue;
			this.agua(dx, 0, 'shallow_water');
		}
	}

	/** Agua, salvo donde hay alguien: no se lo deja en lo profundo. */
	private agua(dx: number, dy: number, id: IdEntidad): void {
		if (this.plano.terreno(dx, dy, id)) this.plano.feature(dx, dy, null);
	}

}
