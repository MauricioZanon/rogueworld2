import { CHANCE_DE_VARIANTE, construirRegion, Locacion, locacionDeLaRegion, usarVariantes } from '../../src/mapa/locaciones/locaciones';
import { RegionPos } from '../../src/mapa/locaciones/regiones';
import Mapa from '../../src/mapa/Mapa';
import { RegionesConstruidas } from '../../src/mapa/regionesConstruidas';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { capturarPartida, PartidaGuardada, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';

/** Qué variante tiene cada locación (spec `specs/archivo/47-variantes-de-locaciones.md`, punto 4). */

const CUEVA_DEL_INICIO: RegionPos = { rx: 0, ry: -1 };
const DUNGEON_DEL_INICIO: RegionPos = { rx: 0, ry: 1 };
const CEMENTERIO_DEL_INICIO: RegionPos = { rx: -1, ry: 0 };
const ALDEA_DEL_INICIO: RegionPos = { rx: 1, ry: 0 };

function regiones(radio: number): RegionPos[] {
	const lista: RegionPos[] = [];
	for (let rx = -radio; rx <= radio; rx++) {
		for (let ry = -radio; ry <= radio; ry++) lista.push({ rx, ry });
	}
	return lista;
}

function locaciones(radio: number): Locacion[] {
	return regiones(radio).map(locacionDeLaRegion).filter((locacion) => locacion);
}

function mundoVacio(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

beforeEach(() => {
	mundoVacio('variantes');
});

afterEach(() => usarVariantes(null));

describe('el sorteo (VAR-1, VAR-2)', () => {

	test('pedirla dos veces | la misma variante, sin consumir el RNG', () => {
		const antes = RNG.obtenerEstado();
		const primera = locaciones(8).map(({ variante }) => variante?.id ?? null);

		expect(locaciones(8).map(({ variante }) => variante?.id ?? null)).toEqual(primera);
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test.each(Array.from({ length: 20 }, (_, i) => `v${ i }`))('semilla %s | las locaciones son las mismas con y sin variantes', (semilla) => {
		RNG.setSemilla(semilla);
		const resumen = (): unknown => locaciones(6).map(({ tipo, centro, nivel, region }) => [region, tipo.id, centro, nivel]);
		const sorteadas = resumen();
		usarVariantes({});

		expect(resumen()).toEqual(sorteadas);
	});

	test('sobre muchas regiones | una de cada cuatro, aparecen todas y las de más peso salen más', () => {
		const cuenta = new Map<string, number>();
		let posibles = 0;
		let conVariante = 0;
		['a', 'b', 'c', 'd', 'e', 'f'].forEach((semilla) => {
			RNG.setSemilla(semilla);
			locaciones(14).forEach(({ tipo, variante }) => {
				if (!tipo.variantes) {
					expect(variante).toBeNull();
					return;
				}
				posibles++;
				if (!variante) return;
				conVariante++;
				expect(tipo.variantes).toContain(variante);
				cuenta.set(variante.id, (cuenta.get(variante.id) ?? 0) + 1);
			});
		});

		expect(conVariante / posibles).toBeGreaterThan(CHANCE_DE_VARIANTE - 0.05);
		expect(conVariante / posibles).toBeLessThan(CHANCE_DE_VARIANTE + 0.05);
		// Las de siempre y la cueva profunda (SUD-2 de `specs/archivo/63-subsuelo-profundo.md`).
		expect(cuenta.size).toBe(13);
		expect(cuenta.get('goblin_cave')).toBeGreaterThan(cuenta.get('beast_den'));
		expect(cuenta.get('collapsed_dungeon')).toBeGreaterThan(cuenta.get('overrun_dungeon'));
	});

	test('la cueva del inicio | normal en unas semillas, de goblins en otras y con otra variante en otras; la aldea, nunca', () => {
		const vistas = new Set<string>();
		for (let i = 0; i < 80; i++) {
			RNG.setSemilla(`inicio${ i }`);
			const cueva = locacionDeLaRegion(CUEVA_DEL_INICIO);
			expect([cueva.tipo.id, cueva.nivel, cueva.fija]).toEqual(['cave', 1, true]);
			vistas.add(cueva.variante?.id ?? 'normal');
			expect(locacionDeLaRegion(ALDEA_DEL_INICIO).variante).toBeNull();
		}

		expect(vistas).toContain('normal');
		expect(vistas).toContain('goblin_cave');
		expect(vistas.size).toBeGreaterThan(2);
	});

});

describe('la que se construyó (VAR-3, VAR-5)', () => {

	test('construir la sorteada | da la misma locación que antes, y queda guardada', () => {
		const antes = locacionDeLaRegion(CUEVA_DEL_INICIO);
		construirRegion(CUEVA_DEL_INICIO);

		expect(locacionDeLaRegion(CUEVA_DEL_INICIO)).toBe(antes);
		expect(RegionesConstruidas.varianteDe(CUEVA_DEL_INICIO)).toBe(antes.variante?.id ?? null);
	});

	test('construir otra | es la que tiene desde ahí, hasta reiniciar', () => {
		const sorteada = locacionDeLaRegion(CUEVA_DEL_INICIO);
		construirRegion(CUEVA_DEL_INICIO, 'collapsed_cave');

		expect(locacionDeLaRegion(CUEVA_DEL_INICIO).variante.id).toBe('collapsed_cave');
		expect(locacionDeLaRegion(CUEVA_DEL_INICIO)).toBe(locacionDeLaRegion(CUEVA_DEL_INICIO));

		Mapa.reiniciar();
		expect(locacionDeLaRegion(CUEVA_DEL_INICIO)).toBe(sorteada);
	});

	test('null | construye la normal aunque toque una', () => {
		usarVariantes({ cave: 'goblin_cave' });
		construirRegion(CUEVA_DEL_INICIO, null);

		expect(locacionDeLaRegion(CUEVA_DEL_INICIO).variante).toBeNull();
		expect(EventManager.obtenerActores().some(({ faccion }) => faccion === 'goblins')).toBe(false);
	});

	test('una que ya no existe en los datos | normal', () => {
		RegionesConstruidas.marcar(CUEVA_DEL_INICIO, 'dragon_cave');

		expect(locacionDeLaRegion(CUEVA_DEL_INICIO).variante).toBeNull();
	});

	test('una de otro tipo | error que la nombra, y la región no queda marcada', () => {
		expect(() => construirRegion(CUEVA_DEL_INICIO, 'flooded_mine')).toThrow(/cave .*flooded_mine/);
		expect(RegionesConstruidas.estaConstruida(CUEVA_DEL_INICIO)).toBe(false);
		expect(EventManager.obtenerActores()).toHaveLength(0);
	});

	test('usarVariantes | fija la de cada tipo, las demás normales; null vuelve al sorteo', () => {
		const sorteadas = locaciones(6).map(({ variante }) => variante?.id);
		usarVariantes({ cave: 'goblin_cave' });

		locaciones(6).forEach(({ tipo, variante }) => expect(variante?.id ?? null).toBe(tipo.id === 'cave' ? 'goblin_cave' : null));
		expect(() => usarVariantes({ cave: 'flooded_mine' })).toThrow(/flooded_mine/);
		usarVariantes(null);
		expect(locaciones(6).map(({ variante }) => variante?.id)).toEqual(sorteadas);
	});

});

describe('el guardado (VAR-4)', () => {

	function guardada(): PartidaGuardada {
		return JSON.parse(JSON.stringify(capturarPartida())) as PartidaGuardada;
	}

	test('guardar y cargar | conserva la variante de cada región, también una que no es la sorteada', () => {
		usarVariantes({ cave: 'flooded_cave', old_dungeon: 'collapsed_dungeon' });
		comenzarNuevaPartida();
		const datos = guardada();
		usarVariantes(null);

		datos.locaciones.forEach((region) => expect(region).toHaveProperty('variante'));
		restaurarPartida(datos);

		expect(locacionDeLaRegion(CUEVA_DEL_INICIO).variante.id).toBe('flooded_cave');
		expect(locacionDeLaRegion(DUNGEON_DEL_INICIO).variante.id).toBe('collapsed_dungeon');
		expect(locacionDeLaRegion(CEMENTERIO_DEL_INICIO).variante).toBeNull();
		expect(guardada().locaciones).toEqual(datos.locaciones);
	});

	test('un guardado de antes, sin el campo | la cueva es de goblins y las demás, normales, diga lo que diga la semilla', () => {
		usarVariantes({ cave: 'goblin_cave' });
		comenzarNuevaPartida();
		const datos = guardada();
		datos.locaciones = datos.locaciones.map(({ rx, ry }) => ({ rx, ry }));
		usarVariantes({ cave: 'beast_den', old_dungeon: 'overrun_dungeon', graveyard: 'overgrown_graveyard' });

		restaurarPartida(datos);

		expect(locacionDeLaRegion(CUEVA_DEL_INICIO).variante.id).toBe('goblin_cave');
		expect(locacionDeLaRegion(DUNGEON_DEL_INICIO).variante).toBeNull();
		expect(locacionDeLaRegion(CEMENTERIO_DEL_INICIO).variante).toBeNull();
	});

});
