import Acciones from '../../src/entidades/acciones/Acciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import CementerioFactory from '../../src/mapa/cementerio/CementerioFactory';
import { Direcciones } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

const ENTRADA: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
const PREFERENCIAS = { celdasCripta: { minimo: 16, maximo: 24 }, cantidadZombis: 6, chanceEsqueletoEnNicho: 0.3 };
const SEMILLAS = Array.from({ length: 20 }, (_, i) => `cementerio${ i }`);
const { x: X, y: Y } = obtenerGlobal(ENTRADA);

function tileGlobal(x: number, y: number, z: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

/**
 * Los tiles transitables alcanzables desde el tile, caminando en 8 direcciones y abriendo puertas (también con la llave),
 * sin alejarse más de `radio` tiles de la entrada: afuera, el pasto sigue indefinidamente. Con `conRastrillos`, pasa
 * por los rastrillos cerrados (como si los levantara la palanca).
 */
function alcanzables(desde: Tile, radio = 20, conRastrillos = false): Set<Tile> {
	const vistos = new Set<Tile>([desde]);
	const pendientes = [desde];
	while (pendientes.length) {
		const { x, y, z } = obtenerGlobal(pendientes.pop().posicion);
		Direcciones.TODAS.forEach((d) => {
			if (Math.max(Math.abs(x + d.x - X), Math.abs(y + d.y - Y)) > radio) return;
			const vecino = tileGlobal(x + d.x, y + d.y, z);
			const { terreno } = vecino;
			const pasa = !terreno.flags.has('INTRANSITABLE') || terreno.abrir || terreno.cerradura || (conRastrillos && terreno.id === 'rastrillo_cerrado');
			if (!vistos.has(vecino) && pasa) {
				vistos.add(vecino);
				pendientes.push(vecino);
			}
		});
	}
	return vistos;
}

function crearCementerio(semilla: string): CementerioFactory {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
	const cementerio = new CementerioFactory({ posicionEntrada: { ...ENTRADA }, ...PREFERENCIAS });
	cementerio.crearCementerio();
	return cementerio;
}

describe('cementerio en la superficie', () => {

	test.each(SEMILLAS)('semilla %s | la escalera de bajada está en el mausoleo, y se llega a ella desde afuera por el portón', (semilla) => {
		crearCementerio(semilla);

		const bajada = tileGlobal(X, Y, 0);
		expect(bajada.feature?.flags.has('BAJADA')).toBe(true);
		expect(bajada.terreno.id).toBe('piso_piedra');
		// La puerta del mausoleo, al sur de la escalera (PUERTA-10), con llave (BARI-5 de `specs/archivo/cerraduras-y-barreras.md`).
		expect(tileGlobal(X, Y + 2, 0).terreno.id).toBe('puerta_mausoleo_con_llave');
		// Afuera de la cerca, en una esquina del margen despejado.
		const afuera = tileGlobal(X - 12, Y - 8, 0);
		expect(afuera.estaLibre()).toBe(true);
		expect(alcanzables(afuera).has(bajada)).toBe(true);
	});

	test.each(SEMILLAS)('semilla %s | la cerca es de reja, salvo el portón, y las tumbas quedan adentro', (semilla) => {
		const cementerio = crearCementerio(semilla);

		const cerca: Tile[] = [];
		for (let dx = -10; dx <= 10; dx++) cerca.push(tileGlobal(X + dx, Y - 6, 0), tileGlobal(X + dx, Y + 9, 0));
		for (let dy = -5; dy <= 8; dy++) cerca.push(tileGlobal(X - 10, Y + dy, 0), tileGlobal(X + 10, Y + dy, 0));
		const porton = tileGlobal(X, Y + 9, 0);
		cerca.filter((tile) => tile !== porton).forEach((tile) => expect(tile.terreno.id).toBe('reja_hierro'));
		expect(porton.estaLibre()).toBe(true);

		expect(cementerio.tumbas.length).toBeGreaterThan(0);
		cementerio.tumbas.forEach((tile) => {
			const { x, y } = obtenerGlobal(tile.posicion);
			expect(tile.feature.id).toBe('tumba');
			expect(Math.abs(x - X)).toBeLessThan(10);
			expect(y - Y).toBeGreaterThan(-6);
			expect(y - Y).toBeLessThan(9);
		});
	});

	test.each(SEMILLAS)('semilla %s | la llave del mausoleo está sobre una tumba, y se llega a ella desde afuera sin entrar al mausoleo', (semilla) => {
		const cementerio = crearCementerio(semilla);

		expect(cementerio.tumbas).toContain(cementerio.llave);
		expect(cementerio.llave.items.map((item) => item.id)).toEqual(['llave_mausoleo']);
		expect(alcanzables(tileGlobal(X - 12, Y - 8, 0)).has(cementerio.llave)).toBe(true);
	});

	test('la reja | no deja pasar, pero se ve a través de ella', () => {
		crearCementerio('reja');
		const reja = tileGlobal(X - 10, Y, 0);

		expect(reja.estaLibre()).toBe(false);
		expect(reja.terreno.flags.has('OPACO')).toBe(false);
	});

});

describe('cripta', () => {

	test.each(SEMILLAS)('semilla %s | la escalera de subida está sobre un piso, en una sala, y toda la cripta se recorre desde ella', (semilla) => {
		const cementerio = crearCementerio(semilla);

		const subida = tileGlobal(X, Y, 1);
		expect(subida.feature?.flags.has('SUBIDA')).toBe(true);
		expect(subida.terreno.flags.has('PISO')).toBe(true);
		// La sala de la escalera: 5 × 5 de piso.
		for (let dx = -2; dx <= 2; dx++) {
			for (let dy = -2; dy <= 2; dy++) {
				expect(tileGlobal(X + dx, Y + dy, 1).terreno.flags.has('PISO')).toBe(true);
			}
		}
		const recorrible = alcanzables(subida, 20, true);
		expect(cementerio.pisosCripta.size).toBeGreaterThanOrEqual(16 * 4);
		cementerio.pisosCripta.forEach((tile) => expect(recorrible.has(tile)).toBe(true));
	});

	test.each(SEMILLAS)('semilla %s | los pasillos del osario tienen rastrillos; la palanca se alcanza sin pasar por ellos y los levanta a todos', (semilla) => {
		const cementerio = crearCementerio(semilla);
		const subida = tileGlobal(X, Y, 1);

		expect(cementerio.rastrillos.length).toBeGreaterThan(0);
		cementerio.rastrillos.forEach((tile) => {
			expect(tile.terreno.id).toBe('rastrillo_cerrado');
			expect(tile.actor).toBeNull();
			expect(tile.feature).toBeNull();
		});
		const sinRastrillos = alcanzables(subida);
		expect(sinRastrillos.has(cementerio.osario)).toBe(false);
		expect(cementerio.palanca.feature.id).toBe('palanca_arriba');
		expect(sinRastrillos.has(cementerio.palanca)).toBe(true);

		// Accionarla desde la palanca misma (ya no hay nadie encima: se vacía).
		const jugador = EntidadFactory.crearEntidad('jugador');
		cementerio.palanca.actor = null;
		cementerio.palanca.actor = jugador;
		expect(Acciones.accionar(jugador, cementerio.palanca)).toBe(true);
		cementerio.rastrillos.forEach((tile) => expect(tile.terreno.id).toBe('rastrillo_abierto'));
	});

	test.each(SEMILLAS)('semilla %s | los nichos tienen un sarcófago y dan a un solo pasillo', (semilla) => {
		const cementerio = crearCementerio(semilla);

		expect(cementerio.nichos.length).toBeGreaterThan(0);
		cementerio.nichos.forEach((nicho) => {
			expect(nicho.feature.id).toBe('sarcofago');
			const pisosVecinos = Mapa.obtenerTilesAdyacentesOrtogonales(nicho.posicion).filter((t) => t.terreno.flags.has('PISO'));
			expect(pisosVecinos).toHaveLength(1);
		});
	});

	test.each(SEMILLAS)('semilla %s | el osario tiene un altar y está lejos de la escalera', (semilla) => {
		const cementerio = crearCementerio(semilla);

		expect(cementerio.osario).not.toBeNull();
		expect(cementerio.osario.feature.id).toBe('altar');
		// Sobre el altar, una espada corta (ITEM-11) y el herbario (APC-4 de specs/archivo/aprender-recetas.md).
		expect(cementerio.osario.items.map((item) => item.id)).toEqual(['espada_corta', 'libro_herbolaria']);
		const { x, y } = obtenerGlobal(cementerio.osario.posicion);
		expect(Math.abs(x - X) + Math.abs(y - Y)).toBeGreaterThanOrEqual(8);
	});

	test.each(SEMILLAS)('semilla %s | los no muertos están en la cola de turnos, cada uno en su tile de la cripta, ninguno en la sala de la escalera', (semilla) => {
		const cementerio = crearCementerio(semilla);

		const cola = EventManager.obtenerCola();
		expect(cola).toHaveLength(cementerio.actores.length);
		const zombis = cementerio.actores.filter((actor) => actor.id === 'zombi');
		const esqueletos = cementerio.actores.filter((actor) => actor.id === 'esqueleto');
		expect(zombis).toHaveLength(6);
		expect(esqueletos.length).toBeGreaterThanOrEqual(3);
		const tiles = cementerio.actores.map((actor) => Mapa.obtenerTile(actor.posicion));
		tiles.forEach((tile, i) => {
			expect(cola).toContain(cementerio.actores[i]);
			expect(tile.actor).toBe(cementerio.actores[i]);
			expect(cementerio.pisosCripta.has(tile)).toBe(true);
			const { x, y } = obtenerGlobal(tile.posicion);
			expect(Math.max(Math.abs(x - X), Math.abs(y - Y))).toBeGreaterThan(2);
		});
		expect(new Set(tiles).size).toBe(tiles.length);
	});

	test('con la misma semilla | la misma cripta', () => {
		const describir = (cementerio: CementerioFactory): string[] => [
			...Array.from(cementerio.pisosCripta).map((tile) => `${ JSON.stringify(tile.posicion) } ${ tile.feature?.id ?? '' }`),
			...cementerio.actores.map((actor) => `${ actor.id } ${ JSON.stringify(actor.posicion) }`),
		];

		const primera = describir(crearCementerio('misma'));
		const segunda = describir(crearCementerio('misma'));

		expect(segunda).toEqual(primera);
	});

	test('una cueva ya excavada en el área | no tapa sus pisos ni a sus actores', () => {
		RNG.setSemilla('cueva previa');
		Mapa.reiniciar();
		EventManager.reiniciar();
		// Un pasillo de tierra que entra al área de la cripta, con un goblin.
		const pasillo = Array.from({ length: 6 }, (_, i) => tileGlobal(X - 18 + i, Y + 13, 1));
		pasillo.forEach((tile) => tile.terreno = EntidadFactory.obtenerDefinicion('piso_tierra'));
		const goblin = EntidadFactory.crearEntidad('goblin');
		pasillo[4].actor = goblin;

		new CementerioFactory({ posicionEntrada: { ...ENTRADA }, ...PREFERENCIAS }).crearCementerio();

		pasillo.forEach((tile) => expect(tile.terreno.id).toBe('piso_tierra'));
		expect(pasillo[4].actor).toBe(goblin);
		// Las paredes del área, en cambio, pasan a ser de piedra.
		expect(tileGlobal(X - 15, Y + 12, 1).terreno.id).toBe('pared_piedra');
	});

});
