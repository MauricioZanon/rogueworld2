import Acciones from '../../src/entidades/acciones/Acciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { sonEnemigos } from '../../src/entidades/Facciones';
import { biomaDelChunk, biomaDelSubsuelo } from '../../src/mapa/biomas/biomas';
import { Direcciones } from '../../src/mapa/Direcciones';
import { grupoDelChunk, poblar } from '../../src/mapa/fauna/Fauna';
import { construirCerca, construirRegion, Locacion, locacionDeLaRegion, locacionEn } from '../../src/mapa/locaciones/locaciones';
import { FABRICAS } from '../../src/mapa/locaciones/fabricas';
import { RegionPos } from '../../src/mapa/locaciones/regiones';
import Mapa from '../../src/mapa/Mapa';
import NidoDeAranasFactory from '../../src/mapa/nidoDeAranas/NidoDeAranasFactory';
import { nivelDelMundo } from '../../src/mapa/nivelDelMundo';
import { ChunkPos, obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import { RegionesConstruidas } from '../../src/mapa/regionesConstruidas';
import RuinasEnanasFactory from '../../src/mapa/ruinasEnanas/RuinasEnanasFactory';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';

/** Quién vive en el subsuelo profundo y sus locaciones (spec `specs/archivo/63-subsuelo-profundo.md`, punto 4). */

function definicion(id: string): ReturnType<typeof EntidadFactory.obtenerDefinicion> {
	return EntidadFactory.obtenerDefinicion(id as IdEntidad);
}

const SEMILLAS = ['h1', 'h2', 'h3', 'h4', 'h5'];

function mundo(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

function alcanzables(desde: Tile, tope: number, pasa = (tile: Tile): boolean => !tile.terreno.flags.has('INTRANSITABLE')): Set<Tile> {
	const vistos = new Set([desde]);
	const pendientes = [desde];
	while (pendientes.length && vistos.size < tope) {
		const { x, y, z } = obtenerGlobal(pendientes.shift().posicion);
		Direcciones.TODAS.map((d) => Mapa.obtenerTile(obtenerLocal({ x: x + d.x, y: y + d.y, z }))).filter((vecino) => !vistos.has(vecino) && pasa(vecino)).forEach((vecino) => {
			vistos.add(vecino);
			pendientes.push(vecino);
		});
	}
	return vistos;
}

/** La primera región, en espiral desde el inicio, cuya locación cumple. */
function buscarLocacion(cumple: (locacion: Locacion) => boolean, cz?: number, radio = 30): Locacion | null {
	for (let r = 0; r <= radio; r++) {
		for (let rx = -r; rx <= r; rx++) {
			for (let ry = -r; ry <= r; ry++) {
				if (Math.max(Math.abs(rx), Math.abs(ry)) !== r) continue;
				const locacion = locacionDeLaRegion({ rx, ry, ...(cz === undefined ? {} : { cz }) });
				if (locacion && cumple(locacion)) return locacion;
			}
		}
	}
	return null;
}

function deLaRegion({ rx, ry, cz }: RegionPos): Entidad[] {
	return EventManager.obtenerActores().filter(({ locacion }) => locacion?.rx === rx && locacion.ry === ry && locacion.cz === cz);
}

describe('las ruinas enanas (SUH-3)', () => {

	test('la región bajo el salón enano, en el subsuelo 3 | tiene unas ruinas con gólems y un cofre', () => {
		['h1', 'h2'].forEach((semilla) => {
			mundo(semilla);
			const salon = buscarLocacion(({ tipo }) => tipo.id === 'dwarven_hall');
			const region = { rx: salon.region.rx, ry: salon.region.ry, cz: 3 };
			const ruinas = locacionDeLaRegion(region);

			expect(ruinas.tipo.id).toBe('dwarven_ruins');
			expect(ruinas.centro.cz).toBe(3);
			expect(ruinas.nivel).toBe(nivelDelMundo(ruinas.centro));

			construirRegion(region);
			const suyos = deLaRegion(region);
			expect(suyos.filter(({ id }) => id === 'rune_golem').length).toBeGreaterThan(0);
			suyos.forEach((actor) => expect(actor.posicion.cz).toBe(3));
			const cofres = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].flatMap((dy) => (
				Mapa.obtenerChunk({ cx: ruinas.centro.cx + dx, cy: ruinas.centro.cy + dy, cz: 3 }).obtenerTiles()
			))).filter(({ feature }) => feature?.id === 'wooden_chest');
			expect(cofres.length).toBeGreaterThan(0);
			expect(cofres.some(({ items }) => items.length > 0)).toBe(true);
		});
	});

	test.each(SEMILLAS)('semilla %s | se llega desde las cavernas; el tesoro y la forja, recién con la palanca', (semilla) => {
		mundo(semilla);
		const ruinas = new RuinasEnanasFactory({ centro: { cx: 40, cy: 40, cz: 3, tx: 12, ty: 12 }, nivel: 6 });
		ruinas.construir();

		const adentro = alcanzables(ruinas.puerta, 4000);
		expect(adentro.size).toBeGreaterThan(1000);
		expect(adentro.has(ruinas.palanca)).toBe(true);
		expect(adentro.has(ruinas.cofre)).toBe(false);
		expect(adentro.has(ruinas.forja)).toBe(false);
		expect(ruinas.rastrillos.map(({ terreno }) => terreno.id)).toEqual(['portcullis', 'portcullis']);

		const jugador = EntidadFactory.crearEntidad('player');
		Mapa.buscarTileLibreCercano(ruinas.palanca.posicion, 1).actor = jugador;
		expect(Acciones.accionar(jugador, ruinas.palanca)).toBe(true);
		const despues = alcanzables(ruinas.puerta, 4000);
		expect(despues.has(ruinas.cofre)).toBe(true);
		expect(despues.has(ruinas.forja)).toBe(true);
		ruinas.enemigos.forEach((actor) => expect(Mapa.obtenerTile(actor.posicion).actor).toBe(actor));
	});

});

describe('la guarida de la reina araña (SUH-3)', () => {

	test('está en las cavernas de hongos, del subsuelo 2 al 4', () => {
		SEMILLAS.slice(0, 2).forEach((semilla) => {
			mundo(semilla);
			[2, 3, 4].forEach((cz) => {
				const guarida = buscarLocacion(({ tipo }) => tipo.id === 'spider_queen_lair', cz);
				expect(biomaDelSubsuelo(guarida.centro).id).toBe('fungal_caverns');
			});
			expect(buscarLocacion(({ tipo }) => tipo.id === 'spider_queen_lair', 5, 4)).toBeNull();
		});
	});

	test.each(SEMILLAS)('semilla %s | la reina con sus arañas y un cofre, y se llega por la garganta', (semilla) => {
		mundo(semilla);
		const guarida = new NidoDeAranasFactory({ centro: { cx: 40, cy: 40, cz: 2, tx: 12, ty: 12 }, nivel: 5 });
		guarida.construir();

		expect(guarida.enemigos[0].id).toBe('spider_queen');
		expect(guarida.enemigos.slice(1).every(({ id }) => id === 'giant_spider')).toBe(true);
		const alcanza = alcanzables(guarida.entrada, 4000, ({ terreno: { flags } }) => !flags.has('INTRANSITABLE') || flags.has('AGUA'));
		// La caverna de la reina tiene unos 300.
		expect(alcanza.size).toBeGreaterThan(650);
		expect(alcanza.has(guarida.cofre)).toBe(true);
	});

});

describe('las regiones del subsuelo (SUH-3)', () => {

	test('sobre muchas regiones | en su nivel, en sus biomas, sin pisar las escaleras; algunas no tienen', () => {
		mundo('regiones');
		[2, 3, 4, 5].forEach((cz) => {
			let sin = 0;
			for (let rx = -4; rx <= 4; rx++) {
				for (let ry = -4; ry <= 4; ry++) {
					const locacion = locacionDeLaRegion({ rx, ry, cz });
					if (!locacion) {
						sin++;
						continue;
					}
					const { tipo, centro, region } = locacion;
					expect(region).toEqual({ rx, ry, cz });
					expect(centro.cz).toBe(cz);
					expect(cz >= tipo.profundidad.min && cz <= tipo.profundidad.max).toBe(true);
					expect(locacionEn(centro)?.region).toEqual(region);
				}
			}
			expect(sin).toBeGreaterThan(10);
			expect(sin).toBeLessThan(81);
		});
	});

	test('acercarse en el subsuelo 3 | construye las de ese nivel, no las de otro; en la superficie, ninguna', () => {
		mundo('cerca');
		const { centro, region } = buscarLocacion(() => true, 3);

		construirCerca({ cx: centro.cx, cy: centro.cy, cz: 0 });
		expect(RegionesConstruidas.todas().every(({ cz }) => cz === undefined)).toBe(true);

		construirCerca({ cx: centro.cx, cy: centro.cy, cz: 3 });
		expect(RegionesConstruidas.estaConstruida(region)).toBe(true);
		expect(RegionesConstruidas.estaConstruida({ ...region, cz: 2 })).toBe(false);
	});

	test('las fábricas del subsuelo | no consumen la secuencia principal del RNG al construirse por región', () => {
		mundo('secuencia');
		const { region } = buscarLocacion(() => true, 3);
		RNG.setSemilla('secuencia');
		const esperado = RNG.getRandom();
		RNG.setSemilla('secuencia');
		construirRegion(region);

		expect(RNG.getRandom()).toBe(esperado);
		expect(Object.keys(FABRICAS)).toEqual(expect.arrayContaining(['ruinas_enanas', 'nido_de_aranas']));
	});

});

describe('la fauna y los grupos (SUH-1, SUH-2)', () => {

	/** Los ids de los que puebla cada bioma de ese nivel, en una muestra de chunks. */
	function poblados(cz: number, lado = 14): Record<string, Entidad[]> {
		const chunks: ChunkPos[] = [];
		for (let i = 0; i < lado; i++) for (let j = 0; j < lado; j++) chunks.push({ cx: 30 + (i * 3), cy: 30 + (j * 3), cz });
		poblar(chunks);
		const porBioma: Record<string, Entidad[]> = {};
		EventManager.obtenerActores().forEach((actor) => (porBioma[biomaDelChunk(actor.posicion).id] ??= []).push(actor));
		return porBioma;
	}

	test('las cavernas de hongos | tienen arañas, reptadores y trogloditas; el lago, peces ciegos', () => {
		mundo('fauna abajo');
		const porBioma = poblados(3);
		const ids = (bioma: string): string[] => (porBioma[bioma] ?? []).map(({ id }) => id);

		expect(ids('fungal_caverns')).toEqual(expect.arrayContaining(['giant_spider', 'cave_crawler']));
		expect(ids('underground_lake')).toEqual(expect.arrayContaining(['blind_fish']));
		expect(ids('chasms')).toContain('troglodyte');
		EventManager.obtenerActores().forEach((actor) => {
			const tile = Mapa.obtenerTile(actor.posicion);
			expect(tile.actor).toBe(actor);
			expect(tile.terreno.id).not.toBe('magma');
		});
	});

	test('el acechador | en el lago, lejos del inicio', () => {
		RNG.setSemilla('fauna abajo');
		const grupos = new Set<string>();
		for (let cx = 40; cx < 140; cx++) {
			for (let cy = 40; cy < 60; cy++) {
				const chunk = { cx, cy, cz: 4 };
				const grupo = grupoDelChunk(chunk, 0);
				if (grupo) grupos.add(`${ biomaDelChunk(chunk).id }:${ grupo.id }`);
			}
		}

		expect(grupos).toContain('underground_lake:deep_lurker');
		expect(grupos).toContain('fungal_caverns:cave_bear');
	});

	test('cerca del jugador que acaba de bajar | no aparece nadie', () => {
		mundo('recién llegado');
		const posicion: PosicionLocal = Mapa.buscarTileLibreCercano({ cx: 30, cy: 30, cz: 3, tx: 12, ty: 12 }).posicion;
		const jugador = EntidadFactory.crearEntidad('player');
		Mapa.obtenerTile(posicion).actor = jugador;
		const chunks: ChunkPos[] = [];
		for (let cx = 28; cx <= 32; cx++) for (let cy = 28; cy <= 32; cy++) chunks.push({ cx, cy, cz: 3 });
		poblar(chunks);

		const { x, y } = obtenerGlobal(posicion);
		EventManager.obtenerActores().filter((actor) => actor !== jugador && sonEnemigos(actor, jugador)).forEach((actor) => {
			const suya = obtenerGlobal(actor.posicion);
			expect(Math.max(Math.abs(suya.x - x), Math.abs(suya.y - y))).toBeGreaterThanOrEqual(8);
		});
	});

});

describe('guardar y cargar', () => {

	test('conserva el subsuelo construido, a los suyos y lo que cambió', () => {
		RNG.setSemilla('guardar abajo');
		comenzarNuevaPartida();
		const jugador = useStore.getState().player;
		const locacion = buscarLocacion(() => true, 3);
		const { centro, region } = locacion;
		EventManager.avanzar();
		EventManager.accionDelJugador(() => {
			Mapa.obtenerTile(jugador.posicion).actor = null;
			Mapa.buscarTileLibreCercano({ ...centro, cx: centro.cx + 3 }).actor = jugador;
			return true;
		});
		EventManager.avanzar();
		expect(RegionesConstruidas.estaConstruida(region)).toBe(true);
		const suyos = deLaRegion(region).map(({ id, posicion }) => ({ id, posicion: { ...posicion } }));
		expect(suyos.length).toBeGreaterThan(0);
		const magma = Mapa.obtenerTile({ ...centro, cx: centro.cx + 2, tx: 3, ty: 3 });
		magma.terreno = definicion('magma');
		const construidas = RegionesConstruidas.todas();

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(RegionesConstruidas.todas()).toEqual(construidas);
		expect(deLaRegion(region).map(({ id, posicion }) => ({ id, posicion: { ...posicion } }))).toEqual(suyos);
		expect(Mapa.obtenerTile(magma.posicion).terreno.id).toBe('magma');
		expect(locacionEn(centro)?.tipo.id).toBe(locacion.tipo.id);
	});

});
