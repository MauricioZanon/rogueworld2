import Definiciones from '../../src/entidades/Definiciones';
import { createHash } from 'crypto';
import { DatosCambio, DatosVariante } from '../../src/datos/esquemas/locaciones';
import Acciones from '../../src/entidades/acciones/Acciones';
import { ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { sonEnemigos } from '../../src/entidades/Facciones';
import { aplicarContenido } from '../../src/mapa/locaciones/aplicarContenido';
import { MAXIMO_SIN_AIRE } from '../../src/mapa/locaciones/cambios/inundar';
import { alcanzablesDesde, cortesPosibles, DISTANCIA_LIBRE, distanciaALaSubida, Estructura, PARTE_LIBRE, vecinosDe } from '../../src/mapa/locaciones/estructura';
import { crearCueva, FABRICAS } from '../../src/mapa/locaciones/fabricas';
import { construirRegion, Locacion, locacionDeLaRegion, usarVariantes } from '../../src/mapa/locaciones/locaciones';
import { NombreDeFabrica } from '../../src/mapa/locaciones/nombresDeFabricas';
import { encuentro } from '../../src/mapa/locaciones/encuentros';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import { Direcciones } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';

/** Los cambios de una variante y lo que tiene cada una (spec `specs/archivo/47-variantes-de-locaciones.md`, puntos 5 y 6). */

const CENTRO: PosicionLocal = { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = Array.from({ length: 30 }, (_, i) => `v${ i }`);
const FABRICAS_A_PROBAR = ['cueva', 'dungeon', 'cementerio', 'mina'] as const;
const BARRERAS = ['deep_water', 'rubble', 'brambles'];

function mundo(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

function construir(fabrica: NombreDeFabrica, nivel = 1, factor?: number): Estructura {
	return FABRICAS[fabrica]({ centro: { ...CENTRO }, nivel, factor }) as Estructura;
}

function tiles({ pisos, puertas }: Estructura): Tile[] {
	return [...pisos, ...puertas];
}

function barreras(estructura: Estructura): Tile[] {
	return tiles(estructura).filter(({ terreno }) => BARRERAS.includes(terreno.id));
}

function pisosAlcanzados(estructura: Estructura): number {
	const alcanzables = alcanzablesDesde(estructura);
	return estructura.pisos.filter((piso) => alcanzables.has(piso)).length;
}

/** Lo que ningún cambio toca (VARE-9, VARB-3): las escaleras, las palancas, los items y los contenedores, y las puertas que no son de las comunes. */
function intocable(estructura: Estructura): string[] {
	const lineas: string[] = [];
	Mapa.obtenerChunksGenerados().flatMap((chunk) => chunk.obtenerTiles()).forEach((tile) => {
		const { terreno, feature, items } = tile;
		const barrera = terreno.tranca || terreno.cerradura || terreno.id === 'portcullis' ? terreno.id : '';
		const superficie = tile.posicion.cz === 0 ? terreno.id : '';
		if (!feature && !items.length && !barrera && !superficie) return;
		const { x, y, z } = obtenerGlobal(tile.posicion);
		lineas.push(`${ x },${ y },${ z }: ${ superficie }|${ feature?.id ?? '' }|${ items.map((item) => `${ item.id }×${ item.cantidad }`).join(',') }|${ barrera }`);
	});
	expect(estructura.subida.feature.id).toBe('upstairs');
	return lineas;
}

/**
 * VARE-7: el agua es entre el 25 % y el 40 % de los pisos, toda junta; entre lo seco y lo profundo hay agua poco profunda, y ningún tile
 * profundo está a más de 3 pasos de uno con aire.
 */
function revisarElAgua(estructura: Estructura): void {
	const agua = new Set(estructura.pisos.filter(({ terreno }) => terreno.flags.has('AGUA')));
	const profunda = [...agua].filter(({ terreno }) => terreno.id === 'deep_water');

	expect(agua.size / estructura.pisos.length).toBeGreaterThanOrEqual(0.25);
	expect(agua.size / estructura.pisos.length).toBeLessThanOrEqual(0.4);

	// Todo conectado, también a través de una puerta, un rastrillo o un fuego.
	const sinPisoSeco = new Set(tiles(estructura).filter((tile) => agua.has(tile) || !tile.terreno.flags.has('PISO') || tile.quema()));
	const [primero] = agua;
	const vistos = new Set([primero]);
	for (const tile of vistos) vecinosDe(estructura, tile).filter((vecino) => sinPisoSeco.has(vecino)).forEach((vecino) => vistos.add(vecino));
	expect([...agua].every((tile) => vistos.has(tile))).toBe(true);

	// Entre lo seco y lo profundo, agua poco profunda.
	expect(profunda.some((tile) => Mapa.obtenerTilesAdyacentes(tile.posicion).some(({ terreno }) => terreno.flags.has('PISO') || terreno.abrir))).toBe(false);

	// Ningún tile profundo está a más de 3 pasos de uno con aire.
	let frente = profunda.filter((tile) => vecinosDe(estructura, tile).some(({ terreno }) => terreno.id !== 'deep_water'));
	const conAire = new Set(frente);
	for (let pasos = 1; pasos < MAXIMO_SIN_AIRE; pasos++) {
		frente = frente.flatMap((tile) => vecinosDe(estructura, tile)).filter(({ terreno }) => terreno.id === 'deep_water');
		frente.forEach((tile) => conAire.add(tile));
	}
	expect(conAire.size).toBe(profunda.length);
}

function actores(id?: string): Entidad[] {
	return EventManager.obtenerActores().filter((actor) => !id || actor.id === id);
}

beforeEach(() => {
	Eventos.reiniciar();
});

afterEach(() => usarVariantes(null));

describe.each(FABRICAS_A_PROBAR)('la estructura de %s (VARE-1, VARE-2)', (fabrica) => {

	test.each(SEMILLAS.slice(0, 10))('semilla %s | pisos sin repetir, con la subida; el fondo es un piso al que se llega, lejos de ella', (semilla) => {
		mundo(semilla);
		const estructura = construir(fabrica);

		expect(estructura.subida.feature.id).toBe('upstairs');
		expect(estructura.pisos).toContain(estructura.subida);
		expect(new Set(estructura.pisos).size).toBe(estructura.pisos.length);
		expect(estructura.pisos).toContain(estructura.fondo);
		expect(alcanzablesDesde(estructura).has(estructura.fondo)).toBe(true);
		expect(distanciaALaSubida(estructura, estructura.fondo)).toBeGreaterThan(DISTANCIA_LIBRE);
		estructura.puertas.forEach(({ terreno }) => expect(terreno.id).toBe('closed_door'));
	});

});

describe.each(FABRICAS_A_PROBAR.flatMap((fabrica) => ([
	[fabrica, 'inundar', { tipo: 'inundar', parte: 0.4 }],
	[fabrica, 'cortar', { tipo: 'cortar', terreno: 'rubble', cortes: 3 }],
] as [NombreDeFabrica, string, DatosCambio][])))('%s | %s', (fabrica, _nombre, cambio) => {

	let conCorte = 0;

	test.each(SEMILLAS)('semilla %s | queda libre lo que hay que dejar, y nada más cambia', (semilla) => {
		mundo(semilla);
		const estructura = construir(fabrica);
		const alcanzadosAntes = alcanzablesDesde(estructura);
		const intocableAntes = intocable(estructura);
		const ocupados = actores().map((actor) => Mapa.obtenerTile(actor.posicion));

		aplicarContenido(estructura, { cambios: [cambio] }, 1);

		// VARB-1.
		expect(pisosAlcanzados(estructura)).toBeGreaterThanOrEqual(PARTE_LIBRE * estructura.pisos.length);
		const puestas = barreras(estructura);
		puestas.forEach((tile) => expect(distanciaALaSubida(estructura, tile)).toBeGreaterThan(DISTANCIA_LIBRE));
		// VARE-9 y VARB-3.
		expect(intocable(estructura).join('\n')).toBe(intocableAntes.join('\n'));
		ocupados.forEach((tile) => expect(tile.terreno.flags.has('INTRANSITABLE')).toBe(false));

		if (cambio.tipo === 'inundar') revisarElAgua(estructura);

		if (alcanzablesDesde(estructura).size + puestas.length < alcanzadosAntes.size) conCorte++;
		// Sin las barreras de la variante, se llega a lo mismo que antes.
		puestas.forEach((tile) => {
			tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		});
		const ahora = alcanzablesDesde(estructura);
		expect([ahora.size, [...alcanzadosAntes].every((tile) => ahora.has(tile))]).toEqual([alcanzadosAntes.size, true]);
	});

	test('en al menos el 80 % de las semillas hay un corte', () => {
		expect(conCorte).toBeGreaterThanOrEqual(0.8 * SEMILLAS.length);
	});

});

describe('cortar (VARE-5, VARE-6)', () => {

	test.each(SEMILLAS)('semilla %s | cada derrumbe del dungeon deja a alguien del otro lado: dos no cortan lo mismo', (semilla) => {
		mundo(semilla);
		const estructura = construir('dungeon');
		aplicarContenido(estructura, { cambios: [{ tipo: 'cortar', terreno: 'rubble', cortes: 4 }] }, 1);
		const antes = pisosAlcanzados(estructura);

		const puestas = barreras(estructura);
		expect(puestas.length).toBeGreaterThan(0);
		expect(puestas.length).toBeLessThanOrEqual(4);
		puestas.forEach((tile) => {
			tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			expect(pisosAlcanzados(estructura)).toBeGreaterThan(antes + 1);
			tile.terreno = EntidadFactory.obtenerDefinicion('rubble');
		});
	});

	test('los pasos | vacíos, a más de 6 tiles de la subida, y dejan entre el 5 % y el 40 % del otro lado', () => {
		mundo('v0');
		const estructura = construir('mina');
		const total = pisosAlcanzados(estructura);
		const cortes = cortesPosibles(estructura);

		expect(cortes.length).toBeGreaterThan(0);
		cortes.forEach(({ tiles: [paso, ...otros] }) => {
			expect(otros).toEqual([]);
			expect([paso.feature, paso.actor, paso.items.length]).toEqual([null, null, 0]);
			const perdidos = total - 1 - estructura.pisos.filter((piso) => alcanzablesDesde(estructura, new Set([paso])).has(piso)).length;
			expect(perdidos / estructura.pisos.length).toBeGreaterThanOrEqual(0.05);
			expect(perdidos / estructura.pisos.length).toBeLessThanOrEqual(0.4);
		});
	});

	test('un jugador con un pico | despeja el derrumbe y pasa', () => {
		mundo('v0');
		const estructura = construir('mina');
		aplicarContenido(estructura, { cambios: [{ tipo: 'cortar', terreno: 'rubble', cortes: 1 }] }, 1);
		const [derrumbe] = barreras(estructura);
		const alcanzables = alcanzablesDesde(estructura);
		const antes = alcanzables.size;
		actores().forEach((actor) => {
			Mapa.obtenerTile(actor.posicion).actor = null;
			EventManager.quitar(actor);
		});
		const jugador = EntidadFactory.crearEntidad('player');
		jugador.inventarioComp.items.push(EntidadFactory.crearItem('pickaxe'));
		vecinosDe(estructura, derrumbe).find((tile) => alcanzables.has(tile) && tile.estaLibre()).actor = jugador;

		calcularFOV(jugador);
		EventManager.avanzar();
		EventManager.accionDelJugador(() => ejecutarAccion(jugador, derrumbe, 'recolectar'));
		for (let i = 0; i < 600 && derrumbe.terreno.id === 'rubble'; i++) EventManager.avanzar();

		expect(derrumbe.terreno.id).toBe('dirt_floor');
		expect(alcanzablesDesde(estructura).size).toBeGreaterThan(antes + 1);
	});

});

describe('inundar (VARE-7)', () => {

	test.each(SEMILLAS.slice(0, 5))('semilla %s | uno que no nada, con 50 de vida, cruza descansando entre tramos y pierde 8 como máximo en cada uno', (semilla) => {
		mundo(semilla);
		const estructura = construir('mina');
		const accesibles = alcanzablesDesde(estructura);
		aplicarContenido(estructura, { cambios: [{ tipo: 'inundar', parte: 0.4 }] }, 1);
		actores().forEach((actor) => {
			Mapa.obtenerTile(actor.posicion).actor = null;
			EventManager.quitar(actor);
		});
		const alcanzables = alcanzablesDesde(estructura);
		const destino = estructura.pisos.filter((tile) => accesibles.has(tile) && !alcanzables.has(tile) && tile.terreno.id !== 'deep_water').pop();
		const camino = caminoConAire(estructura, destino);
		expect(camino).not.toBeNull();

		const jugador = EntidadFactory.crearEntidad('player');
		expect(jugador.statsComp.salud.actual).toBe(50);
		estructura.subida.actor = jugador;
		let alEntrar = 50;
		camino.forEach((tile) => {
			const direccion = Direcciones.obtenerDireccionDesde(jugador.posicion, tile.posicion);
			EventManager.avanzar();
			EventManager.accionDelJugador(() => Acciones.bump(jugador, direccion));
			expect(tile.actor).toBe(jugador);
			if (tile.terreno.id === 'deep_water') return;
			// De nuevo con aire: espera a dejar de ahogarse.
			for (let i = 0; i < 5; i++) {
				EventManager.avanzar();
				EventManager.accionDelJugador(() => Acciones.esperar(jugador));
			}
			expect(alEntrar - jugador.statsComp.salud.actual).toBeLessThanOrEqual(8.5);
			alEntrar = jugador.statsComp.salud.actual;
		});

		expect(jugador.statsComp.salud.actual).toBeGreaterThan(0);
	});

});

/** El camino de la subida al destino con menos tiles profundos seguidos: ningún tramo pasa de 6. `null` si no hay. */
function caminoConAire(estructura: Estructura, destino: Tile): Tile[] | null {
	type Estado = { tile: Tile, sinAire: number, antes: Estado | null };
	const inicio: Estado = { tile: estructura.subida, sinAire: 0, antes: null };
	const mejores = new Map<Tile, number>([[inicio.tile, 0]]);
	const pendientes = [inicio];
	for (const estado of pendientes) {
		if (estado.tile === destino) {
			const camino: Tile[] = [];
			for (let actual = estado; actual.antes; actual = actual.antes) camino.unshift(actual.tile);
			return camino;
		}
		vecinosDe(estructura, estado.tile).forEach((tile) => {
			const sinAire = tile.terreno.id === 'deep_water' ? estado.sinAire + 1 : 0;
			if (sinAire > 2 * MAXIMO_SIN_AIRE || sinAire >= (mejores.get(tile) ?? Infinity)) return;
			mejores.set(tile, sinAire);
			pendientes.push({ tile, sinAire, antes: estado });
		});
	}
	return null;
}

describe('esparcir (VARE-8)', () => {

	test('en pisos secos | la cantidad pedida, lejos de la escalera y sin nada más; con items, adentro de cada una', () => {
		mundo('v1');
		const estructura = construir('cueva');
		aplicarContenido(estructura, { cambios: [{ tipo: 'esparcir', feature: 'barrel', cantidad: 5, items: [{ id: 'bread' }, { id: 'berry', cantidad: 6 }] }] }, 1);
		const barriles = estructura.pisos.filter(({ feature }) => feature?.id === 'barrel');

		expect(barriles).toHaveLength(5);
		barriles.forEach((tile) => {
			expect(tile.items.map(({ id, cantidad }) => [id, cantidad])).toEqual([['bread', 1], ['berry', 6]]);
			expect(distanciaALaSubida(estructura, tile)).toBeGreaterThan(2);
			expect(tile.terreno.flags.has('PISO')).toBe(true);
		});
	});

	test('en el agua | solo en la poco profunda', () => {
		mundo('v1');
		const estructura = construir('cueva');
		aplicarContenido(estructura, { cambios: [{ tipo: 'inundar', parte: 0.4 }, { tipo: 'esparcir', feature: 'waterweed', cantidad: 8, en: 'agua' }] }, 1);
		const plantas = estructura.pisos.filter(({ feature }) => feature?.id === 'waterweed');

		expect(plantas).toHaveLength(8);
		plantas.forEach(({ terreno }) => expect(terreno.id).toBe('shallow_water'));
	});

	test.each(FABRICAS_A_PROBAR)('%s | los fuegos no tapan ningún paso', (fabrica) => {
		SEMILLAS.slice(0, 10).forEach((semilla) => {
			mundo(semilla);
			const estructura = construir(fabrica);
			const quemaban = new Set(estructura.pisos.filter((tile) => tile.quema()));
			const antes = alcanzablesDesde(estructura, quemaban);
			aplicarContenido(estructura, { cambios: [{ tipo: 'esparcir', feature: 'campfire', cantidad: 6 }] }, 1);
			const fogatas = estructura.pisos.filter(({ feature }) => feature?.id === 'campfire');

			expect(fogatas).toHaveLength(6);
			expect(alcanzablesDesde(estructura, new Set(estructura.pisos.filter((tile) => tile.quema()))).size)
				.toBe(antes.size - fogatas.filter((tile) => antes.has(tile)).length);
		});
	});

});

describe('los enemigos de la fábrica (VARE-4)', () => {

	test.each([
		['mina', 3, 4], ['dungeon', 3, 4],
	] as const)('%s | el factor los multiplica, hacia arriba; 0, ninguno', (fabrica, nivel, cuantos) => {
		const contar = (factor?: number): number => {
			mundo('factor');
			construir(fabrica, nivel, factor);
			return actores().length;
		};

		expect(contar()).toBe(cuantos);
		expect(contar(1)).toBe(cuantos);
		expect(contar(0.5)).toBe(cuantos / 2);
		expect(contar(0.6)).toBe(Math.ceil(cuantos * 0.6));
		expect(contar(0)).toBe(0);
	});

	test('el cementerio | con 0,5, la mitad de los zombis (2 de 3) y 2 de los 3 esqueletos del osario; con 0, ninguno', () => {
		mundo('factor');
		construir('cementerio', 1, 0.5);
		expect(actores('zombie')).toHaveLength(2);
		expect(actores('skeleton').length).toBeGreaterThanOrEqual(2);

		mundo('factor');
		construir('cementerio', 1, 0);
		expect(actores()).toHaveLength(0);
	});

});

/** La primera región, de cerca a lejos, cuya locación es de ese tipo y no es del inicio. */
function regionCon(tipo: string): Locacion {
	for (let radio = 1; radio < 20; radio++) {
		for (let rx = -radio; rx <= radio; rx++) {
			for (let ry = -radio; ry <= radio; ry++) {
				const locacion = locacionDeLaRegion({ rx, ry });
				if (locacion?.tipo.id === tipo && !locacion.fija) return locacion;
			}
		}
	}
	throw new Error(`No hay ninguna región con ${ tipo }`);
}

function describirArea(locacion: Locacion, alcance = 30): string[] {
	const { x, y } = obtenerGlobal(locacion.centro);
	const lineas: string[] = [];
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

function huella(lineas: string[]): string {
	return createHash('sha256').update(lineas.join('\n')).digest('hex').slice(0, 16);
}

/**
 * Las huellas de antes de las variantes, con las semillas `antes0` a `antes9`: si cambian a propósito (otro dato, otra fábrica), se vuelven a
 * tomar. Algunas cambiaron con los sauces de los lagos y las amapolas de la pradera de alrededor (DLR-4 de `specs/archivo/50-partes-del-cuerpo.md`), y
 * después con la sal de la mina, la cebolla silvestre y el agua salada (`specs/archivo/55-agricultura-y-conservacion.md`). Las de la mina, con las
 * tablas de botín (`specs/archivo/57-niveles-del-mundo.md`): cambian el botín de su cámara y la sal, que se sortea después. Y las dos, con las vetas
 * de cobre y de estaño y el botín de `specs/archivo/60-materiales-y-equipo.md`. Las de la mina de nivel 3 o más,
 * con los necrófagos (`specs/archivo/61-criaturas.md`). Se toman con los catorce tipos de locación de entonces (`LAS_DE_ANTES`): con más tipos, el
 * sorteo por peso los pone en otras regiones.
 */
const HUELLAS_DE_ANTES = {
	// Grabadas de nuevo al ajustar las tablas de botín (BBT-2 de `specs/archivo/65-balance-de-supervivencia.md`) y al sumarles los manuales de
	// `speechcraft` y `animal_handling` (`specs/archivo/66-seguidores.md`).
	abandoned_mine: [
		'dbc755ed862094c3', 'e23b43e37fbbb4a6', '90bddc2d462e0f3e', 'a92592ccfebba362', 'd8bedd1154e56e4f',
		'4c15399b642522f9', 'a35b17b93fde0f81', '5feaf3bcc799959d', 'b700a6643493be7d', 'f88317b4f216d4ca',
	],
	// Grabadas de nuevo al achicar sus grupos (`GRUPOS_DEL_CEMENTERIO`, BES-1 de `specs/archivo/64-balance-del-combate.md`).
	graveyard: [
		'cdd058c5e7c4f025', 'f025d82ccb2976e7', 'b6a26ca431aa046d', '23bc98359751431f', 'bc8c1ab2aec037b6',
		'7b33fe1ae407df33', 'dc56ada480a2342d', 'e1bdb0baa9b45387', '07269823fbdee518', 'a957099d10210cc3',
	],
	cueva: [
		'02d9373c46f2aa01', '5d5f2f3e34da6a36', '2634d317b961e2ed', '763dfe82287502d6', 'ef1bd5871dbcbada',
		'1d151e407f9aff64', '21036d7ea4a3b129', 'ab6c1717645413f8', '19f17d5f8bc0c208', '09796000fc08bac3',
	],
};

/** Los tipos de antes de `specs/archivo/62-locaciones-por-nivel.md`. */
const LAS_DE_ANTES = [
	'abandoned_farm', 'hermitage', 'cave', 'old_dungeon', 'graveyard', 'abandoned_mine', 'bandit_camp', 'ruined_tower', 'ancient_ruins', 'village', 'stone_circle',
	'sunken_ruins', 'cursed_mire', 'arcane_vault',
];

describe('sin variante (VARE-3)', () => {

	afterEach(() => Definiciones.recargar());

	test.each(['abandoned_mine', 'graveyard'] as const)('%s | idéntica, tile por tile, a la de antes de las variantes', (tipo) => {
		RegistroDeLocaciones.cargar(RegistroDeLocaciones.todos().filter(({ id }) => LAS_DE_ANTES.includes(id)));
		usarVariantes({});
		const huellas = HUELLAS_DE_ANTES[tipo].map((_, i) => {
			mundo(`antes${ i }`);
			const locacion = regionCon(tipo);
			construirRegion(locacion.region);
			return huella(describirArea(locacion));
		});

		expect(huellas).toEqual(HUELLAS_DE_ANTES[tipo]);
	});

	test('una cueva | los mismos pisos que antes, vacía', () => {
		const huellas = HUELLAS_DE_ANTES.cueva.map((_, i) => {
			mundo(`antes${ i }`);
			const cueva = crearCueva({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 });
			const pisos = Mapa.obtenerChunksGenerados().flatMap((chunk) => chunk.obtenerTiles())
				.filter((tile) => tile.posicion.cz === 1 && (!tile.terreno.flags.has('INTRANSITABLE') || tile === cueva.derrumbe));
			expect(pisos.filter(({ feature }) => feature).map(({ feature }) => feature.id)).toEqual(['upstairs']);
			expect(actores()).toHaveLength(0);
			return huella(pisos.map(({ posicion }) => {
				const { x, y } = obtenerGlobal(posicion);
				return `${ x },${ y }`;
			}).sort());
		});

		expect(huellas).toEqual(HUELLAS_DE_ANTES.cueva);
	});

	test.each([
		[1, 4, 3, 1],
		[3, 6, 5, 3],
	])('una cueva de nivel %i | %i murciélagos, %i ratas y %i arañas, y setas (VARN-0b)', (nivel, murcielagos, ratas, arañas) => {
		mundo('animales');
		const estructura = construir('cueva', nivel);
		aplicarContenido(estructura, RegistroDeLocaciones.obtener('cave'), nivel);

		expect([actores('giant_bat').length, actores('giant_rat').length, actores('giant_spider').length]).toEqual([murcielagos, ratas, arañas]);
		expect(actores()).toHaveLength(murcielagos + ratas + arañas);
		expect(estructura.pisos.filter(({ feature }) => feature?.id === 'glowcap_cluster')).toHaveLength(6);
		const [uno, ...otros] = actores();
		otros.forEach((otro) => expect(sonEnemigos(uno, otro)).toBe(false));
	});

});

describe.each(RegistroDeLocaciones.todos().flatMap((tipo) => (tipo.variantes ?? []).map((variante) => [variante.id, tipo.fabrica, variante] as [string, NombreDeFabrica, DatosVariante])))('%s (VARN-1)', (id, fabrica, variante) => {

	test.each(SEMILLAS.slice(0, 10).flatMap((semilla) => [1, 3, 5].map((nivel) => [semilla, nivel] as const)))('semilla %s, nivel %i | se construye y cumple las reglas', (semilla, nivel) => {
		mundo(semilla);
		const estructura = construir(fabrica, nivel, variante.habitantes?.factor);
		const deLaFabrica = actores().length;
		aplicarContenido(estructura, variante, nivel);

		expect(pisosAlcanzados(estructura)).toBeGreaterThanOrEqual(PARTE_LIBRE * estructura.pisos.length);
		barreras(estructura).forEach((tile) => expect(distanciaALaSubida(estructura, tile)).toBeGreaterThan(DISTANCIA_LIBRE));
		const extra = (variante.habitantes?.extra ?? []).reduce((total, { encuentro: faccion, cantidad, porNivel = 0 }) => (
			total + ((cantidad + (porNivel * (nivel - 1))) * (faccion === undefined ? 1 : encuentro(faccion, nivel).length))
		), 0);
		expect(actores()).toHaveLength(deLaFabrica + extra);
		actores().forEach((actor) => {
			const tile = Mapa.obtenerTile(actor.posicion);
			expect(tile.actor).toBe(actor);
			expect(tile.terreno.flags.has('INTRANSITABLE')).toBe(false);
			expect(tile.quema()).toBe(false);
		});
	});

	test(`construir una región con ${ id } | da lo mismo si antes se consumió el RNG, y no consume la secuencia`, () => {
		const tipo = RegistroDeLocaciones.todos().find(({ variantes }) => variantes?.some((otra) => otra.id === id)).id;
		mundo('orden');
		const locacion = regionCon(tipo);
		const antes = RNG.obtenerEstado();
		construirRegion(locacion.region, id);
		expect(RNG.obtenerEstado()).toEqual(antes);
		const sola = describirArea(locacion);

		mundo('orden');
		construirRegion(regionCon('abandoned_farm').region);
		[1, 2, 3].forEach(() => RNG.getRandom());
		construirRegion(locacion.region, id);

		expect(describirArea(locacion)).toEqual(sola);
	});

});

describe('lo que tiene cada una (VARN-1)', () => {

	function cuenta(id: string, nivel: number): { estructura: Estructura, ids: Record<string, number> } {
		mundo('contenido');
		const tipo = RegistroDeLocaciones.todos().find(({ variantes }) => variantes?.some((otra) => otra.id === id));
		const variante = tipo.variantes.find((otra) => otra.id === id);
		const estructura = construir(tipo.fabrica, nivel, variante.habitantes?.factor);
		aplicarContenido(estructura, variante, nivel);
		const ids: Record<string, number> = {};
		[...actores().map((actor) => actor.id), ...estructura.pisos.filter(({ feature }) => feature).map(({ feature }) => feature.id)].forEach((cual) => {
			ids[cual] = (ids[cual] ?? 0) + 1;
		});
		return { estructura, ids };
	}

	test('goblin_cave | 6 goblins en el nivel 1; en el 3, 12 con hobgoblins y lobos de guerra, con 6 fogatas y 4 barriles', () => {
		const { ids, estructura } = cuenta('goblin_cave', 1);
		expect(ids).toMatchObject({ goblin: 3, goblin_scout: 1, goblin_archer: 1, goblin_shaman: 1, campfire: 6, barrel: 4 });
		const barriles = estructura.pisos.filter(({ feature }) => feature?.id === 'barrel').map(({ items }) => items.map(({ id }) => id).join('+')).sort();
		expect(barriles).toEqual(['arrow', 'arrow', 'bread+berry', 'bread+berry']);

		expect(cuenta('goblin_cave', 3).ids).toMatchObject({ goblin: 4, goblin_scout: 1, goblin_archer: 2, goblin_shaman: 1, hobgoblin: 2, war_wolf: 2 });
	});

	test('beast_den | 3 lobos y un oso en el fondo; ni goblins ni los animales de la cueva normal', () => {
		const { ids, estructura } = cuenta('beast_den', 1);
		expect(actores()).toHaveLength(4);
		expect(ids).toMatchObject({ wolf: 3, bear: 1, pile_of_bones: 10, glowcap_cluster: 8 });
		const [oso] = actores('bear');
		expect(Math.abs(distanciaALaSubida(estructura, Mapa.obtenerTile(oso.posicion)) - distanciaALaSubida(estructura, estructura.fondo))).toBeLessThanOrEqual(3);
	});

	test('overrun_dungeon de nivel 3 | 9 goblins, 4 arqueros y un chamán; ningún esqueleto', () => {
		const { ids } = cuenta('overrun_dungeon', 3);
		expect(ids).toMatchObject({ goblin: 9, goblin_archer: 4, goblin_shaman: 1, campfire: 4 });
		expect(actores()).toHaveLength(14);
	});

	test('desecrated_graveyard | un nigromante en el osario', () => {
		const { estructura } = cuenta('desecrated_graveyard', 1);
		const [nigromante, ...otros] = actores('necromancer');
		expect(otros).toEqual([]);
		const a = obtenerGlobal(nigromante.posicion);
		const b = obtenerGlobal(estructura.fondo.posicion);
		expect(estructura.fondo.feature.id).toBe('altar');
		expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeLessThanOrEqual(2);
	});

});
