import Actor from '../../entidades/Actor';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** El radio de la isla, y hasta dónde llega el agua profunda que la rodea. */
const RADIO_DE_LA_ISLA = 2.5;
const RADIO_DEL_AGUA = 5.5;
/** Las columnas rotas de la isla. */
const COLUMNAS = [[-1, -2], [1, -2], [-1, 2], [1, 2]];
/** El largo del pasaje inundado, sin la bolsa de aire, en el nivel 0: suma 2 por nivel. */
const LARGO_DEL_PASAJE = 16;
/** El ancho de la cámara por dentro, y su alto (de `-ALTO` a `ALTO`). */
const ANCHO_DE_LA_CAMARA = 5;
const ALTO_DE_LA_CAMARA = 2;

/**
 * Unas ruinas sumergidas (spec `specs/archivo/37-barreras-magicas.md`, BML-3), en un lago. En la superficie, una isla de ladrillo con columnas rotas y la
 * escalera, rodeada de agua profunda (se llega nadando o respirando bajo el agua). Abajo, un cuarto de ladrillo y, hacia el este, un
 * pasaje inundado de `16 + 2 × nivel` tiles entre paredes de ladrillo, con una bolsa de aire en el medio, que lleva a una cámara cerrada
 * por una puerta sellada: un cofre con botín de un nivel más y `nivel` grupos que deambulan (zombis), los ahogados. Bajo tierra, el ladrillo solo reemplaza a
 * lo intransitable.
 */
export default class RuinasSumergidasFactory {

	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	/** Los tiles inundados del pasaje, en orden (sin la bolsa de aire). */
	public readonly pasaje: Tile[] = [];
	public bolsa: Tile | null = null;
	public sello: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly enemigos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly faccion: string;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.faccion = contexto.faccion ?? 'undead';
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		this.construirIsla();
		this.construirCuarto();
		const fin = this.construirPasaje();
		this.construirCamara(fin + 1);
	}

	private construirIsla(): void {
		const p = this.plano;
		const radio = Math.ceil(RADIO_DEL_AGUA);
		for (let dx = -radio; dx <= radio; dx++) {
			for (let dy = -radio; dy <= radio; dy++) {
				const distancia = Math.sqrt((dx * dx) + (dy * dy));
				if (distancia > RADIO_DEL_AGUA) continue;
				if (distancia <= RADIO_DE_LA_ISLA) {
					p.piso(dx, dy, 'brick_floor');
				} else if (p.terreno(dx, dy, 'deep_water')) {
					p.feature(dx, dy, null);
				}
			}
		}
		COLUMNAS.forEach(([dx, dy]) => p.terreno(dx, dy, 'brick_wall'));
		this.escalera = p.feature(0, 0, 'downstairs');
	}

	private construirCuarto(): void {
		this.plano.rectangulo(-2, -2, 2, 2, 'brick_wall', 'brick_floor', 1);
		this.subida = this.plano.feature(0, 0, 'upstairs', 1);
		this.plano.piso(2, 0, 'brick_floor', 1);
	}

	/** El pasaje, hacia el este desde la puerta del cuarto. Devuelve el `dx` de su último tile. */
	private construirPasaje(): number {
		const largo = LARGO_DEL_PASAJE + (2 * this.nivel);
		const medio = 3 + Math.floor(largo / 2);
		const fin = 3 + largo;
		for (let dx = 3; dx <= fin; dx++) {
			if (dx === medio) {
				this.bolsa = this.plano.piso(dx, 0, 'brick_floor', 1);
			} else {
				this.pasaje.push(this.plano.piso(dx, 0, 'flooded_passage', 1));
			}
			this.pared(dx, -1);
			this.pared(dx, 1);
		}
		return fin;
	}

	/** La cámara, con la puerta sellada en `puerta` (su pared oeste). */
	private construirCamara(puerta: number): void {
		const p = this.plano;
		const este = puerta + ANCHO_DE_LA_CAMARA + 1;
		p.rectangulo(puerta, -ALTO_DE_LA_CAMARA - 1, este, ALTO_DE_LA_CAMARA + 1, 'brick_wall', 'brick_floor', 1);
		this.sello = p.terreno(puerta, 0, 'sealed_door', 1);
		const medio = puerta + Math.ceil(ANCHO_DE_LA_CAMARA / 2);
		this.cofre = p.feature(medio, 0, 'wooden_chest', 1);
		p.botin(medio, 0, this.tabla, this.nivel + 1, 3, 1);
		p.feature(medio - 1, -ALTO_DE_LA_CAMARA, 'pile_of_bones', 1);
		p.feature(medio + 1, ALTO_DE_LA_CAMARA, 'pile_of_bones', 1);
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return tile !== this.cofre && dx > puerta && dx < este && Math.abs(dy) <= ALTO_DE_LA_CAMARA;
		};
		for (let i = 0; i < this.nivel; i++) {
			this.enemigos.push(...p.encuentro(medio + 1, i % 2 === 0 ? -1 : 1, this.faccion, this.nivel, { dz: 1, radio: 3, rol: 'errantes', aceptar: adentro }));
		}
	}

	/** Una pared de ladrillo, solo donde es intransitable: no tapa los pisos de otra estructura. */
	private pared(dx: number, dy: number): void {
		const tile = this.plano.tile(dx, dy, 1);
		if (tile.terreno.flags.has('INTRANSITABLE')) this.plano.terreno(dx, dy, 'brick_wall', 1);
	}

}
