import Acciones from '../../src/entidades/acciones/Acciones';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Direcciones } from '../../src/mapa/Direcciones';
import { ContextoDeFabrica } from '../../src/mapa/locaciones/contexto';
import Mapa from '../../src/mapa/Mapa';
import MinaFactory from '../../src/mapa/mina/MinaFactory';
import PantanoMalditoFactory from '../../src/mapa/pantano/PantanoMalditoFactory';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import RuinasFactory from '../../src/mapa/ruinas/RuinasFactory';
import RuinasSumergidasFactory from '../../src/mapa/sumergidas/RuinasSumergidasFactory';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';

/** Las locaciones detrás de las barreras (spec `specs/archivo/barreras-magicas.md`, punto 5). */

const CENTRO: PosicionLocal = { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = ['b1', 'b2', 'b3', 'b4', 'b5'];
const AREA = 40;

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

/** Los tiles alcanzables desde `desde` en 8 direcciones, en su nivel y a `AREA` tiles o menos del centro, pasando por los que cumplen `pasa`. */
function alcanzables(desde: Tile, pasa: (tile: Tile) => boolean): Set<Tile> {
	const centro = obtenerGlobal(CENTRO);
	const vistos = new Set<Tile>([desde]);
	const pendientes = [desde];
	while (pendientes.length) {
		const { x, y, z } = obtenerGlobal(pendientes.pop().posicion);
		Direcciones.TODAS.forEach((d) => {
			const vecino = Mapa.obtenerTile(obtenerLocal({ x: x + d.x, y: y + d.y, z }));
			const global = obtenerGlobal(vecino.posicion);
			if (Math.max(Math.abs(global.x - centro.x), Math.abs(global.y - centro.y)) > AREA) return;
			if (!vistos.has(vecino) && pasa(vecino)) {
				vistos.add(vecino);
				pendientes.push(vecino);
			}
		});
	}
	return vistos;
}

const transitable = (tile: Tile): boolean => !tile.terreno.flags.has('INTRANSITABLE');
const conPuertas = (tile: Tile): boolean => transitable(tile) || Boolean(tile.terreno.abrir);

beforeEach(() => {
	Eventos.reiniciar();
});

describe('las ruinas antiguas (BML-1)', () => {

	test.each(SEMILLAS)('semilla %s | los rastrillos de la cámara están sellados: la palanca no los levanta; sin el sello, sí', (semilla) => {
		mundo(semilla);
		const ruinas = new RuinasFactory(contexto(3));
		ruinas.construir();

		expect(ruinas.rastrillos).toHaveLength(4);
		ruinas.rastrillos.forEach((rastrillo) => expect(rastrillo.terreno.id).toBe('rastrillo_sellado'));
		const jugador = EntidadFactory.crearEntidad('jugador');
		Mapa.buscarTileLibreCercano(ruinas.palanca.posicion, 1).actor = jugador;

		Acciones.accionar(jugador, ruinas.palanca);
		ruinas.rastrillos.forEach((rastrillo) => expect(rastrillo.terreno.id).toBe('rastrillo_sellado'));

		ruinas.palanca.feature = Definiciones.obtener('palanca_arriba');
		ruinas.rastrillos.forEach((rastrillo) => {
			rastrillo.terreno = Definiciones.obtener('rastrillo_cerrado');
		});
		Acciones.accionar(jugador, ruinas.palanca);
		ruinas.rastrillos.forEach((rastrillo) => expect(rastrillo.terreno.id).toBe('rastrillo_abierto'));
	});

});

describe('la mina (BML-2)', () => {

	test.each(SEMILLAS)('semilla %s | la cámara de la roca viva no se alcanza ni despejando el derrumbe; moldeando la roca, sí', (semilla) => {
		mundo(semilla);
		const mina = new MinaFactory(contexto(2));
		mina.construir();

		expect(mina.rocaViva.length).toBeGreaterThan(0);
		mina.rocaViva.forEach((tile) => expect(tile.terreno.id).toBe('roca_viva'));
		expect(mina.camaraProfunda.items.length).toBeGreaterThan(0);
		const sinMagia = (tile: Tile): boolean => transitable(tile) || tile === mina.derrumbe;
		expect(alcanzables(mina.subida, sinMagia).has(mina.camaraProfunda)).toBe(false);
		const conMagia = (tile: Tile): boolean => sinMagia(tile) || mina.rocaViva.includes(tile);
		expect(alcanzables(mina.subida, conMagia).has(mina.camaraProfunda)).toBe(true);
	});

});

describe('las ruinas sumergidas (BML-3)', () => {

	test.each(SEMILLAS)('semilla %s | la isla está en el agua profunda; abajo, el pasaje inundado con una bolsa de aire y la cámara sellada', (semilla) => {
		mundo(semilla);
		const ruinas = new RuinasSumergidasFactory(contexto(2));
		ruinas.construir();

		expect(ruinas.escalera.feature.id).toBe('escalera_bajada');
		expect(ruinas.subida.feature.id).toBe('escalera_subida');
		// A la isla no se llega sin pisar el agua profunda.
		const orilla = tileRelativo(12, 0);
		expect(alcanzables(orilla, transitable).has(ruinas.escalera)).toBe(false);
		const nadando = (tile: Tile): boolean => transitable(tile) || tile.terreno.id === 'agua_profunda';
		expect(alcanzables(orilla, nadando).has(ruinas.escalera)).toBe(true);

		expect(ruinas.pasaje).toHaveLength(16 + (2 * 2));
		ruinas.pasaje.forEach((tile) => expect(tile.terreno.id).toBe('agua_sumergida'));
		expect(transitable(ruinas.bolsa)).toBe(true);
		expect(ruinas.sello.terreno.id).toBe('puerta_sellada');
		expect(ruinas.cofre.feature.id).toBe('cofre');
		expect(ruinas.cofre.items.length).toBeGreaterThan(0);
		expect(ruinas.zombis).toHaveLength(2);

		// A la cámara no se llega sin cruzar el pasaje y romper el sello.
		const buceando = (tile: Tile): boolean => conPuertas(tile) || tile.terreno.id === 'agua_sumergida';
		expect(alcanzables(ruinas.subida, conPuertas).has(ruinas.cofre)).toBe(false);
		expect(alcanzables(ruinas.subida, buceando).has(ruinas.cofre)).toBe(false);
		expect(alcanzables(ruinas.subida, (tile) => buceando(tile) || tile === ruinas.sello).has(ruinas.cofre)).toBe(true);
		ruinas.zombis.forEach((zombi) => {
			expect(alcanzables(ruinas.subida, buceando).has(Mapa.obtenerTile(zombi.posicion))).toBe(false);
		});
	});

});

describe('el pantano maldito (BML-4)', () => {

	test.each(SEMILLAS)('semilla %s | el sarcófago está en el barro maldito, con botín; los zombis, fuera; los huesos, con un tónico', (semilla) => {
		mundo(semilla);
		const pantano = new PantanoMalditoFactory(contexto(2));
		pantano.construir();

		expect(pantano.barro.length).toBeGreaterThan(100);
		pantano.barro.forEach((tile) => expect(tile.terreno.id).toBe('barro_maldito'));
		expect(pantano.sarcofago.feature.id).toBe('sarcofago');
		expect(pantano.sarcofago.terreno.id).toBe('barro_maldito');
		expect(pantano.sarcofago.items.length).toBeGreaterThan(0);
		expect(pantano.huesos.items.map(({ id }) => id)).toContain('tonico_amargo');
		expect(pantano.zombis).toHaveLength(2);
		pantano.zombis.forEach((zombi) => expect(Mapa.obtenerTile(zombi.posicion).terreno.id).not.toBe('barro_maldito'));
	});

});
