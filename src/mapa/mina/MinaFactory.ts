import Actor from '../../entidades/Actor';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { TABLA_GENERAL } from '../locaciones/botin';
import { conFactor, ContextoDeFabrica } from '../locaciones/contexto';
import { encuentro } from '../locaciones/encuentros';
import { armarEstructura, Estructura } from '../locaciones/estructura';
import { ponerGrupo } from '../locaciones/habitantes';
import { ItemDelPlano, Plano } from '../locaciones/plano';
import Mapa from '../Mapa';
import { obtenerGlobal } from '../Posicion';
import { bajarAlProfundo } from '../subsuelo/entradas';
import Tile from '../Tile';

/** Cada cuántos tiles de la galería sale un ramal, hacia el norte o hacia el sur. */
const SEPARACION_DE_RAMALES = 4;
const LARGO_DE_RAMAL = { min: 3, max: 6 };
/** La fracción de las paredes de la mina que son vetas. */
const CHANCE_DE_VETA = 0.12;
/** De qué son, con su peso (MTL-1 de `specs/archivo/60-materiales-y-equipo.md`): la plata, recién en una de nivel 4. */
const METALES_DE_LAS_VETAS: { id: IdEntidad, peso: number, desde?: number }[] = [
	{ id: 'iron_vein', peso: 50 }, { id: 'copper_vein', peso: 30 }, { id: 'tin_vein', peso: 20 }, { id: 'silver_vein', peso: 15, desde: 4 },
];
/** El canal de `getAleatorioDePosicion` con que cada veta elige su metal: no consume números de la secuencia. */
const CANAL_DE_VETAS = 14;
/** Lo que quedó detrás del derrumbe. */
const DETRAS_DEL_DERRUMBE: ItemDelPlano[] = [{ id: 'lantern' }, { id: 'flask_of_lamp_oil', cantidad: 2 }, { id: 'chunk_of_iron_ore', cantidad: 3 }];
/** Los enemigos no aparecen a menos de esto de la escalera: el que baja tiene un momento para ver dónde está. */
const DISTANCIA_DE_LOS_ENEMIGOS = 6;
/** Desde qué nivel puede tener una escalera al segundo subsuelo, y con qué chance (SUD-2 de `specs/archivo/63-subsuelo-profundo.md`). */
const NIVEL_CON_BAJADA = 5;
const CHANCE_DE_BAJADA = 0.5;
/** Cuántos depósitos de sal hay en las galerías. */
const DEPOSITOS_DE_SAL = 3;

/**
 * Una mina abandonada (spec `specs/archivo/30-locaciones-procedurales.md`, LOCN-6). En la superficie, un cobertizo de madera con la escalera; abajo,
 * una galería de este a oeste (de `10 + 2 × nivel` tiles hacia cada lado) con ramales al norte y al sur que terminan en
 * cámaras de 3 × 3, vetas de metal en las paredes, un pico tirado, el ramal más alejado tapado por un derrumbe (con un farol,
 * aceite y mineral en su cámara) y `1 + nivel` grupos que deambulan (zombis) lejos de la escalera. Al final de la galería, una cámara en roca viva
 * (spec `specs/archivo/37-barreras-magicas.md`, BML-2). Una de cada dos de nivel 5 o más tiene, en la otra punta, una escalera al segundo subsuelo. Bajo tierra solo excava lo intransitable.
 */
export default class MinaFactory {

	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	/** La escalera al segundo subsuelo, si tiene. */
	public bajada: Tile | null = null;
	public derrumbe: Tile | null = null;
	/** El centro de la cámara de detrás del derrumbe, con el farol. */
	public botin: Tile | null = null;
	public readonly pisos = new Set<Tile>();
	public readonly vetas: Tile[] = [];
	public readonly enemigos: Actor[] = [];
	public readonly sal: Tile[] = [];
	/** El centro de la cámara profunda, con su botín, y la roca viva que la rodea (BML-2 de `specs/archivo/37-barreras-magicas.md`). */
	public camaraProfunda: Tile | null = null;
	public readonly rocaViva: Tile[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly grupos: number;
	private readonly faccion: string;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.grupos = conFactor(1 + contexto.nivel, contexto);
		this.faccion = contexto.faccion ?? 'undead';
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		this.construirCobertizo();
		this.excavarGaleria();
		// Antes de las vetas (la roca viva no es una veta) y sin azar: no cambia lo que sale del `RNG` para lo demás.
		this.construirCamaraProfunda();
		this.ponerVetas();
		this.ponerEnemigos();
		// Al final, por lo mismo: el botín usa el `RNG`.
		this.plano.botin(this.oesteDeLaCamara() + 2, 0, this.tabla, this.nivel + 1, 2, 1);
		this.plano.items(this.oesteDeLaCamara() + 2, 0, [{ id: 'chunk_of_iron_ore', cantidad: 4 }], 1);
		this.ponerSal();
		if (this.nivel >= NIVEL_CON_BAJADA && RNG.getRandom() < CHANCE_DE_BAJADA) this.ponerBajada();
	}

	/** La escalera al segundo subsuelo: lo más cerca posible de la punta oeste de la galería, donde se llega sin pasar por el derrumbe. */
	private ponerBajada(): void {
		const detras = this.detrasDelDerrumbe();
		const alFondo = (tile: Tile): number => this.plano.relativa(tile).dx;
		const candidatos = [...this.pisos].filter((tile) => !detras.has(tile) && Math.abs(alFondo(tile)) >= DISTANCIA_DE_LOS_ENEMIGOS);
		this.bajada = bajarAlProfundo(candidatos.sort((a, b) => alFondo(a) - alFondo(b)));
	}

	/** Los depósitos de sal (CNS-3 de `specs/archivo/55-agricultura-y-conservacion.md`): en pisos libres de la mina, lejos de la escalera. */
	private ponerSal(): void {
		const lejos = (tile: Tile): boolean => Math.abs(this.plano.relativa(tile).dx) >= DISTANCIA_DE_LOS_ENEMIGOS;
		// Pegados a una pared: no cortan nada (se pisan), pero en el medio de la galería quedarían raros.
		const libres = [...this.pisos].filter((tile) => !tile.feature && tile.items.length === 0 && lejos(tile)
			&& Mapa.obtenerTilesAdyacentesOrtogonales(tile.posicion).some(({ terreno }) => terreno.flags.has('INTRANSITABLE')));
		for (let i = 0; i < DEPOSITOS_DE_SAL && libres.length; i++) {
			const [tile] = libres.splice(RNG.getRandomHasta(libres.length), 1);
			tile.feature = EntidadFactory.obtenerDefinicion('salt_deposit');
			this.sal.push(tile);
		}
	}

	/** La mina, para los cambios de su variante (VARE-1 de `specs/archivo/47-variantes-de-locaciones.md`): sin la cámara de roca viva. */
	public estructura(): Estructura {
		return armarEstructura({ subida: this.subida, pisos: this.pisos });
	}

	/** Donde empieza la cámara profunda: justo después del final de la galería, al este. */
	private oesteDeLaCamara(): number {
		return 10 + (2 * this.nivel) + 1;
	}

	/**
	 * La cámara profunda (spec `specs/archivo/37-barreras-magicas.md`, BML-2): al final de la galería, al este, una cámara de 3 × 3 rodeada de
	 * roca viva, que solo abre moldear piedra; su botín (de un nivel más, y mineral) lo pone `construir` al final. No es parte de
	 * los pisos de la mina (no hay enemigos ni vetas ahí).
	 */
	private construirCamaraProfunda(): void {
		const oeste = this.oesteDeLaCamara();
		const { paredes } = this.plano.rectangulo(oeste, -2, oeste + 4, 2, 'living_rock', 'stone_floor', 1);
		this.rocaViva.push(...paredes);
		this.camaraProfunda = this.plano.tile(oeste + 2, 0, 1);
	}

	private construirCobertizo(): void {
		const p = this.plano;
		p.despejar(-4, -4, 4, 4);
		p.rectangulo(-2, -2, 2, 2, 'wooden_wall', 'wooden_floor');
		p.terreno(0, 2, 'closed_door');
		this.escalera = p.feature(0, 0, 'downstairs');
		[[-3, 3], [3, -3], [3, 3]].forEach(([dx, dy]) => {
			if (!p.tile(dx, dy).feature) p.feature(dx, dy, 'loose_stones');
		});
	}

	private excavarGaleria(): void {
		const largo = 10 + (2 * this.nivel);
		this.subida = this.excavar(0, 0);
		this.subida.feature = EntidadFactory.obtenerDefinicion('upstairs');
		for (let dx = 1; dx <= largo; dx++) {
			this.excavar(dx, 0);
			this.excavar(-dx, 0);
		}
		// Los ramales, de adentro hacia afuera, alternando los lados de la galería: el último es el más alejado.
		const ramales: { dx: number, sentido: number, largo: number }[] = [];
		for (let distancia = SEPARACION_DE_RAMALES; distancia <= largo; distancia += SEPARACION_DE_RAMALES) {
			[distancia, -distancia].forEach((dx) => {
				ramales.push({ dx, sentido: RNG.getRandom() < 0.5 ? -1 : 1, largo: RNG.getRandomEntre(LARGO_DE_RAMAL.min, LARGO_DE_RAMAL.max) });
			});
		}
		ramales.forEach(({ dx, sentido, largo: largoDelRamal }, i) => {
			for (let paso = 1; paso <= largoDelRamal; paso++) this.excavar(dx, sentido * paso);
			const centro = sentido * (largoDelRamal + 2);
			for (let x = dx - 1; x <= dx + 1; x++) {
				for (let y = centro - 1; y <= centro + 1; y++) this.excavar(x, y);
			}
			if (i === ramales.length - 1) {
				this.derrumbe = this.plano.terreno(dx, sentido, 'rubble', 1);
				this.botin = this.plano.items(dx, centro, DETRAS_DEL_DERRUMBE, 1);
			}
		});
		const galeria = [...this.pisos].filter((tile) => tile !== this.subida && tile.items.length === 0 && this.plano.relativa(tile).dy === 0);
		if (galeria.length) RNG.getElementoRandom(galeria).agregarItem(EntidadFactory.crearItem('pickaxe'));
	}

	/** Lo intransitable de ese tile del subsuelo pasa a su piso (o a piso de tierra); lo transitable (otra estructura) no cambia. */
	private excavar(dx: number, dy: number): Tile {
		const tile = this.plano.tile(dx, dy, 1);
		if (tile.terreno.flags.has('INTRANSITABLE')) {
			// La referencia de pisoEquivalente ya se validó al cargar los datos.
			this.plano.terreno(dx, dy, (tile.terreno.pisoEquivalente ?? 'dirt_floor') as IdEntidad, 1);
		}
		this.pisos.add(tile);
		return tile;
	}

	/** Algunas de las paredes de tierra o de piedra que tocan la mina pasan a ser vetas. */
	private ponerVetas(): void {
		const paredes = new Set<Tile>();
		this.pisos.forEach((piso) => Mapa.obtenerTilesAdyacentesOrtogonales(piso.posicion).forEach((vecino) => {
			if (vecino.terreno.id === 'dirt_wall' || vecino.terreno.id === 'stone_wall') paredes.add(vecino);
		}));
		paredes.forEach((pared) => {
			if (RNG.getRandom() >= CHANCE_DE_VETA) return;
			pared.terreno = EntidadFactory.obtenerDefinicion(this.metalDeLaVeta(pared));
			this.vetas.push(pared);
		});
	}

	/** La veta que le toca a esa pared, según el nivel de la mina. */
	private metalDeLaVeta(pared: Tile): IdEntidad {
		const metales = METALES_DE_LAS_VETAS.filter(({ desde = 1 }) => this.nivel >= desde);
		const { x, y, z } = obtenerGlobal(pared.posicion);
		let resto = RNG.getAleatorioDePosicion(x, y, z, CANAL_DE_VETAS) * metales.reduce((total, { peso }) => total + peso, 0);
		return (metales.find(({ peso }) => (resto -= peso) < 0) ?? metales[0]).id;
	}

	/** Los mineros muertos, en pisos libres lejos de la escalera (sin contar los de detrás del derrumbe). */
	private ponerEnemigos(): void {
		const lejos = (tile: Tile): boolean => {
			const { dx, dy } = this.plano.relativa(tile);
			return Math.max(Math.abs(dx), Math.abs(dy)) >= DISTANCIA_DE_LOS_ENEMIGOS;
		};
		const detras = this.detrasDelDerrumbe();
		const libres = [...this.pisos].filter((tile) => tile.estaLibre() && lejos(tile) && !detras.has(tile));
		for (let i = 0; i < this.grupos && libres.length; i++) {
			this.enemigos.push(...ponerGrupo(encuentro(this.faccion, this.nivel, undefined, 'errantes'), libres, this.nivel));
		}
	}

	/** Los pisos de la mina a los que no se llega desde la escalera sin pasar por el derrumbe. */
	private detrasDelDerrumbe(): Set<Tile> {
		const alcanzados = new Set<Tile>([this.subida]);
		const pendientes = [this.subida];
		while (pendientes.length) {
			Mapa.obtenerTilesAdyacentes(pendientes.pop().posicion).forEach((vecino) => {
				if (!this.pisos.has(vecino) || alcanzados.has(vecino) || vecino.terreno.flags.has('INTRANSITABLE')) return;
				alcanzados.add(vecino);
				pendientes.push(vecino);
			});
		}
		return new Set([...this.pisos].filter((tile) => !alcanzados.has(tile)));
	}

}
