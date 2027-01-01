import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import { biomaDeLaZona } from '../../src/mapa/biomas/biomas';
import { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import { ESTE, NORTE, OESTE, SUR } from '../../src/mapa/Direcciones';
import {
	ALCANCE_EN_SUPERFICIE, CHANCE_DE_LOCACION, construirCerca, construirRegion, Locacion, locacionDeLaRegion,
	NIVEL_MAXIMO_DE_LOCACION, RADIO_DE_LOCACIONES,
} from '../../src/mapa/locaciones/locaciones';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import { nivelPorDistancia } from '../../src/mapa/nivelDelMundo';
import { RegionPos, regionDe, TAMAÑO_REGION } from '../../src/mapa/locaciones/regiones';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import { RegionesConstruidas } from '../../src/mapa/regionesConstruidas';
import { serializarChunks } from '../../src/mapa/serializacionMapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida, VERSION_DEL_GUARDADO } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** Las regiones, sus locaciones y cuándo se construyen (spec `specs/archivo/30-locaciones-procedurales.md`, puntos 2 y 3). */

const FIJAS: [RegionPos, string, PosicionLocal][] = [
	[{ rx: 0, ry: -1 }, 'cave', { cx: 0, cy: -4, cz: 0, tx: 0, ty: 0 }],
	[{ rx: 0, ry: 1 }, 'old_dungeon', { cx: 0, cy: 4, cz: 0, tx: 12, ty: 12 }],
	[{ rx: -1, ry: 0 }, 'graveyard', { cx: -4, cy: 0, cz: 0, tx: 12, ty: 12 }],
	// La aldea del inicio (ALD-1 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
	[{ rx: 1, ry: 0 }, 'village', { cx: 4, cy: 0, cz: 0, tx: 12, ty: 12 }],
];

function esFija({ rx, ry }: RegionPos): boolean {
	return FIJAS.some(([region]) => region.rx === rx && region.ry === ry);
}

/** Las regiones de un cuadrado de lado 2 × radio + 1 alrededor de la 0,0. */
function regiones(radio: number): RegionPos[] {
	const lista: RegionPos[] = [];
	for (let rx = -radio; rx <= radio; rx++) {
		for (let ry = -radio; ry <= radio; ry++) lista.push({ rx, ry });
	}
	return lista;
}

function distanciaEnChunks(a: { cx: number, cy: number }, b: { cx: number, cy: number }): number {
	return Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cy - b.cy));
}

/** La primera región, de cerca a lejos, cuya locación es de ese tipo. */
function regionCon(tipo: string): Locacion {
	for (let radio = 1; radio < 20; radio++) {
		const encontrada = regiones(radio).map(locacionDeLaRegion).find((locacion) => locacion?.tipo.id === tipo && !locacion.fija);
		if (encontrada) return encontrada;
	}
	throw new Error(`No hay ninguna región con ${ tipo }`);
}

/** Lo que hay en el área de una locación (en la superficie y abajo), sin ids de instancia: el terreno, la feature, los items y el actor. */
function describirArea(locacion: Locacion): string[] {
	const { x, y } = obtenerGlobal(locacion.centro);
	const lineas: string[] = [];
	const alcance = 2 * TAMAÑO_CHUNK;
	for (const z of [0, 1]) {
		for (let dx = -alcance; dx <= alcance; dx++) {
			for (let dy = -alcance; dy <= alcance; dy++) {
				const tile = Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z }));
				const items = tile.items.map((item) => `${ item.id }×${ item.cantidad }`).join(',');
				lineas.push(`${ dx },${ dy },${ z }: ${ tile.terreno.id }|${ tile.feature?.id ?? '' }|${ items }|${ tile.actor?.id ?? '' }`);
			}
		}
	}
	return lineas;
}

function mundoVacio(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

beforeEach(() => {
	Eventos.reiniciar();
});

describe('las regiones (LOCR-1)', () => {

	test.each([
		[{ cx: 0, cy: 0 }, { rx: 0, ry: 0 }],
		[{ cx: 1, cy: 1 }, { rx: 0, ry: 0 }],
		[{ cx: -2, cy: -2 }, { rx: 0, ry: 0 }],
		[{ cx: -3, cy: 0 }, { rx: -1, ry: 0 }],
		[{ cx: 0, cy: -3 }, { rx: 0, ry: -1 }],
		[{ cx: 2, cy: 0 }, { rx: 1, ry: 0 }],
		[{ cx: 0, cy: 4 }, { rx: 0, ry: 1 }],
		[{ cx: 9, cy: -7 }, { rx: 2, ry: -2 }],
		[{ cx: 9, cy: -6 }, { rx: 2, ry: -1 }],
	])('el chunk %o | es de la región %o', (chunk, region) => {
		expect(regionDe({ ...chunk, cz: 0 })).toEqual(region);
		expect(regionDe({ ...chunk, cz: 1 })).toEqual(region);
	});

	test('el tamaño | 4 chunks', () => {
		expect(TAMAÑO_REGION).toBe(4);
	});

});

describe('la locación de cada región (LOCR-2, LOCR-3)', () => {

	beforeEach(() => RNG.setSemilla('regiones'));

	test('la región del inicio | no tiene', () => {
		expect(locacionDeLaRegion({ rx: 0, ry: 0 })).toBeNull();
	});

	test.each(FIJAS)('la región %o | tiene la fija: %s, con su centro y nivel 1', (region, tipo, centro) => {
		const locacion = locacionDeLaRegion(region);

		expect(locacion.tipo.id).toBe(tipo);
		expect(locacion.centro).toEqual(centro);
		expect(locacion.nivel).toBe(1);
		expect(locacion.fija).toBe(true);
	});

	test('pedirla dos veces | da lo mismo y no consume el RNG', () => {
		const antes = RNG.obtenerEstado();
		const primera = regiones(6).map(locacionDeLaRegion);
		const segunda = regiones(6).map(locacionDeLaRegion);

		expect(segunda).toEqual(primera);
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('con otra semilla | el mapa de locaciones es otro', () => {
		const resumen = (): string[] => regiones(6).map((region) => locacionDeLaRegion(region)?.tipo.id ?? '-');
		const primera = resumen();
		RNG.setSemilla('otra');

		expect(resumen()).not.toEqual(primera);
	});

	test('sobre muchas regiones | cada locación acepta el bioma de su centro y su distancia, y está en los chunks del medio de su región', () => {
		const todas = regiones(12).filter((region) => !esFija(region)).map(locacionDeLaRegion).filter((locacion) => locacion);

		expect(todas.length).toBeGreaterThan(100);
		todas.forEach((locacion) => {
			const { tipo, centro, region, distancia, nivel } = locacion;
			const bioma = biomaDeLaZona(centro).id;
			if (tipo.biomas) expect(tipo.biomas).toContain(bioma);
			expect(distancia).toBe(distanciaEnChunks(centro, { cx: 0, cy: 0 }));
			expect(distancia).toBeGreaterThanOrEqual(tipo.distancia?.min ?? 0);
			expect(distancia).toBeLessThanOrEqual(tipo.distancia?.max ?? Infinity);
			expect(nivel).toBe(nivelPorDistancia(distancia));
			expect(centro.cz).toBe(0);
			expect([1, 2]).toContain(centro.cx - ((TAMAÑO_REGION * region.rx) - 2));
			expect([1, 2]).toContain(centro.cy - ((TAMAÑO_REGION * region.ry) - 2));
			expect(centro.tx).toBeGreaterThanOrEqual(6);
			expect(centro.tx).toBeLessThanOrEqual(18);
			expect(centro.ty).toBeGreaterThanOrEqual(6);
			expect(centro.ty).toBeLessThanOrEqual(18);
			expect(regionDe(centro)).toEqual(region);
		});
	});

	test('sobre muchas regiones | la fracción con locación está cerca de la chance y aparecen todos los tipos', () => {
		// El nido de guivernos está a 48 chunks o más: 12 regiones (LPD-2 de `specs/archivo/62-locaciones-por-nivel.md`).
		const lista = regiones(16).filter((region) => !esFija(region) && (region.rx !== 0 || region.ry !== 0));
		const conLocacion = lista.map(locacionDeLaRegion).filter((locacion) => locacion);
		const tipos = new Set(conLocacion.map(({ tipo }) => tipo.id));

		// Un poco menos que la chance: en algunas (un lago) no hay ningún tipo posible.
		expect(conLocacion.length / lista.length).toBeGreaterThan(CHANCE_DE_LOCACION - 0.15);
		expect(conLocacion.length / lista.length).toBeLessThan(CHANCE_DE_LOCACION + 0.05);
		RegistroDeLocaciones.deLaSuperficie().forEach(({ id }) => expect(tipos).toContain(id));
		RegistroDeLocaciones.delSubsuelo().forEach(({ id }) => expect(tipos).not.toContain(id));
	});

	test('a menos de 6 chunks del inicio | solo granjas, ermitas, cabañas, molinos y casillas de pescadores, fuera de las fijas', () => {
		const semillas = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
		semillas.forEach((semilla) => {
			RNG.setSemilla(semilla);
			regiones(2).filter((region) => !esFija(region)).map(locacionDeLaRegion)
				.filter((locacion) => locacion && locacion.distancia < 6)
				.forEach((locacion) => expect(['abandoned_farm', 'hermitage', 'hunters_cabin', 'abandoned_mill', 'fishing_shack']).toContain(locacion.tipo.id));
		});
	});

	test('el nivel | crece con la distancia y no pasa del máximo', () => {
		expect(nivelPorDistancia(0)).toBe(1);
		expect(nivelPorDistancia(5)).toBe(1);
		expect(nivelPorDistancia(6)).toBe(2);
		expect(nivelPorDistancia(13)).toBe(3);
		expect(nivelPorDistancia(1000)).toBe(NIVEL_MAXIMO_DE_LOCACION);
		expect(NIVEL_MAXIMO_DE_LOCACION).toBe(8);
	});

});

describe('RNG.conSecuencia (LOCG-1)', () => {

	test('la secuencia principal | da los mismos números que si no se hubiera llamado', () => {
		RNG.setSemilla('secuencia');
		const sin = [RNG.getRandom(), RNG.getRandom(), RNG.getRandom()];
		RNG.setSemilla('secuencia');
		const con = [RNG.getRandom()];
		RNG.conSecuencia('aparte', () => [1, 2, 3, 4, 5].map(() => RNG.getRandom()));
		con.push(RNG.getRandom(), RNG.getRandom());

		expect(con).toEqual(sin);
	});

	test('la misma clave | los mismos números; otra clave, otros', () => {
		RNG.setSemilla('secuencia');
		const numeros = (clave: string): number[] => RNG.conSecuencia(clave, () => [RNG.getRandom(), RNG.getRandom()]);
		const primera = numeros('una');
		RNG.getRandom();

		expect(numeros('una')).toEqual(primera);
		expect(numeros('otra')).not.toEqual(primera);
	});

	test('la acción lanza un error | la secuencia principal también vuelve', () => {
		RNG.setSemilla('secuencia');
		const antes = RNG.obtenerEstado();

		expect(() => RNG.conSecuencia('falla', () => {
			RNG.getRandom();
			throw new Error('falla');
		})).toThrow('falla');
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('el ruido y los números por posición | no cambian', () => {
		RNG.setSemilla('secuencia');
		const fuera = [RNG.getNoise(3, 4, 0), RNG.getAleatorioDePosicion(3, 4, 0), RNG.getRuidoSuave(1, 0.3, 0.4)];

		const adentro = RNG.conSecuencia('aparte', () => [RNG.getNoise(3, 4, 0), RNG.getAleatorioDePosicion(3, 4, 0), RNG.getRuidoSuave(1, 0.3, 0.4)]);

		expect(adentro).toEqual(fuera);
	});

});

describe('construir una región (LOCG-2, LOCG-4)', () => {

	test('dos veces | la segunda no cambia nada', () => {
		mundoVacio('construir');
		const campamento = regionCon('bandit_camp');
		construirRegion(campamento.region);
		const primera = describirArea(campamento);
		const actores = EventManager.obtenerActores().length;

		construirRegion(campamento.region);

		expect(describirArea(campamento)).toEqual(primera);
		expect(EventManager.obtenerActores()).toHaveLength(actores);
		expect(RegionesConstruidas.estaConstruida(campamento.region)).toBe(true);
	});

	test.each(['bandit_camp', 'cave', 'abandoned_mine'])('%s | da lo mismo si antes se construyó otra o se consumió el RNG', (tipo) => {
		mundoVacio('orden');
		const locacion = regionCon(tipo);
		construirRegion(locacion.region);
		const sola = describirArea(locacion);

		mundoVacio('orden');
		const otra = locacionDeLaRegion({ rx: locacion.region.rx + 3, ry: locacion.region.ry }) ?? regionCon('abandoned_farm');
		construirRegion(otra.region);
		[1, 2, 3, 4, 5, 6, 7].forEach(() => RNG.getRandom());
		construirRegion(locacion.region);

		expect(describirArea(locacion)).toEqual(sola);
	});

	test('construir | no consume el RNG', () => {
		mundoVacio('consumo');
		const locacion = regionCon('cave');
		const antes = RNG.obtenerEstado();

		construirRegion(locacion.region);

		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('una región sin locación | queda construida sin cambiar nada', () => {
		mundoVacio('vacia');
		const vacia = regiones(8).find((region) => (region.rx !== 0 || region.ry !== 0) && !locacionDeLaRegion(region));

		construirRegion(vacia);

		expect(RegionesConstruidas.estaConstruida(vacia)).toBe(true);
		expect(EventManager.obtenerActores()).toHaveLength(0);
	});

	test('Mapa.reiniciar | vacía el registro', () => {
		mundoVacio('reiniciar');
		construirRegion({ rx: 3, ry: 3 });
		Mapa.reiniciar();

		expect(RegionesConstruidas.todas()).toEqual([]);
	});

	test('construirCerca | construye las regiones con el centro a 4 chunks o menos, y ninguna más', () => {
		mundoVacio('cerca');
		const centro: ChunkPos = { cx: 20, cy: -9, cz: 1 };

		construirCerca(centro);

		regiones(10).filter((region) => !esFija(region)).forEach((region) => {
			const locacion = locacionDeLaRegion(region);
			if (!locacion) return;
			const cerca = distanciaEnChunks(locacion.centro, centro) <= RADIO_DE_LOCACIONES;
			expect([region, RegionesConstruidas.estaConstruida(region)]).toEqual([region, cerca]);
		});
		expect(RADIO_DE_LOCACIONES).toBe(EventManager.RADIO_DE_SIMULACION + 2);
	});

});

describe('cuándo se construyen (LOCG-3)', () => {

	function partidaNueva(semilla: string): Actor {
		RNG.setSemilla(semilla);
		comenzarNuevaPartida();
		const jugador = useStore.getState().player as Actor;
		// Que no muera en los turnos del test.
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'CON', tipo: 'suma', valor: 200 });
		jugador.statsComp.salud.actual = Stats.valor(jugador, 'saludMaxima');
		return jugador;
	}

	/** Lleva al jugador al tile libre más cercano a esa posición, en su turno (como si hubiera caminado hasta ahí). */
	function llevarA(jugador: Actor, posicion: PosicionLocal): void {
		const destino = Mapa.buscarTileLibreCercano(posicion, TAMAÑO_CHUNK * 2);
		EventManager.avanzar();
		EventManager.accionDelJugador(() => {
			Mapa.obtenerTile(jugador.posicion).actor = null;
			destino.actor = jugador;
			return true;
		});
		EventManager.avanzar();
	}

	function construidasConLocacion(): Locacion[] {
		return RegionesConstruidas.todas().map(locacionDeLaRegion).filter((locacion) => locacion);
	}

	test('una partida nueva | construye las fijas y las regiones a 4 chunks o menos; ninguna más lejos', () => {
		partidaNueva('nueva');

		FIJAS.forEach(([region]) => expect(RegionesConstruidas.estaConstruida(region)).toBe(true));
		regiones(4).filter((region) => !esFija(region)).forEach((region) => {
			const locacion = locacionDeLaRegion(region);
			if (!locacion) return;
			expect([region, RegionesConstruidas.estaConstruida(region)]).toEqual([region, locacion.distancia <= RADIO_DE_LOCACIONES]);
		});
	});

	test('una partida nueva | en la cola están solo el jugador y los animales', () => {
		partidaNueva('cola');

		const deLaCola = EventManager.obtenerCola().filter((actor) => !actor.flags.has('ANIMAL')).map((actor) => actor.id);
		expect(deLaCola).toEqual(['player']);
	});

	test('caminar hacia el este | se construyen las que quedan a 4 chunks, con la superficie fuera de la zona activa', () => {
		const jugador = partidaNueva('caminar');
		for (let cx = 1; cx <= 14; cx++) {
			const antes = new Set(construidasConLocacion().map(({ region }) => `${ region.rx },${ region.ry }`));
			llevarA(jugador, { cx, cy: 0, cz: 0, tx: 12, ty: 12 });
			const actual = { cx: jugador.posicion.cx, cy: jugador.posicion.cy };
			const nuevas = construidasConLocacion().filter(({ region }) => !antes.has(`${ region.rx },${ region.ry }`));
			nuevas.forEach((locacion) => {
				expect(distanciaEnChunks(locacion.centro, actual)).toBe(RADIO_DE_LOCACIONES);
				// La superficie: hasta ALCANCE_EN_SUPERFICIE tiles del centro, fuera de la zona activa.
				const { x, y } = obtenerGlobal(locacion.centro);
				[[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sy]) => {
					const esquina = obtenerLocal({ x: x + (sx * ALCANCE_EN_SUPERFICIE), y: y + (sy * ALCANCE_EN_SUPERFICIE), z: 0 });
					expect(distanciaEnChunks(esquina, actual)).toBeGreaterThan(EventManager.RADIO_DE_SIMULACION);
				});
			});
		}
		expect(construidasConLocacion().some(({ fija }) => !fija)).toBe(true);
	});

	test('bajar a la cueva | construye las regiones cercanas en x e y', () => {
		const jugador = partidaNueva('bajar');
		llevarA(jugador, { cx: 0, cy: -4, cz: 1, tx: 0, ty: 0 });

		regiones(3).filter((region) => !esFija(region)).forEach((region) => {
			const locacion = locacionDeLaRegion(region);
			if (locacion && distanciaEnChunks(locacion.centro, { cx: 0, cy: -4 }) <= RADIO_DE_LOCACIONES) {
				expect(RegionesConstruidas.estaConstruida(region)).toBe(true);
			}
		});
	});

	describe('guardar y cargar (LOCG-5)', () => {

		const DIRECCIONES = [NORTE, ESTE, SUR, OESTE];

		function jugarTurnos(desde: number, cantidad: number): void {
			for (let i = desde; i < desde + cantidad; i++) {
				EventManager.avanzar();
				EventManager.accionDelJugador((jugador) => (i % 2 === 0 ? Acciones.esperar(jugador) : Acciones.bump(jugador, DIRECCIONES[i % DIRECCIONES.length])));
			}
			EventManager.avanzar();
		}

		function foto(): unknown {
			return {
				actores: EventManager.obtenerActores().map(serializar),
				chunks: serializarChunks(),
				construidas: RegionesConstruidas.todas(),
				transcurrido: Tiempo.obtenerTranscurrido(),
				rng: RNG.getRandom(),
			};
		}

		test('la versión del guardado | 6 (la memoria por chunk, spec 52)', () => {
			expect(VERSION_DEL_GUARDADO).toBe(7);
		});

		test('el guardado | tiene las regiones construidas', () => {
			partidaNueva('guardar');

			expect(capturarPartida().locaciones).toEqual(RegionesConstruidas.todas());
		});

		test('cargar | no duplica actores ni vuelve a construir', () => {
			partidaNueva('cargar');
			const guardado = JSON.stringify(capturarPartida());
			const cuantos = EventManager.obtenerActores().length;
			const construidas = RegionesConstruidas.todas();

			restaurarPartida(JSON.parse(guardado));
			EventManager.avanzar();

			expect(EventManager.obtenerActores()).toHaveLength(cuantos);
			expect(RegionesConstruidas.todas()).toEqual(construidas);
		});

		test('guardar, seguir y llegar a otra región | da lo mismo que cargar lo guardado y hacer lo mismo', () => {
			const jugador = partidaNueva('seguir');
			jugarTurnos(0, 6);
			const guardado = JSON.stringify(capturarPartida());
			jugarTurnos(6, 6);
			llevarA(jugador, { cx: 4, cy: 4, cz: 0, tx: 12, ty: 12 });
			llevarA(jugador, { cx: 5, cy: 5, cz: 0, tx: 12, ty: 12 });
			jugarTurnos(12, 6);
			const sinGuardar = foto();

			RNG.setSemilla('otra');
			comenzarNuevaPartida();
			const cargado = restaurarPartida(JSON.parse(guardado));
			jugarTurnos(6, 6);
			llevarA(cargado, { cx: 4, cy: 4, cz: 0, tx: 12, ty: 12 });
			llevarA(cargado, { cx: 5, cy: 5, cz: 0, tx: 12, ty: 12 });
			jugarTurnos(12, 6);

			expect(foto()).toEqual(sinGuardar);
		});

	});

});
