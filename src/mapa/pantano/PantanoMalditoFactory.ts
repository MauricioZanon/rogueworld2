import Actor from '../../entidades/Actor';
import { botin } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** El radio del barro maldito. */
const RADIO_DEL_BARRO = 8.5;
/** A qué distancia del centro rondan los zombis, fuera del barro. */
const DISTANCIA_DE_LOS_ZOMBIS = 10;
/** Los huesos del explorador que no volvió, cerca del borde. */
const HUESOS = { dx: -7, dy: 0 };

/**
 * Un pantano maldito (spec `specs/archivo/37-barreras-magicas.md`, BML-4). Todo en un círculo de radio 8 pasa a ser barro maldito, que enferma
 * a quien lo pisa (la fiebre del pantano, que se vuelve podredumbre). En el centro, un sarcófago hundido con botín de un nivel más;
 * cerca del borde, los huesos de un explorador con un tónico amargo y vendas. Alrededor, fuera del barro, `nivel` zombis.
 */
export default class PantanoMalditoFactory {

	public readonly barro: Tile[] = [];
	public sarcofago: Tile | null = null;
	public huesos: Tile | null = null;
	public readonly zombis: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
	}

	public construir(): void {
		this.construirBarro();
		const p = this.plano;
		this.sarcofago = p.feature(0, 0, 'sarcophagus');
		p.items(0, 0, botin(this.nivel + 1, 3));
		this.huesos = p.feature(HUESOS.dx, HUESOS.dy, 'pile_of_bones');
		p.items(HUESOS.dx, HUESOS.dy, [{ id: 'bitter_tonic' }, { id: 'bandage', cantidad: 2 }]);
		this.ponerZombis();
	}

	private construirBarro(): void {
		const radio = Math.floor(RADIO_DEL_BARRO);
		for (let dx = -radio; dx <= radio; dx++) {
			for (let dy = -radio; dy <= radio; dy++) {
				if (Math.sqrt((dx * dx) + (dy * dy)) > RADIO_DEL_BARRO) continue;
				const tile = this.plano.terreno(dx, dy, 'cursed_mire');
				if (tile) this.barro.push(tile);
			}
		}
	}

	/** Repartidos en un anillo alrededor del barro, cada uno en el tile libre más cercano que no es barro maldito. */
	private ponerZombis(): void {
		const fuera = (tile: Tile): boolean => tile.terreno.id !== 'cursed_mire';
		for (let i = 0; i < this.nivel; i++) {
			const angulo = (2 * Math.PI * i) / this.nivel;
			const dx = Math.round(DISTANCIA_DE_LOS_ZOMBIS * Math.cos(angulo));
			const dy = Math.round(DISTANCIA_DE_LOS_ZOMBIS * Math.sin(angulo));
			const zombi = this.plano.actor(dx, dy, 'zombie', 0, 4, fuera);
			if (zombi) this.zombis.push(zombi);
		}
	}

}
