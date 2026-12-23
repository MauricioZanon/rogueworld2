import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { RolDeGrupo } from '../../datos/esquemas/encuentros';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { conFactor } from '../locaciones/contexto';
import { encuentro } from '../locaciones/encuentros';
import { armarEstructura, Estructura } from '../locaciones/estructura';
import { ponerGrupo } from '../locaciones/habitantes';
import Mapa from '../Mapa';
import { PosicionGlobal, PosicionLocal, obtenerGlobal, obtenerLocal } from '../Posicion';
import Tile from '../Tile';

/**
 * La cerca del cementerio, relativa a la escalera de bajada (que está en el centro del mausoleo). Los bordes son
 * la reja; el portón es el hueco de la reja sur, en la columna de la escalera.
 */
const CERCA = { x0: -10, x1: 10, y0: -6, y1: 9 };
/** Alrededor de la cerca, las rocas se convierten en pasto: así siempre se puede rodear y llegar al portón. */
const MARGEN_DESPEJADO = 2;
/**
 * El mausoleo es un cuadrado de piedra de 5 × 5 con la escalera en el centro y una puerta cerrada con llave al sur (spec
 * `specs/archivo/20-cerraduras-y-barreras.md`, BARI-5): la llave está sobre una tumba.
 */
const RADIO_MAUSOLEO = 2;
/** Las tumbas van en filas, a los costados del mausoleo y del sendero. */
const COLUMNAS_TUMBAS = [-8, -6, -4, 4, 6, 8];
const FILAS_TUMBAS = [-4, -2, 0, 2, 4, 6];
const CHANCE_TUMBA = 0.75;

/**
 * Las catacumbas son una grilla de celdas de LADO_GRILLA × LADO_GRILLA, con la escalera de subida en la del centro.
 * Los centros de dos celdas vecinas están a SEPARACION_CELDAS tiles: entre ellos queda un pasillo de 3 tiles, y
 * entre dos pasillos paralelos, una pared de 3 tiles en la que caben los nichos.
 */
const LADO_GRILLA = 7;
const SEPARACION_CELDAS = 4;
const CELDA_CENTRAL = Math.floor(LADO_GRILLA / 2);
/** Cuánto se aleja la cripta de la escalera, como máximo: hasta el borde de las salas de las celdas del borde. */
const RADIO_SALA = 2;
const RADIO_CRIPTA = (CELDA_CENTRAL * SEPARACION_CELDAS) + RADIO_SALA + 1;
/** Chance de unir dos celdas vecinas que el árbol dejó sin conectar: las catacumbas tienen algunos circuitos. */
const CHANCE_CONEXION_EXTRA = 0.12;
/** La sala del fondo (el osario) tiene que estar al menos a estas celdas de la entrada, por el camino. */
const DISTANCIA_MINIMA_OSARIO = 2;
/** Los grupos de guardianes del osario. */
const GRUPOS_EN_EL_OSARIO = 3;
/** El rastrillo de cada pasillo que llega al osario, a esta distancia de su centro: el primer tile fuera de la sala. */
const DISTANCIA_DEL_RASTRILLO = RADIO_SALA + 1;
const CANTIDAD_HUESOS = 10;
/** Lo que guardan los sarcófagos que guardan algo (CTX-6 de `specs/archivo/24-contenedores.md`), por su orden: se alternan. */
const CONTENIDO_DE_LOS_SARCOFAGOS: { id: IdEntidad; cantidad: number }[] = [
	{ id: 'coin', cantidad: 5 },
	{ id: 'bone', cantidad: 1 },
];

type Celda = { i: number, j: number };

/**
 * Un cementerio cercado en la superficie, con tumbas y un mausoleo, y bajo el mausoleo una cripta: catacumbas de
 * piedra con nichos (algunos con un esqueleto que espera), zombis que deambulan y, en la sala más alejada de la
 * entrada, un osario con un altar y una espada corta sobre él. La puerta del mausoleo se abre con una llave que está
 * sobre una tumba, y los pasillos que llegan al osario tienen un rastrillo que levanta una palanca, en la celda sin salida
 * más alejada de la entrada (spec `specs/archivo/20-cerraduras-y-barreras.md`, BARI-5).
 *
 * Pisa el terreno de la superficie, pero no el de abajo: en la cripta solo cambia paredes, así que si otra
 * estructura llegó hasta ahí, sus pisos y sus actores siguen en su lugar (y quedan comunicadas).
 */
export default class CementerioFactory {
	/** Los tiles de la superficie con una tumba. */
	public readonly tumbas: Tile[] = [];
	/** Los pisos de la cripta, en el orden en que se excavaron. */
	public readonly pisosCripta = new Set<Tile>();
	/** Los nichos de las paredes de los pasillos, cada uno con un sarcófago. */
	public readonly nichos: Tile[] = [];
	/** Los no muertos de la cripta. */
	public readonly actores: Entidad[] = [];
	/** El centro del osario, o `null` si la cripta quedó demasiado chica para tenerlo. */
	public osario: Tile | null = null;
	/** Donde está la llave del mausoleo: una tumba o, si no hay ninguna, el portón. */
	public llave: Tile | null = null;
	/** Los rastrillos de los pasillos que llegan al osario (ninguno si no hay osario). */
	public readonly rastrillos: Tile[] = [];
	/** La palanca que los levanta, o `null` si no hay osario. */
	public palanca: Tile | null = null;

	private readonly entrada: PosicionGlobal;
	private readonly zCripta: number;

	public constructor(private readonly preferencias: PreferenciasCementerio) {
		this.entrada = obtenerGlobal(preferencias.posicionEntrada);
		this.zCripta = this.entrada.z + 1;
	}

	public crearCementerio(): void {
		this.crearSuperficie();
		this.crearCripta();
	}

	/** La cripta, para los cambios de su variante (VARE-1 de `specs/archivo/47-variantes-de-locaciones.md`). Su fondo es el osario, si tiene. */
	public estructura(): Estructura {
		return armarEstructura({ subida: this.cripta(0, 0), pisos: this.pisosCripta, fondo: this.osario });
	}

	// --- Superficie ---

	private crearSuperficie(): void {
		const { x0, x1, y0, y1 } = CERCA;
		const m = MARGEN_DESPEJADO;
		for (let dx = x0 - m; dx <= x1 + m; dx++) {
			for (let dy = y0 - m; dy <= y1 + m; dy++) {
				const tile = this.superficie(dx, dy);
				// La vegetación, las piedras y las ramas que generó el bioma no quedan sobre la reja ni entre las tumbas.
				tile.feature = null;
				tile.quitarItemsNaturales();
				const enLaCerca = dx === x0 || dx === x1 || dy === y0 || dy === y1;
				const adentro = dx > x0 && dx < x1 && dy > y0 && dy < y1;
				if (enLaCerca) {
					tile.terreno = this.definicion(dx === 0 && dy === y1 ? 'dirt_floor' : 'iron_fence');
				} else if (adentro) {
					tile.terreno = this.definicion('grass_floor');
				} else if (tile.terreno.flags.has('INTRANSITABLE')) {
					tile.terreno = this.definicion('grass_floor');
				}
			}
		}
		// El sendero de tierra, del portón a la puerta del mausoleo.
		for (let dy = RADIO_MAUSOLEO + 1; dy < y1; dy++) {
			this.superficie(0, dy).terreno = this.definicion('dirt_floor');
		}
		this.crearMausoleo();
		this.crearTumbas();
		this.ponerLlave();
	}

	private crearMausoleo(): void {
		const r = RADIO_MAUSOLEO;
		for (let dx = -r; dx <= r; dx++) {
			for (let dy = -r; dy <= r; dy++) {
				const esPared = Math.abs(dx) === r || Math.abs(dy) === r;
				const esPuerta = dx === 0 && dy === r;
				let terreno: IdEntidad = esPared ? 'stone_wall' : 'stone_floor';
				if (esPuerta) terreno = 'locked_mausoleum_door';
				this.superficie(dx, dy).terreno = this.definicion(terreno);
			}
		}
		this.superficie(0, 0).feature = this.definicion('downstairs');
	}

	private crearTumbas(): void {
		COLUMNAS_TUMBAS.forEach((dx) => {
			FILAS_TUMBAS.forEach((dy) => {
				if (RNG.getRandom() < CHANCE_TUMBA) {
					const tile = this.superficie(dx, dy);
					tile.feature = this.definicion('grave');
					this.tumbas.push(tile);
				}
			});
		});
	}

	/** La llave del mausoleo, sobre la tumba del medio de la lista (sin azar) o, si no hay tumbas, en el portón. */
	private ponerLlave(): void {
		this.llave = this.tumbas[Math.floor(this.tumbas.length / 2)] ?? this.superficie(0, CERCA.y1);
		this.llave.agregarItem(EntidadFactory.crearItem('mausoleum_key'));
	}

	// --- Cripta ---

	private crearCripta(): void {
		this.revestirDePiedra();

		const { celdas, conexiones } = this.generarGrilla();
		const inicio = celdas[0];
		celdas.forEach((celda) => this.excavar(this.centro(celda)));
		conexiones.forEach(([a, b]) => this.excavarPasillo(a, b));
		this.excavarSala(this.centro(inicio));
		this.cripta(0, 0).feature = this.definicion('upstairs');

		const fondo = this.buscarCeldaMasLejana(inicio, celdas, conexiones);
		if (fondo) {
			this.osario = this.cripta(this.centro(fondo).dx, this.centro(fondo).dy);
			this.excavarSala(this.centro(fondo));
		}
		// Los nichos van después de las salas: así no se abren dentro de una.
		conexiones.forEach(([a, b]) => this.excavarNichos(a, b));
		if (fondo) {
			this.cerrarOsario(fondo, conexiones);
			this.ponerPalanca(inicio, fondo, celdas, conexiones);
		}

		this.decorarConHuesos();
		this.poblarOsario();
		this.poblarNichos();
		this.poblarPasillos();
	}

	/** Las paredes del área de la cripta pasan a ser de piedra. Los pisos (de otra estructura) no se tocan. */
	private revestirDePiedra(): void {
		const r = RADIO_CRIPTA;
		for (let dx = -r; dx <= r; dx++) {
			for (let dy = -r; dy <= r; dy++) {
				const tile = this.cripta(dx, dy);
				if (tile.terreno.flags.has('INTRANSITABLE')) {
					tile.terreno = this.definicion('stone_wall');
				}
			}
		}
	}

	/**
	 * Un árbol de celdas que crece desde la central hasta tener entre `minimo` y `maximo` celdas (o hasta que no
	 * haya lugar), más algunas conexiones extra entre celdas vecinas. La primera celda es la central.
	 */
	private generarGrilla(): { celdas: Celda[], conexiones: [Celda, Celda][] } {
		const { minimo, maximo } = this.preferencias.celdasCripta;
		const objetivo = RNG.getRandomEntre(minimo, maximo);
		const inicio: Celda = { i: CELDA_CENTRAL, j: CELDA_CENTRAL };
		const incluidas = new Map<string, Celda>([[clave(inicio), inicio]]);
		const conexiones: [Celda, Celda][] = [];
		const conectadas = new Set<string>();
		const conectar = (a: Celda, b: Celda): void => {
			conexiones.push([a, b]);
			conectadas.add(claveConexion(a, b));
		};

		// Árbol creciente: a veces sigue desde la última celda (pasillos largos), a veces desde cualquiera (ramas).
		const activas: Celda[] = [inicio];
		while (activas.length && incluidas.size < objetivo) {
			const indice = RNG.getRandom() < 0.5 ? activas.length - 1 : RNG.getRandomHasta(activas.length);
			const actual = activas[indice];
			const libres = vecinas(actual).filter((celda) => !incluidas.has(clave(celda)));
			if (!libres.length) {
				activas.splice(indice, 1);
				continue;
			}
			const nueva = RNG.getElementoRandom(libres);
			incluidas.set(clave(nueva), nueva);
			conectar(actual, nueva);
			activas.push(nueva);
		}

		const celdas = Array.from(incluidas.values());
		celdas.forEach((celda) => {
			// Solo hacia el este y el sur: cada par de vecinas se considera una vez.
			[{ i: celda.i + 1, j: celda.j }, { i: celda.i, j: celda.j + 1 }].forEach((vecina) => {
				const incluida = incluidas.get(clave(vecina));
				if (incluida && !conectadas.has(claveConexion(celda, incluida)) && RNG.getRandom() < CHANCE_CONEXION_EXTRA) {
					conectar(celda, incluida);
				}
			});
		});
		return { celdas, conexiones };
	}

	/**
	 * La celda más alejada del inicio por los pasillos, si está a `DISTANCIA_MINIMA_OSARIO` o más; si no, `null`. No una
	 * vecina del inicio en diagonal: sus salas se tocarían por la esquina, y se llegaría al osario sin pasar por un rastrillo.
	 */
	private buscarCeldaMasLejana(inicio: Celda, celdas: Celda[], conexiones: [Celda, Celda][]): Celda | null {
		const distancias = distanciasDesde(inicio, conexiones);
		let masLejana: Celda | null = null;
		let maxima = DISTANCIA_MINIMA_OSARIO - 1;
		celdas.forEach((celda) => {
			if (Math.max(Math.abs(celda.i - inicio.i), Math.abs(celda.j - inicio.j)) <= 1) return;
			const distancia = distancias.get(clave(celda)) ?? 0;
			if (distancia > maxima) {
				maxima = distancia;
				masLejana = celda;
			}
		});
		return masLejana;
	}

	/** Un rastrillo cerrado en cada pasillo que llega al osario, en el primer tile fuera de la sala. */
	private cerrarOsario(fondo: Celda, conexiones: [Celda, Celda][]): void {
		const centro = this.centro(fondo);
		conexiones.forEach((conexion) => {
			const otra = otraPunta(conexion, fondo);
			if (!otra) return;
			const hacia = this.centro(otra);
			const dx = centro.dx + (DISTANCIA_DEL_RASTRILLO * Math.sign(hacia.dx - centro.dx));
			const dy = centro.dy + (DISTANCIA_DEL_RASTRILLO * Math.sign(hacia.dy - centro.dy));
			const tile = this.cripta(dx, dy);
			tile.terreno = this.definicion('portcullis');
			this.rastrillos.push(tile);
		});
	}

	/**
	 * La palanca que levanta los rastrillos, en el centro de la celda sin salida (con un solo pasillo) más alejada de la
	 * entrada a la que se llega sin pasar por el osario (y por lo tanto por un rastrillo). Si no hay ninguna, en la sala
	 * de la escalera, al lado de esta. Sin azar.
	 */
	private ponerPalanca(inicio: Celda, fondo: Celda, celdas: Celda[], conexiones: [Celda, Celda][]): void {
		const distancias = distanciasDesde(inicio, conexiones, fondo);
		const pasillos = (celda: Celda): number => conexiones.filter((conexion) => otraPunta(conexion, celda)).length;
		let elegida: Celda | null = null;
		celdas.forEach((celda) => {
			if (clave(celda) === clave(inicio) || !distancias.has(clave(celda)) || pasillos(celda) !== 1) return;
			if (!elegida || distancias.get(clave(celda)) > distancias.get(clave(elegida))) elegida = celda;
		});
		const { dx, dy } = elegida ? this.centro(elegida) : { dx: this.centro(inicio).dx + 1, dy: this.centro(inicio).dy };
		this.palanca = this.cripta(dx, dy);
		this.palanca.feature = this.definicion('lever_up');
	}

	private excavarPasillo(a: Celda, b: Celda): void {
		const desde = this.centro(a);
		const hasta = this.centro(b);
		const pasoX = Math.sign(hasta.dx - desde.dx);
		const pasoY = Math.sign(hasta.dy - desde.dy);
		for (let k = 1; k < SEPARACION_CELDAS; k++) {
			this.excavar({ dx: desde.dx + (k * pasoX), dy: desde.dy + (k * pasoY) });
		}
	}

	private excavarSala({ dx, dy }: Relativa): void {
		for (let x = dx - RADIO_SALA; x <= dx + RADIO_SALA; x++) {
			for (let y = dy - RADIO_SALA; y <= dy + RADIO_SALA; y++) {
				this.excavar({ dx: x, dy: y });
			}
		}
	}

	/**
	 * Un nicho a cada lado del tile del medio del pasillo, si cabe: tiene que ser pared y no tocar otro piso que el
	 * del pasillo, para no comunicar dos pasillos.
	 */
	private excavarNichos(a: Celda, b: Celda): void {
		const desde = this.centro(a);
		const hasta = this.centro(b);
		const pasoX = Math.sign(hasta.dx - desde.dx);
		const pasoY = Math.sign(hasta.dy - desde.dy);
		const medio = SEPARACION_CELDAS / 2;
		const pasillo = { dx: desde.dx + (medio * pasoX), dy: desde.dy + (medio * pasoY) };
		// Los costados del pasillo: perpendiculares a su dirección.
		[1, -1].forEach((lado) => {
			const nicho = { dx: pasillo.dx + (lado * pasoY), dy: pasillo.dy + (lado * pasoX) };
			if (this.cabeNicho(nicho, pasillo)) {
				const tile = this.excavar(nicho);
				tile.feature = this.definicion('sarcophagus');
				this.nichos.push(tile);
			}
		});
	}

	private cabeNicho(nicho: Relativa, pasillo: Relativa): boolean {
		if (!this.cripta(nicho.dx, nicho.dy).terreno.flags.has('INTRANSITABLE')) return false;
		return [[1, 0], [-1, 0], [0, 1], [0, -1]]
			.map(([x, y]) => ({ dx: nicho.dx + x, dy: nicho.dy + y }))
			.filter((vecino) => vecino.dx !== pasillo.dx || vecino.dy !== pasillo.dy)
			.every((vecino) => !this.cripta(vecino.dx, vecino.dy).terreno.flags.has('PISO'));
	}

	private decorarConHuesos(): void {
		// No en un rastrillo: un hueso en un tile por el que no se pasa no se podría recoger.
		const candidatos = Array.from(this.pisosCripta).filter((tile) => !tile.feature && !tile.terreno.flags.has('INTRANSITABLE'));
		for (let i = 0; i < CANTIDAD_HUESOS && candidatos.length; i++) {
			const [tile] = candidatos.splice(RNG.getRandomHasta(candidatos.length), 1);
			tile.feature = this.definicion('pile_of_bones');
		}
	}

	/** El altar en el centro del osario, con una espada corta y el herbario encima, y esqueletos que lo custodian. */
	private poblarOsario(): void {
		if (!this.osario) return;
		this.osario.feature = this.definicion('altar');
		this.osario.agregarItem(EntidadFactory.crearItem('short_sword'));
		// Y el herbario, que enseña la cataplasma de milenrama (APC-4 de `specs/archivo/22-aprender-recetas.md`).
		this.osario.agregarItem(EntidadFactory.crearItem('herbal'));
		const { x, y } = obtenerGlobal(this.osario.posicion);
		const alrededor = Array.from(this.pisosCripta).filter((tile) => {
			const otro = obtenerGlobal(tile.posicion);
			return tile !== this.osario && Math.max(Math.abs(otro.x - x), Math.abs(otro.y - y)) <= RADIO_SALA;
		});
		this.colocarGrupos('guardianes', alrededor, conFactor(GRUPOS_EN_EL_OSARIO, this.preferencias));
	}

	private poblarNichos(): void {
		this.nichos.forEach((nicho, i) => {
			if (RNG.getRandom() < this.preferencias.chanceDeGuardianEnNicho) {
				this.colocarGrupos('guardianes', [nicho], 1);
			}
			// Uno de cada tres sarcófagos guarda algo (CTX-6 de `specs/archivo/24-contenedores.md`): por su orden, sin azar.
			if (i % 3 === 0) {
				const { id, cantidad } = CONTENIDO_DE_LOS_SARCOFAGOS[(i / 3) % CONTENIDO_DE_LOS_SARCOFAGOS.length];
				nicho.agregarItem(EntidadFactory.crearItem(id, cantidad));
			}
		});
	}

	/** Los errantes (zombis) deambulan por la cripta, pero no empiezan en la sala de la escalera. */
	private poblarPasillos(): void {
		const lejosDeLaEntrada = Array.from(this.pisosCripta).filter((tile) => {
			const { x, y } = obtenerGlobal(tile.posicion);
			return Math.max(Math.abs(x - this.entrada.x), Math.abs(y - this.entrada.y)) > RADIO_SALA;
		});
		this.colocarGrupos('errantes', lejosDeLaEntrada, this.preferencias.gruposErrantes);
	}

	/**
	 * Pone hasta `cantidad` grupos de la facción, con ese rol, en tiles libres distintos de `tiles`. Cada actor se crea recién cuando
	 * ya tiene tile (`ponerGrupo`): `crearEntidad` lo agrega a la cola de turnos, y uno que no quedara en el mapa actuaría como "fantasma".
	 */
	private colocarGrupos(rol: RolDeGrupo, tiles: Tile[], cantidad: number): void {
		const { nivel = 1, faccion = 'undead' } = this.preferencias;
		const libres = tiles.filter((tile) => tile.estaLibre());
		for (let i = 0; i < cantidad && libres.length; i++) {
			this.actores.push(...ponerGrupo(encuentro(faccion, nivel, undefined, rol), libres, nivel));
		}
	}

	// --- Utilidades ---

	/** El centro de una celda, relativo a la escalera. */
	private centro({ i, j }: Celda): Relativa {
		return { dx: (i - CELDA_CENTRAL) * SEPARACION_CELDAS, dy: (j - CELDA_CENTRAL) * SEPARACION_CELDAS };
	}

	private excavar({ dx, dy }: Relativa): Tile {
		const tile = this.cripta(dx, dy);
		if (!tile.terreno.flags.has('PISO')) {
			tile.terreno = this.definicion('stone_floor');
		}
		this.pisosCripta.add(tile);
		return tile;
	}

	private superficie(dx: number, dy: number): Tile {
		return this.tile(dx, dy, this.entrada.z);
	}

	private cripta(dx: number, dy: number): Tile {
		return this.tile(dx, dy, this.zCripta);
	}

	private tile(dx: number, dy: number, z: number): Tile {
		return Mapa.obtenerTile(obtenerLocal({ x: this.entrada.x + dx, y: this.entrada.y + dy, z }));
	}

	private definicion(id: IdEntidad): Entidad {
		return EntidadFactory.obtenerDefinicion(id);
	}
}

/** Un desplazamiento desde la escalera. */
type Relativa = { dx: number, dy: number };

function clave({ i, j }: Celda): string {
	return `${ i },${ j }`;
}

/** La otra punta del pasillo si una es `celda`; si no, `null`. */
function otraPunta([a, b]: [Celda, Celda], celda: Celda): Celda | null {
	if (clave(a) === clave(celda)) return b;
	if (clave(b) === clave(celda)) return a;
	return null;
}

/**
 * Las distancias, en pasillos, de cada celda al inicio (las que no se alcanzan no están). Con `evitando`, sin pasar por
 * esa celda (que tampoco está).
 */
function distanciasDesde(inicio: Celda, conexiones: [Celda, Celda][], evitando?: Celda): Map<string, number> {
	const distancias = new Map<string, number>([[clave(inicio), 0]]);
	const pendientes = [inicio];
	while (pendientes.length) {
		const actual = pendientes.shift();
		const distancia = distancias.get(clave(actual));
		conexiones.forEach((conexion) => {
			const otra = otraPunta(conexion, actual);
			if (otra && !distancias.has(clave(otra)) && (!evitando || clave(otra) !== clave(evitando))) {
				distancias.set(clave(otra), distancia + 1);
				pendientes.push(otra);
			}
		});
	}
	return distancias;
}

function claveConexion(a: Celda, b: Celda): string {
	return [clave(a), clave(b)].sort().join('|');
}

function vecinas({ i, j }: Celda): Celda[] {
	return [{ i: i + 1, j }, { i: i - 1, j }, { i, j: j + 1 }, { i, j: j - 1 }]
		.filter((celda) => celda.i >= 0 && celda.i < LADO_GRILLA && celda.j >= 0 && celda.j < LADO_GRILLA);
}

export type PreferenciasCementerio = {
	/** Donde va la escalera de bajada, en el centro del mausoleo. La cripta queda justo debajo. */
	posicionEntrada: PosicionLocal,
	/** Cuántas celdas de la grilla ocupan las catacumbas (de 1 a 49). */
	celdasCripta: { minimo: number, maximo: number },
	/** Cuántos grupos deambulan por los pasillos (en `encuentros.json`, un zombi cada uno). */
	gruposErrantes: number,
	/** Probabilidad de que un nicho tenga un grupo de guardianes (un esqueleto). */
	chanceDeGuardianEnNicho: number,
	/** Multiplica los grupos del osario (los demás ya vienen multiplicados): por defecto, 1. */
	factor?: number,
	/** El nivel y la facción de sus enemigos: por defecto, 1 y `undead`. */
	nivel?: number,
	faccion?: string,
};
