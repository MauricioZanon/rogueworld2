import Acciones from '../../src/entidades/acciones/Acciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { contenidoNatural } from '../../src/mapa/builder/ChunkFactory';
import CampamentoFactory from '../../src/mapa/campamento/CampamentoFactory';
import { Direcciones } from '../../src/mapa/Direcciones';
import ErmitaFactory from '../../src/mapa/ermita/ErmitaFactory';
import GranjaFactory from '../../src/mapa/granja/GranjaFactory';
import { ContextoDeFabrica } from '../../src/mapa/locaciones/contexto';
import { crearDungeon, FABRICAS } from '../../src/mapa/locaciones/fabricas';
import { alcanceDe } from '../../src/mapa/locaciones/locaciones';
import { FABRICAS_DE_LOCACIONES, NombreDeFabrica } from '../../src/mapa/locaciones/nombresDeFabricas';
import Mapa from '../../src/mapa/Mapa';
import MinaFactory from '../../src/mapa/mina/MinaFactory';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import RuinasFactory from '../../src/mapa/ruinas/RuinasFactory';
import Tile from '../../src/mapa/Tile';
import TorreFactory from '../../src/mapa/torre/TorreFactory';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';

/** Lo que construye cada fábrica (spec `specs/archivo/30-locaciones-procedurales.md`, puntos 4 y 5). */

/** Lejos del inicio y de las locaciones fijas. */
const CENTRO: PosicionLocal = { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = ['l1', 'l2', 'l3', 'l4', 'l5'];

function mundo(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

function contexto(nivel: number): ContextoDeFabrica {
	return { centro: { ...CENTRO }, nivel };
}

function tileRelativo(dx: number, dy: number, dz = 0): Tile {
	const { x, y, z } = obtenerGlobal(CENTRO);
	return Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z: z + dz }));
}

function relativa(tile: Tile): { dx: number, dy: number, dz: number } {
	const centro = obtenerGlobal(CENTRO);
	const { x, y, z } = obtenerGlobal(tile.posicion);
	return { dx: x - centro.x, dy: y - centro.y, dz: z - centro.z };
}

/** Cuánto se aleja del centro `alcanzables`: lo que construyen las fábricas, con margen. */
const AREA = 25;

/** Los tiles alcanzables desde `desde` en 8 direcciones, en su nivel y a `AREA` tiles o menos del centro, pasando por los que cumplen `pasa`. */
function alcanzables(desde: Tile, pasa: (tile: Tile) => boolean): Set<Tile> {
	const vistos = new Set<Tile>([desde]);
	const pendientes = [desde];
	while (pendientes.length) {
		const { x, y, z } = obtenerGlobal(pendientes.pop().posicion);
		Direcciones.TODAS.forEach((d) => {
			const vecino = Mapa.obtenerTile(obtenerLocal({ x: x + d.x, y: y + d.y, z }));
			const { dx, dy } = relativa(vecino);
			if (Math.max(Math.abs(dx), Math.abs(dy)) > AREA) return;
			if (!vistos.has(vecino) && pasa(vecino)) {
				vistos.add(vecino);
				pendientes.push(vecino);
			}
		});
	}
	return vistos;
}

const transitable = (tile: Tile): boolean => !tile.terreno.flags.has('INTRANSITABLE');
/** Transitable o una puerta que se abre sin más (no las trabadas ni las con llave). */
const conPuertas = (tile: Tile): boolean => transitable(tile) || Boolean(tile.terreno.abrir);

function actores(): Entidad[] {
	return EventManager.obtenerActores();
}

beforeEach(() => {
	Eventos.reiniciar();
});

describe('cada fábrica (LOCG-4, LOCN)', () => {

	const NUEVAS: NombreDeFabrica[] = ['granja', 'ermita', 'campamento', 'mina', 'torre', 'ruinas', 'aldea', 'circulo', 'sumergidas', 'pantano', 'boveda',
		// Las de `specs/archivo/62-locaciones-por-nivel.md`.
		'cabana', 'molino', 'puesto', 'fortin', 'saqueada', 'guarida_del_trol', 'pueblo', 'fortaleza', 'tumulo', 'torre_del_hechicero', 'salon_enano', 'nido', 'ciudadela',
		'pesquera'];
	/** Las que se construyen en el subsuelo profundo (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`): las prueba `tests/subsuelo/habitantes.test.ts`. */
	const DEL_SUBSUELO: NombreDeFabrica[] = ['ruinas_enanas', 'nido_de_aranas'];

	test('están todas las de FABRICAS_DE_LOCACIONES', () => {
		expect([...FABRICAS_DE_LOCACIONES].sort()).toEqual(['cementerio', 'cueva', 'dungeon', ...NUEVAS, ...DEL_SUBSUELO].sort());
	});

	test.each(NUEVAS.flatMap((fabrica) => SEMILLAS.map((semilla) => [fabrica, semilla])))('%s, semilla %s | lo que cambia en la superficie está dentro de su alcance', (fabrica, semilla) => {
		mundo(semilla);
		FABRICAS[fabrica as NombreDeFabrica](contexto(3));

		const alcance = alcanceDe(fabrica);
		const margen = alcance + 8;
		const cambiados: string[] = [];
		for (let dx = -margen; dx <= margen; dx++) {
			for (let dy = -margen; dy <= margen; dy++) {
				if (Math.max(Math.abs(dx), Math.abs(dy)) <= alcance) continue;
				const tile = tileRelativo(dx, dy);
				const natural = contenidoNatural(tile.posicion);
				// Comparar sin `expect` en cada tile: son miles.
				const hay = [tile.terreno.id, tile.feature?.id ?? null, tile.items.length].join('|');
				const habia = [natural.terreno.id, natural.feature?.id ?? null, natural.item ? 1 : 0].join('|');
				if (hay !== habia) cambiados.push(`${ dx },${ dy }: ${ hay } en lugar de ${ habia }`);
			}
		}

		expect(cambiados).toEqual([]);
	});

	test.each(NUEVAS.flatMap((fabrica) => SEMILLAS.map((semilla) => [fabrica, semilla])))('%s, semilla %s | cada actor está en su tile, transitable; las escaleras bajan a una subida', (fabrica, semilla) => {
		mundo(semilla);
		FABRICAS[fabrica as NombreDeFabrica](contexto(3));

		actores().forEach((actor) => {
			const tile = Mapa.obtenerTile(actor.posicion);
			expect(tile.actor).toBe(actor);
			expect(transitable(tile)).toBe(true);
		});
		const margen = alcanceDe(fabrica);
		for (let dx = -margen; dx <= margen; dx++) {
			for (let dy = -margen; dy <= margen; dy++) {
				if (tileRelativo(dx, dy).feature?.flags.has('BAJADA')) {
					expect(tileRelativo(dx, dy, 1).feature?.flags.has('SUBIDA')).toBe(true);
				}
			}
		}
	});

	test.each([
		// Las gallinas que quedaron (DOM-1 de `specs/archivo/68-domar-y-criar.md`).
		['granja', 'tres gallinas', ['hen', 'hen', 'hen']], ['circulo', 'ningún actor', []], ['pesquera', 'ningún actor', []],
	] as const)('%s | %s', (fabrica, _quienes, ids) => {
		SEMILLAS.forEach((semilla) => {
			mundo(semilla);
			FABRICAS[fabrica](contexto(5));

			expect(actores().map(({ id }) => id)).toEqual(ids);
		});
	});

	test('ermita | solo el ermitaño, que no es hostil (CNH-5 de specs/archivo/35-aprender-hechizos.md)', () => {
		SEMILLAS.forEach((semilla) => {
			mundo(semilla);
			FABRICAS.ermita(contexto(5));

			expect(actores().map((actor) => actor.id)).toEqual(['hermit']);
		});
	});

});

describe('la cueva, el dungeon y el cementerio con el nivel (LOCF-1)', () => {

	// Los de la cueva salen de los datos (VARD-0 de `specs/archivo/47-variantes-de-locaciones.md`): ver `cambiosDeVariantes.test.ts`.
	test('una cueva | la fábrica no pone a nadie, con ningún nivel', () => {
		[1, 3].forEach((nivel) => {
			mundo('cueva');
			FABRICAS.cueva(contexto(nivel));

			expect(actores()).toHaveLength(0);
		});
	});

	test('un dungeon de nivel 1 | sin esqueletos; de nivel 2, 2 en habitaciones que no son la de entrada', () => {
		mundo('dungeon');
		FABRICAS.dungeon(contexto(1));
		expect(actores()).toHaveLength(0);

		mundo('dungeon');
		const dungeon = crearDungeon({ ...CENTRO }, 2);

		expect(dungeon.guardianes).toHaveLength(2);
		expect(actores().filter((actor) => actor.id === 'skeleton')).toHaveLength(2);
		dungeon.guardianes.forEach((esqueleto) => {
			const tile = Mapa.obtenerTile(esqueleto.posicion);
			expect(dungeon.habitaciones[0].pisos.has(tile)).toBe(false);
			expect(dungeon.habitaciones.some((habitacion) => habitacion.pisos.has(tile))).toBe(true);
		});
	});

	test('un cementerio de nivel 2 | 5 zombis', () => {
		mundo('cementerio');
		FABRICAS.cementerio(contexto(2));

		expect(actores().filter((actor) => actor.id === 'zombie')).toHaveLength(5);
	});

});

describe('la granja (LOCN-3)', () => {

	test.each(SEMILLAS)('semilla %s | casa con puerta, cama, barril con pan y cofre con una herramienta; pozo; huerto con arbustos', (semilla) => {
		mundo(semilla);
		const granja = new GranjaFactory(contexto(1));
		granja.construir();

		expect(granja.puerta.terreno.id).toBe('closed_door');
		expect(granja.cama.feature.id).toBe('straw_bed');
		expect(granja.barril.items.map(({ id }) => id)).toContain('bread');
		expect(granja.cofre.items.some((item) => item.cualidades && Object.keys(item.cualidades).length > 0 || item.armaComp)).toBe(true);
		expect(granja.pozo.feature?.flags.has('AGUA')).toBe(true);
		expect(granja.arbustos.length).toBeGreaterThan(0);
		// Desde afuera se llega al cofre (abriendo la puerta) y al huerto (por el portón).
		const desdeAfuera = alcanzables(tileRelativo(0, 8), conPuertas);
		expect(desdeAfuera.has(granja.cofre)).toBe(true);
		granja.arbustos.forEach((arbusto) => expect(desdeAfuera.has(arbusto)).toBe(true));
	});

});

describe('la ermita (LOCN-4)', () => {

	test.each(SEMILLAS)('semilla %s | choza con cama, brasero, altar con una poción y cofre con vendas; se llega desde afuera', (semilla) => {
		mundo(semilla);
		const ermita = new ErmitaFactory(contexto(1));
		ermita.construir();

		expect(ermita.cama.feature.id).toBe('straw_bed');
		expect(ermita.brasero.feature.id).toBe('brazier');
		expect(ermita.altar.items.map(({ id }) => id)).toContain('healing_potion');
		expect(ermita.cofre.items.map(({ id }) => id)).toContain('bandage');
		expect(alcanzables(tileRelativo(0, 6), conPuertas).has(ermita.cofre)).toBe(true);
	});

});

describe('el campamento de bandidos (LOCN-5)', () => {

	test.each(SEMILLAS)('semilla %s | los de su nivel adentro, con el capitán; el primero lleva la llave del cofre, que está cerrado', (semilla) => {
		mundo(semilla);
		const campamento = new CampamentoFactory(contexto(4));
		campamento.construir();

		expect(campamento.enemigos.map(({ id }) => id)).toEqual(['bandit_captain', 'bandit_veteran', 'bandit_veteran', 'bandit_archer', 'bandit_archer']);
		campamento.enemigos.forEach((bandido) => {
			const { dx, dy } = relativa(Mapa.obtenerTile(bandido.posicion));
			expect(Math.max(Math.abs(dx), Math.abs(dy))).toBeLessThan(7);
		});
		const { cofre } = campamento;
		expect(cofre.feature.id).toBe('iron_bound_chest');
		expect(cofre.feature.cerradura.llave).toBe('iron_key');
		expect(cofre.items.length).toBeGreaterThan(1);
		expect(campamento.enemigos[0].inventarioComp.items.map(({ id }) => id)).toContain('iron_key');
		expect(campamento.fogata.feature.id).toBe('campfire');
		// Por el portón se llega al cofre.
		expect(alcanzables(tileRelativo(0, 9), transitable).has(cofre)).toBe(true);
	});

	test('con más nivel | más bandidos', () => {
		mundo('nivel');
		const uno = new CampamentoFactory(contexto(1));
		uno.construir();
		mundo('nivel');
		const cinco = new CampamentoFactory(contexto(5));
		cinco.construir();

		expect(uno.enemigos).toHaveLength(3);
		expect(cinco.enemigos).toHaveLength(6);
	});

});

describe('la mina abandonada (LOCN-6)', () => {

	test.each(SEMILLAS)('semilla %s | galería con vetas, zombis lejos de la escalera, un pico, y el farol detrás del derrumbe', (semilla) => {
		mundo(semilla);
		const mina = new MinaFactory(contexto(2));
		mina.construir();

		expect(mina.escalera.feature.id).toBe('downstairs');
		expect(mina.subida.feature.id).toBe('upstairs');
		expect(transitable(tileRelativo(14, 0, 1))).toBe(true);
		expect(transitable(tileRelativo(-14, 0, 1))).toBe(true);
		expect(mina.vetas.length).toBeGreaterThan(0);
		mina.vetas.forEach((veta) => expect(['iron_vein', 'copper_vein', 'tin_vein']).toContain(veta.terreno.id));
		expect(mina.enemigos).toHaveLength(3);
		mina.enemigos.forEach((zombi) => {
			const { dx, dy } = relativa(Mapa.obtenerTile(zombi.posicion));
			expect(Math.max(Math.abs(dx), Math.abs(dy))).toBeGreaterThanOrEqual(6);
		});
		expect([...mina.pisos].some((tile) => tile.items.some(({ id }) => id === 'pickaxe'))).toBe(true);
		expect(mina.derrumbe.terreno.id).toBe('rubble');
		expect(mina.botin.items.map(({ id }) => id)).toEqual(expect.arrayContaining(['lantern', 'flask_of_lamp_oil', 'chunk_of_iron_ore']));
		expect(alcanzables(mina.subida, transitable).has(mina.botin)).toBe(false);
		expect(alcanzables(mina.subida, (tile) => transitable(tile) || tile === mina.derrumbe).has(mina.botin)).toBe(true);
	});

	test('con más nivel | más zombis y una galería más larga', () => {
		mundo('nivel');
		const uno = new MinaFactory(contexto(1));
		uno.construir();
		mundo('nivel');
		const cinco = new MinaFactory(contexto(5));
		cinco.construir();

		expect(uno.enemigos).toHaveLength(2);
		expect(cinco.enemigos).toHaveLength(6);
		expect(cinco.pisos.size).toBeGreaterThan(uno.pisos.size);
	});

});

describe('la torre en ruinas (LOCN-7)', () => {

	test.each(SEMILLAS)('semilla %s | la cámara está cerrada por una puerta trabada desde adentro y se llega por el túnel del derrumbe', (semilla) => {
		mundo(semilla);
		const torre = new TorreFactory(contexto(3));
		torre.construir();

		expect(torre.escalera.feature.id).toBe('downstairs');
		expect(torre.subida.feature.id).toBe('upstairs');
		expect(torre.enemigos).toHaveLength(3);
		expect(torre.puerta.terreno.tranca?.lado).toBe('este');
		expect(torre.cofre.feature.id).toBe('wooden_chest');
		expect(torre.cofre.items.length).toBeGreaterThan(1);
		// Desde la cámara se llega a la puerta (se destraba de ese lado).
		const camara = alcanzables(torre.cofre, transitable);
		const { dx, dy } = relativa(torre.puerta);
		expect(camara.has(tileRelativo(dx + 1, dy, 1))).toBe(true);
		// Desde la escalera, sin romper nada, no; con el derrumbe despejado, sí.
		expect(alcanzables(torre.subida, transitable).has(torre.cofre)).toBe(false);
		expect(alcanzables(torre.subida, (tile) => transitable(tile) || tile === torre.derrumbe).has(torre.cofre)).toBe(true);
		// Arriba, desde afuera se llega a la escalera.
		expect(alcanzables(tileRelativo(0, 8), transitable).has(torre.escalera)).toBe(true);
	});

});

describe('las ruinas antiguas (LOCN-8)', () => {

	// Los rastrillos están sellados (BML-1 y BMS-5 de `specs/archivo/37-barreras-magicas.md`): con los sellos rotos, la palanca los levanta.
	test.each(SEMILLAS)('semilla %s | con los sellos rotos, la palanca levanta los rastrillos de la cámara, que tiene sarcófagos con botín', (semilla) => {
		mundo(semilla);
		const ruinas = new RuinasFactory(contexto(3));
		ruinas.construir();

		expect(ruinas.rastrillos).toHaveLength(4);
		ruinas.rastrillos.forEach((rastrillo) => expect(rastrillo.terreno.id).toBe('sealed_portcullis'));
		expect(ruinas.sarcofagos.some((sarcofago) => sarcofago.items.length > 0)).toBe(true);
		expect(ruinas.enemigos).toHaveLength(5);
		ruinas.enemigos.forEach((noMuerto) => {
			const { dx, dy } = relativa(Mapa.obtenerTile(noMuerto.posicion));
			expect(Math.max(Math.abs(dx), Math.abs(dy))).toBeGreaterThan(3);
		});
		const afuera = tileRelativo(0, 11);
		const [sarcofago] = ruinas.sarcofagos;
		expect(alcanzables(afuera, transitable).has(sarcofago)).toBe(false);
		expect(alcanzables(afuera, transitable).has(ruinas.palanca)).toBe(true);

		// El jugador acciona la palanca desde su tile (si está ocupado, desde uno de al lado).
		const jugador = EntidadFactory.crearEntidad('player');
		const lugar = Mapa.buscarTileLibreCercano(ruinas.palanca.posicion, 1);
		lugar.actor = jugador;
		expect(Acciones.accionar(jugador, ruinas.palanca)).toBe(true);
		ruinas.rastrillos.forEach((rastrillo) => expect(rastrillo.terreno.id).toBe('sealed_portcullis'));
		expect(alcanzables(afuera, transitable).has(sarcofago)).toBe(false);

		// Romper los sellos (como lo hace el hechizo); la palanca quedó baja: se vuelve a subir y se baja otra vez.
		ruinas.rastrillos.forEach((rastrillo) => {
			rastrillo.terreno = EntidadFactory.obtenerDefinicion('portcullis');
		});
		expect(Acciones.accionar(jugador, ruinas.palanca)).toBe(true);
		expect(Acciones.accionar(jugador, ruinas.palanca)).toBe(true);

		ruinas.rastrillos.forEach((rastrillo) => expect(rastrillo.terreno.id).toBe('raised_portcullis'));
		expect(alcanzables(afuera, transitable).has(sarcofago)).toBe(true);
	});

});
