import Actor from '../../entidades/Actor';
import { botin, TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** Hasta dónde se despeja la superficie alrededor del edificio, para que se pueda llegar a la puerta. */
const DESPEJE = 4;
/** El pasillo bajo tierra, hacia el este desde el vestíbulo: la roca viva y después el pasaje inundado. */
const PRIMERA_ROCA = 3;
const TILES_DE_ROCA = 2;
const TILES_INUNDADOS = 6;
/** La cámara (7 × 5 por dentro), justo después del pasaje. */
const ANCHO_DE_LA_CAMARA = 7;
const ALTO_DE_LA_CAMARA = 2;
/** Dónde está cada uno del grupo, por su orden y relativo al primero (el jefe), que está junto al cofre. */
const PUESTOS: [number, number][] = [[0, 0], [-3, -1], [-2, 1], [-1, -1], [-3, 1], [-2, -1], [-1, 1]];

/**
 * Una bóveda arcana (MAGL-1 y MAGL-2 de `specs/archivo/38-contenido-magico.md`): la locación que combina las barreras. En la superficie, un
 * edificio de ladrillo de 5 × 5 cerrado por una puerta sellada al sur, con la escalera en el medio. Abajo, a oscuras, un vestíbulo
 * con la subida y, hacia el este, un pasillo cerrado por dos tiles de roca viva, un pasaje inundado de 6 tiles y la cámara: un
 * grupo de rol `jefe` (`necromancer_coven`: el nigromante y `nivel − 2` esqueletos) y un cofre con botín de un nivel más y un objeto mágico. Todo entre paredes de
 * ladrillo, que no se cavan; bajo tierra, el ladrillo solo reemplaza a lo intransitable.
 */
export default class BovedaArcanaFactory {

	public sello: Tile | null = null;
	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	public readonly rocaViva: Tile[] = [];
	public readonly pasaje: Tile[] = [];
	public cofre: Tile | null = null;
	/** Los del grupo de la cámara, con el jefe (el nigromante) primero. */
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
		this.construirEdificio();
		this.construirVestibulo();
		const entrada = this.construirPasillo();
		this.construirCamara(entrada);
	}

	private construirEdificio(): void {
		const p = this.plano;
		p.despejar(-DESPEJE, -DESPEJE, DESPEJE, DESPEJE);
		p.rectangulo(-2, -2, 2, 2, 'brick_wall', 'brick_floor');
		this.sello = p.terreno(0, 2, 'sealed_door');
		this.escalera = p.feature(0, 0, 'downstairs');
	}

	private construirVestibulo(): void {
		this.plano.rectangulo(-2, -2, 2, 2, 'brick_wall', 'brick_floor', 1);
		this.subida = this.plano.feature(0, 0, 'upstairs', 1);
		this.plano.piso(2, 0, 'brick_floor', 1);
	}

	/** La roca viva y el pasaje inundado, entre paredes. Devuelve el `dx` de la entrada a la cámara. */
	private construirPasillo(): number {
		const fin = PRIMERA_ROCA + TILES_DE_ROCA + TILES_INUNDADOS;
		for (let dx = PRIMERA_ROCA; dx < fin; dx++) {
			if (dx < PRIMERA_ROCA + TILES_DE_ROCA) {
				this.rocaViva.push(this.plano.piso(dx, 0, 'living_rock', 1));
			} else {
				this.pasaje.push(this.plano.piso(dx, 0, 'flooded_passage', 1));
			}
			this.pared(dx, -1);
			this.pared(dx, 1);
		}
		return fin;
	}

	/** La cámara, con la entrada en su pared oeste (`entrada`). */
	private construirCamara(entrada: number): void {
		const p = this.plano;
		const este = entrada + ANCHO_DE_LA_CAMARA + 1;
		p.rectangulo(entrada, -ALTO_DE_LA_CAMARA - 1, este, ALTO_DE_LA_CAMARA + 1, 'brick_wall', 'brick_floor', 1);
		p.piso(entrada, 0, 'brick_floor', 1);
		const fondo = este - 2;
		this.cofre = p.feature(fondo, 0, 'wooden_chest', 1);
		p.botin(fondo, 0, this.tabla, this.nivel + 1, 3, 1);
		p.items(fondo, 0, botin('magic', this.nivel, 1), 1);
		p.feature(fondo, -ALTO_DE_LA_CAMARA, 'pile_of_bones', 1);
		p.feature(fondo, ALTO_DE_LA_CAMARA, 'pile_of_bones', 1);
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return tile !== this.cofre && dx > entrada && dx < este && Math.abs(dy) <= ALTO_DE_LA_CAMARA;
		};
		this.enemigos.push(...p.encuentro(fondo - 1, 0, this.faccion, this.nivel, { dz: 1, radio: 3, rol: 'jefe', puestos: PUESTOS, aceptar: adentro }));
	}

	/** Una pared de ladrillo, solo donde es intransitable: no tapa los pisos de otra estructura. */
	private pared(dx: number, dy: number): void {
		const tile = this.plano.tile(dx, dy, 1);
		if (tile.terreno.flags.has('INTRANSITABLE')) this.plano.terreno(dx, dy, 'brick_wall', 1);
	}

}
