import Actor from '../../entidades/Actor';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** El radio del barro maldito. */
const RADIO_DEL_BARRO = 8.5;
/** A qué distancia del centro rondan los enemigos, fuera del barro. */
const DISTANCIA_DE_LOS_ENEMIGOS = 10;
/** Los huesos del explorador que no volvió, cerca del borde. */
const HUESOS = { dx: -7, dy: 0 };

/**
 * Un pantano maldito (spec `specs/archivo/37-barreras-magicas.md`, BML-4). Todo en un círculo de radio 8 pasa a ser barro maldito, que enferma
 * a quien lo pisa (la fiebre del pantano, que se vuelve podredumbre). En el centro, un sarcófago hundido con botín de un nivel más;
 * cerca del borde, los huesos de un explorador con un tónico amargo y vendas. Alrededor, fuera del barro, `nivel` grupos que deambulan (zombis).
 */
export default class PantanoMalditoFactory {

	public readonly barro: Tile[] = [];
	public sarcofago: Tile | null = null;
	public huesos: Tile | null = null;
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
		this.construirBarro();
		const p = this.plano;
		this.sarcofago = p.feature(0, 0, 'sarcophagus');
		p.botin(0, 0, this.tabla, this.nivel + 1, 3);
		this.huesos = p.feature(HUESOS.dx, HUESOS.dy, 'pile_of_bones');
		p.items(HUESOS.dx, HUESOS.dy, [{ id: 'bitter_tonic' }, { id: 'bandage', cantidad: 2 }]);
		this.ponerEnemigos();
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
	private ponerEnemigos(): void {
		const fuera = (tile: Tile): boolean => tile.terreno.id !== 'cursed_mire';
		for (let i = 0; i < this.nivel; i++) {
			const angulo = (2 * Math.PI * i) / this.nivel;
			const dx = Math.round(DISTANCIA_DE_LOS_ENEMIGOS * Math.cos(angulo));
			const dy = Math.round(DISTANCIA_DE_LOS_ENEMIGOS * Math.sin(angulo));
			this.enemigos.push(...this.plano.encuentro(dx, dy, this.faccion, this.nivel, { radio: 4, rol: 'errantes', aceptar: fuera }));
		}
	}

}
