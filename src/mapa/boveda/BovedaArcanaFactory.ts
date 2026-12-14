import Actor from '../../entidades/Actor';
import { botin, objetoMagico } from '../locaciones/botin';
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

/**
 * Una bóveda arcana (MAGL-1 y MAGL-2 de `specs/archivo/contenido-magico.md`): la locación que combina las barreras. En la superficie, un
 * edificio de ladrillo de 5 × 5 cerrado por una puerta sellada al sur, con la escalera en el medio. Abajo, a oscuras, un vestíbulo
 * con la subida y, hacia el este, un pasillo cerrado por dos tiles de roca viva, un pasaje inundado de 6 tiles y la cámara: el
 * nigromante, `nivel − 2` esqueletos (al menos uno) y un cofre con botín de un nivel más y un objeto mágico. Todo entre paredes de
 * ladrillo, que no se cavan; bajo tierra, el ladrillo solo reemplaza a lo intransitable.
 */
export default class BovedaArcanaFactory {

	public sello: Tile | null = null;
	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	public readonly rocaViva: Tile[] = [];
	public readonly pasaje: Tile[] = [];
	public cofre: Tile | null = null;
	public nigromante: Actor | null = null;
	public readonly esqueletos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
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
		p.rectangulo(-2, -2, 2, 2, 'pared_ladrillo', 'piso_ladrillo');
		this.sello = p.terreno(0, 2, 'puerta_sellada');
		this.escalera = p.feature(0, 0, 'escalera_bajada');
	}

	private construirVestibulo(): void {
		this.plano.rectangulo(-2, -2, 2, 2, 'pared_ladrillo', 'piso_ladrillo', 1);
		this.subida = this.plano.feature(0, 0, 'escalera_subida', 1);
		this.plano.piso(2, 0, 'piso_ladrillo', 1);
	}

	/** La roca viva y el pasaje inundado, entre paredes. Devuelve el `dx` de la entrada a la cámara. */
	private construirPasillo(): number {
		const fin = PRIMERA_ROCA + TILES_DE_ROCA + TILES_INUNDADOS;
		for (let dx = PRIMERA_ROCA; dx < fin; dx++) {
			if (dx < PRIMERA_ROCA + TILES_DE_ROCA) {
				this.rocaViva.push(this.plano.piso(dx, 0, 'roca_viva', 1));
			} else {
				this.pasaje.push(this.plano.piso(dx, 0, 'agua_sumergida', 1));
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
		p.rectangulo(entrada, -ALTO_DE_LA_CAMARA - 1, este, ALTO_DE_LA_CAMARA + 1, 'pared_ladrillo', 'piso_ladrillo', 1);
		p.piso(entrada, 0, 'piso_ladrillo', 1);
		const fondo = este - 2;
		this.cofre = p.feature(fondo, 0, 'cofre', 1);
		p.items(fondo, 0, [...botin(this.nivel + 1, 3), objetoMagico(this.nivel)], 1);
		p.feature(fondo, -ALTO_DE_LA_CAMARA, 'huesos', 1);
		p.feature(fondo, ALTO_DE_LA_CAMARA, 'huesos', 1);
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return tile !== this.cofre && dx > entrada && dx < este && Math.abs(dy) <= ALTO_DE_LA_CAMARA;
		};
		this.nigromante = p.actor(fondo - 1, 0, 'nigromante', 1, 3, adentro);
		const esqueletos = Math.max(1, this.nivel - 2);
		for (let i = 0; i < esqueletos; i++) {
			const esqueleto = p.actor(entrada + 2 + (i % 3), i % 2 === 0 ? -1 : 1, 'esqueleto', 1, 3, adentro);
			if (esqueleto) this.esqueletos.push(esqueleto);
		}
	}

	/** Una pared de ladrillo, solo donde es intransitable: no tapa los pisos de otra estructura. */
	private pared(dx: number, dy: number): void {
		const tile = this.plano.tile(dx, dy, 1);
		if (tile.terreno.flags.has('INTRANSITABLE')) this.plano.terreno(dx, dy, 'pared_ladrillo', 1);
	}

}
