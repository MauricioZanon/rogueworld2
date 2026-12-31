import Actor from '../../src/entidades/Actor';
import { valorDe } from '../../src/entidades/comercio';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeRazas } from '../../src/entidades/razas/RegistroDeRazas';
import AldeaFactory from '../../src/mapa/aldea/AldeaFactory';
import { contenidoNatural } from '../../src/mapa/builder/ChunkFactory';
import { Direcciones } from '../../src/mapa/Direcciones';
import { ContextoDeFabrica } from '../../src/mapa/locaciones/contexto';
import { ALCANCE_EN_SUPERFICIE, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { IdEntidad } from '../../src/types/types';

/** La aldea (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, ALD-1 a ALD-3). */

const CENTRO: PosicionLocal = { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = ['a1', 'a2', 'a3', 'a4', 'a5'];

function aldea(semilla: string, nivel = 1): AldeaFactory {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
	const contexto: ContextoDeFabrica = { centro: { ...CENTRO }, nivel };
	const fabrica = new AldeaFactory(contexto);
	fabrica.construir();
	return fabrica;
}

function relativa(posicion: PosicionLocal): { dx: number, dy: number } {
	const centro = obtenerGlobal(CENTRO);
	const { x, y } = obtenerGlobal(posicion);
	return { dx: x - centro.x, dy: y - centro.y };
}

const distancia = (a: PosicionLocal, b: PosicionLocal): number => {
	const pa = obtenerGlobal(a);
	const pb = obtenerGlobal(b);
	return Math.max(Math.abs(pa.x - pb.x), Math.abs(pa.y - pb.y));
};

/** Transitable o una puerta que se abre sin más. */
const conPuertas = (tile: Tile): boolean => !tile.terreno.flags.has('INTRANSITABLE') || Boolean(tile.terreno.abrir);

/** Si se llega de `desde` a `hasta` en 8 direcciones, pasando por tiles transitables o puertas, a 20 tiles o menos del centro. */
function hayCamino(desde: Tile, hasta: Tile): boolean {
	const vistos = new Set<Tile>([desde]);
	const pendientes = [desde];
	while (pendientes.length) {
		const tile = pendientes.pop();
		if (tile === hasta) return true;
		const { x, y, z } = obtenerGlobal(tile.posicion);
		Direcciones.TODAS.forEach((d) => {
			const vecino = Mapa.obtenerTile(obtenerLocal({ x: x + d.x, y: y + d.y, z }));
			const { dx, dy } = relativa(vecino.posicion);
			if (Math.max(Math.abs(dx), Math.abs(dy)) > 20) return;
			if (!vistos.has(vecino) && conPuertas(vecino)) {
				vistos.add(vecino);
				pendientes.push(vecino);
			}
		});
	}
	return false;
}

beforeEach(() => {
	Eventos.reiniciar();
});

describe('el tipo de locación (ALD-1)', () => {

	test('la aldea: village, fábrica aldea, peso 2, radio 16, a 6 chunks o más, en pradera, bosque, colinas y costa', () => {
		const tipo = RegistroDeLocaciones.obtener('village');
		expect(tipo).toMatchObject({ nombre: 'village', fabrica: 'aldea', peso: 2, radio: 16, distancia: { min: 6 } });
		expect([...tipo.biomas].sort()).toEqual(['forest', 'hills', 'meadow', 'shore']);
	});

	test('la región 1,0 tiene la aldea fija, en el chunk 4,0', () => {
		RNG.setSemilla('a1');
		const locacion = locacionDeLaRegion({ rx: 1, ry: 0 });
		expect(locacion).toMatchObject({ tipo: { id: 'village' }, fija: true, nivel: 1 });
		expect(locacion.centro).toEqual({ cx: 4, cy: 0, cz: 0, tx: 12, ty: 12 });
	});

	test('una partida nueva construye la aldea: sus siete aldeanos están dormidos, lejos del jugador', () => {
		RNG.setSemilla('a1');
		comenzarNuevaPartida();
		const aldeanos = EventManager.obtenerActores().filter((actor) => actor.faccion === 'villagers');
		// Además de los siete, el escudero que se ofrece en una de cada dos (spec `specs/archivo/66-seguidores.md`).
		expect(aldeanos.filter(({ contrato }) => !contrato)).toHaveLength(7);
		aldeanos.forEach((aldeano) => {
			expect(EventManager.estaDormido(aldeano)).toBe(true);
			expect(EventManager.obtenerCola()).not.toContain(aldeano);
		});
	});

});

describe('la fábrica (ALD-2)', () => {

	test.each(SEMILLAS)('semilla %s | el mercader, el herrero, el curandero, dos guardias y dos aldeanos', (semilla) => {
		const fabrica = aldea(semilla);
		expect(fabrica.aldeanos.map((aldeano) => aldeano.id)).toEqual(['merchant', 'blacksmith', 'healer', 'guard', 'guard', 'villager', 'villager']);
	});

	test.each(SEMILLAS)('semilla %s | el pozo en el centro de una plaza de tierra, con el brasero cerca', (semilla) => {
		const fabrica = aldea(semilla);
		expect(fabrica.pozo.feature?.flags.has('AGUA')).toBe(true);
		expect(relativa(fabrica.pozo.posicion)).toEqual({ dx: 0, dy: 0 });
		const plaza = Mapa.obtenerTile(obtenerLocal({ ...obtenerGlobal(CENTRO), x: obtenerGlobal(CENTRO).x + 4 }));
		expect(plaza.terreno.id).toBe('dirt_floor');
		const brasero = Mapa.obtenerTile(obtenerLocal({ ...obtenerGlobal(CENTRO), y: obtenerGlobal(CENTRO).y - 2 }));
		expect(brasero.feature?.id).toBe('brazier');
	});

	test.each(SEMILLAS)('semilla %s | seis casas de madera, cada una con una puerta cerrada que da a la plaza', (semilla) => {
		const fabrica = aldea(semilla);
		expect(fabrica.casas).toHaveLength(6);
		fabrica.casas.forEach(({ tile, puerta }) => {
			expect(tile.terreno.id).toBe('wooden_floor');
			expect(puerta.terreno.id).toBe('closed_door');
			expect(hayCamino(tile, fabrica.pozo)).toBe(true);
		});
	});

	test.each(SEMILLAS)('semilla %s | cada aldeano en un tile transitable, con su cama (su hogar) y su trabajo, y un camino entre los dos', (semilla) => {
		const fabrica = aldea(semilla);
		fabrica.aldeanos.forEach((aldeano) => {
			const tile = Mapa.obtenerTile(aldeano.posicion);
			expect(tile.actor).toBe(aldeano);
			expect(tile.terreno.flags.has('INTRANSITABLE')).toBe(false);
			const hogar = Mapa.obtenerTile(aldeano.aiComp.hogar);
			const trabajo = Mapa.obtenerTile(aldeano.aiComp.trabajo);
			expect(hogar.feature?.id).toBe('straw_bed');
			expect(distancia(trabajo.posicion, CENTRO)).toBeLessThanOrEqual(16);
			expect(distancia(aldeano.posicion, trabajo.posicion)).toBeLessThanOrEqual(3);
			expect(hayCamino(trabajo, hogar)).toBe(true);
		});
	});

	test.each(SEMILLAS)('semilla %s | las camas son distintas', (semilla) => {
		const fabrica = aldea(semilla);
		const camas = new Set(fabrica.aldeanos.map((aldeano) => Mapa.obtenerTile(aldeano.aiComp.hogar)));
		expect(camas.size).toBe(7);
	});

	test.each(SEMILLAS)('semilla %s | el herrero trabaja cerca del horno y del yunque', (semilla) => {
		const fabrica = aldea(semilla);
		const herrero = fabrica.aldeanos.find((aldeano) => aldeano.id === 'blacksmith');
		const cerca = (id: string): boolean => {
			const { x, y, z } = obtenerGlobal(herrero.aiComp.trabajo);
			for (let dx = -3; dx <= 3; dx++) {
				for (let dy = -3; dy <= 3; dy++) {
					if (Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z })).feature?.id === id) return true;
				}
			}
			return false;
		};
		expect(cerca('furnace')).toBe(true);
		expect(cerca('anvil')).toBe(true);
	});

	test('cada aldeano tiene una raza y un nombre de su raza; casi siempre humanos', () => {
		const razas: string[] = [];
		SEMILLAS.concat(['a6', 'a7', 'a8', 'a9', 'a10']).forEach((semilla) => {
			aldea(semilla).aldeanos.forEach((aldeano) => {
				expect(aldeano.raza).toBeDefined();
				expect(RegistroDeRazas.obtener(aldeano.raza).nombres).toContain(aldeano.nombrePropio);
				razas.push(aldeano.raza);
			});
		});
		const humanos = razas.filter((raza) => raza === 'human').length;
		expect(humanos / razas.length).toBeGreaterThan(0.5);
		expect(new Set(razas).size).toBeGreaterThan(1);
	});

	test('la misma semilla da la misma aldea', () => {
		const nombres = (fabrica: AldeaFactory): string[] => fabrica.aldeanos.map((aldeano) => `${aldeano.raza} ${aldeano.nombrePropio}`);
		expect(nombres(aldea('a3'))).toEqual(nombres(aldea('a3')));
	});

	test('lo que cambia en la superficie está a 15 tiles o menos del centro', () => {
		aldea('a2');
		const margen = ALCANCE_EN_SUPERFICIE + 4;
		const { x, y, z } = obtenerGlobal(CENTRO);
		for (let dx = -margen; dx <= margen; dx++) {
			for (let dy = -margen; dy <= margen; dy++) {
				if (Math.max(Math.abs(dx), Math.abs(dy)) <= ALCANCE_EN_SUPERFICIE) continue;
				const tile = Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z }));
				expect(tile.terreno.id).toBe(contenidoNatural(tile.posicion).terreno.id);
			}
		}
	});

});

describe('con el nivel (ALD-3)', () => {

	const monedas = (actor: Actor): number => actor.inventarioComp.items
		.filter((item) => item.id === 'coin')
		.reduce((total, item) => total + item.cantidad, 0);
	const mercancias = (actor: Actor): number => actor.inventarioComp.items.filter((item) => item.id !== 'coin' && valorDe(item) > 0).length;

	/** Las monedas con que empieza un actor de ese id, sin la aldea (las de su inventario inicial). */
	function monedasIniciales(id: IdEntidad): number {
		const actor = EntidadFactory.crearEntidad(id) as Actor;
		EventManager.quitar(actor);
		return monedas(actor);
	}

	test.each([1, 3])('nivel %s | el mercader lleva 30 × nivel monedas más las suyas; el herrero y el curandero, 15 × nivel', (nivel) => {
		const fabrica = aldea('a1', nivel);
		const de = (id: string): Actor => fabrica.aldeanos.find((aldeano) => aldeano.id === id);
		expect(monedas(de('merchant'))).toBe(monedasIniciales('merchant') + 30 * nivel);
		expect(monedas(de('blacksmith'))).toBe(monedasIniciales('blacksmith') + 15 * nivel);
		expect(monedas(de('healer'))).toBe(monedasIniciales('healer') + 15 * nivel);
		expect(monedas(de('guard'))).toBe(monedasIniciales('guard'));
	});

	test('el mercader tiene mercancías con valor, y más con más nivel', () => {
		const mercaderDe = (nivel: number): Actor => aldea('a1', nivel).aldeanos.find((aldeano) => aldeano.id === 'merchant');
		const enNivel1 = mercancias(mercaderDe(1));
		expect(enNivel1).toBeGreaterThan(0);
		expect(mercancias(mercaderDe(5))).toBeGreaterThanOrEqual(enNivel1);
	});

});
