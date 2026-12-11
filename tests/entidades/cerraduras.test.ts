import Acciones from '../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import {
	TIEMPO_CON_GANZUA, TIEMPO_CON_PALANCA, chanceDeForzar, intentarForzar, motivoParaNoAbrirConLlave
} from '../../src/entidades/acciones/Cerraduras';
import { delLadoDeLaTranca, llaveDe } from '../../src/entidades/acciones/puertas';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { IDS_SKILLS } from '../../src/entidades/skills/RegistroDeSkills';
import { Skills } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import { NORTE, SUDESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/**
 * Llaves, cerraduras y trancas (spec `specs/archivo/cerraduras-y-barreras.md`, puntos 2 y 3). En `z = 1`, un piso de tierra de 0 a 20
 * con una puerta en (10, 9): el jugador está al sur, en (10, 10).
 */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	return elTile;
}

function darle(id: IdEntidad, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

function cuantas(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(tope = 5000): void {
	for (let i = 0; i < tope && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

/** Ejecuta la acción en el turno del jugador, como la interfaz. */
function hacer(id: Parameters<typeof ejecutarAccion>[2], elTile = puerta): boolean {
	EventManager.avanzar();
	return ejecutarAccion(jugador, elTile, id);
}

let jugador: Actor;
let puerta: Tile;
let forzados: EventosDeJuego['forzar'][];

beforeEach(() => {
	RNG.setSemilla('cerraduras');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 20; y++) {
			poner(x, y, 'piso_tierra');
			tile(x, y).actor = null;
		}
	}
	puerta = poner(10, 9, 'puerta_mausoleo_con_llave');
	jugador = EntidadFactory.crearEntidad('jugador');
	jugador.inventarioComp.items.length = 0;
	tile(10, 10).actor = jugador;
	calcularFOV(jugador);
	forzados = [];
	Eventos.suscribir('forzar', (datos) => forzados.push(datos));
});

afterEach(() => {
	jest.restoreAllMocks();
});

describe('abrir y cerrar con la llave (CER-1 a CER-3, CER-7)', () => {

	test('con la llave, abrirConLlave la deja cerrada sin llave y consume el turno; otro bump la abre', () => {
		const llave = darle('llave_mausoleo');
		const abiertas: EventosDeJuego['abrirConLlave'][] = [];
		Eventos.suscribir('abrirConLlave', (datos) => abiertas.push(datos));

		expect(llaveDe(jugador, puerta)).toBe(llave);
		expect(Acciones.abrirConLlave(jugador, puerta)).toBe(true);

		expect(puerta.terreno.id).toBe('puerta_mausoleo_cerrada');
		expect(abiertas).toEqual([{ actor: jugador, tile: puerta, llave, parte: 'terreno' }]);
		expect(Acciones.bump(jugador, NORTE)).toBe(true);
		expect(puerta.terreno.id).toBe('puerta_mausoleo_abierta');
	});

	test('bump contra la puerta con la llave le abre la cerradura (un turno)', () => {
		darle('llave_mausoleo');

		expect(Acciones.bump(jugador, NORTE)).toBe(true);

		expect(puerta.terreno.id).toBe('puerta_mausoleo_cerrada');
	});

	test('sin la llave, no hace nada y el motivo dice qué falta', () => {
		expect(Acciones.abrirConLlave(jugador, puerta)).toBe(false);
		expect(Acciones.bump(jugador, NORTE)).toBe(false);

		expect(puerta.terreno.id).toBe('puerta_mausoleo_con_llave');
		expect(motivoParaNoAbrirConLlave(jugador, puerta)).toBe('It\'s locked. You need its key, or something to force it open, like a lockpick or a crowbar.');
	});

	test('con la puerta cerrada y la llave, cerrarConLlave la vuelve a cerrar con llave; sin la llave, el motivo nombra la llave', () => {
		poner(10, 9, 'puerta_mausoleo_cerrada');

		expect(buscarAccion(jugador, puerta, 'cerrarConLlave').motivo).toBe('You need the mausoleum key.');
		expect(Acciones.cerrarConLlave(jugador, puerta)).toBe(false);

		darle('llave_mausoleo');
		expect(buscarAccion(jugador, puerta, 'cerrarConLlave').motivo).toBeUndefined();
		expect(Acciones.cerrarConLlave(jugador, puerta)).toBe(true);
		expect(puerta.terreno.id).toBe('puerta_mausoleo_con_llave');
	});

	test('una puerta común no se cierra con llave', () => {
		poner(10, 9, 'puerta_cerrada');
		darle('llave_mausoleo');

		expect(accionesPosibles(jugador, puerta).map(({ id }) => id)).not.toContain('cerrarConLlave');
		expect(Acciones.cerrarConLlave(jugador, puerta)).toBe(false);
	});

});

describe('forzar (CER-4, CER-5)', () => {

	test('chanceDeForzar con DEX 10, una ganzúa de nivel 1 y dificultad 20 es 30 %; nunca baja de 5 % ni pasa de 95 %', () => {
		darle('ganzua');

		expect(chanceDeForzar(jugador, puerta, 'ganzua')).toBeCloseTo(0.3);
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'torpe', stat: 'DEX', tipo: 'suma', valor: -9 });
		expect(chanceDeForzar(jugador, puerta, 'ganzua')).toBeCloseTo(0.05);
		Stats.quitarModificadores(jugador, 'prueba');
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'hábil', stat: 'DEX', tipo: 'suma', valor: 20 });
		expect(chanceDeForzar(jugador, puerta, 'ganzua')).toBeCloseTo(0.95);
	});

	test('con la pata de cabra, la chance sale de STR', () => {
		darle('pata_de_cabra');

		expect(chanceDeForzar(jugador, puerta, 'palanca')).toBeCloseTo(0.3);
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'fuerte', stat: 'STR', tipo: 'suma', valor: 4 });
		expect(chanceDeForzar(jugador, puerta, 'palanca')).toBeCloseTo(0.5);
	});

	test('sin ganzúa, forzar está bloqueado con la herramienta que falta; sin pata de cabra, también', () => {
		expect(buscarAccion(jugador, puerta, 'forzarCerradura').motivo).toBe('You need something to pick the lock with, like a lockpick.');
		expect(buscarAccion(jugador, puerta, 'forzarConPalanca').motivo).toBe('You need something to pry with, like a crowbar.');
	});

	test('un intento con la ganzúa y la tirada a favor | la deja sin llave y practica cerrajería', () => {
		darle('ganzua');
		jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(0.1);

		expect(intentarForzar(jugador, puerta, 'ganzua')).toBe(true);

		expect(puerta.terreno.id).toBe('puerta_mausoleo_cerrada');
		expect(Skills.experiencia(jugador, IDS_SKILLS.cerrajeria)).toBeGreaterThan(0);
		expect(forzados).toEqual([{ actor: jugador, tile: puerta, metodo: 'ganzua', exito: true, rompioLaGanzua: false, parte: 'terreno' }]);
	});

	test('un intento fallido con la tirada de romper a favor | gasta una ganzúa', () => {
		darle('ganzua', 3);
		jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(0.9).mockReturnValueOnce(0.1);

		expect(intentarForzar(jugador, puerta, 'ganzua')).toBe(false);

		expect(puerta.terreno.id).toBe('puerta_mausoleo_con_llave');
		expect(cuantas('ganzua')).toBe(2);
		expect(forzados[0]).toMatchObject({ exito: false, rompioLaGanzua: true });
	});

	test('la actividad con la tirada a favor | dura un intento de 30 s y la deja sin llave', () => {
		darle('ganzua');
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0.1);
		const antes = Tiempo.obtenerTranscurrido();

		expect(hacer('forzarCerradura')).toBe(true);
		expect(jugador.actividad).toMatchObject({ id: 'forzar', metodo: 'ganzua', duracion: TIEMPO_CON_GANZUA });
		avanzarMientrasHaga();

		expect(puerta.terreno.id).toBe('puerta_mausoleo_cerrada');
		expect(jugador.actividad).toBeUndefined();
		expect(Tiempo.obtenerTranscurrido() - antes).toBeGreaterThanOrEqual(TIEMPO_CON_GANZUA);
		expect(Tiempo.obtenerTranscurrido() - antes).toBeLessThan(TIEMPO_CON_GANZUA + 2000);
	});

	test('la actividad con la tirada en contra | sigue intentando; sin ganzúas, se pausa', () => {
		darle('ganzua');
		// Con la chance en el mínimo (5 %), 0.1 falla y rompe la ganzúa.
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'torpe', stat: 'DEX', tipo: 'suma', valor: -9 });
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0.1);

		hacer('forzarCerradura');
		avanzarMientrasHaga();

		expect(puerta.terreno.id).toBe('puerta_mausoleo_con_llave');
		expect(cuantas('ganzua')).toBe(0);
		expect(jugador.actividad?.pausa).toBe('You need something to pick the lock with, like a lockpick.');
	});

	test('con varias ganzúas y la tirada en contra | reintenta solo: cada intento falla y gasta una', () => {
		darle('ganzua', 3);
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'torpe', stat: 'DEX', tipo: 'suma', valor: -9 });
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0.1);

		hacer('forzarCerradura');
		avanzarMientrasHaga();

		expect(forzados).toHaveLength(3);
		expect(cuantas('ganzua')).toBe(0);
	});

	test('con la pata de cabra | la deja como una puerta común, que ya no se cierra con llave, y cada intento hace ruido', () => {
		darle('pata_de_cabra');
		darle('llave_mausoleo');
		const ruidos: EventosDeJuego['ruido'][] = [];
		Eventos.suscribir('ruido', (datos) => ruidos.push(datos));
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0.1);

		hacer('forzarConPalanca');
		expect(jugador.actividad).toMatchObject({ metodo: 'palanca', duracion: TIEMPO_CON_PALANCA });
		avanzarMientrasHaga();

		expect(puerta.terreno.id).toBe('puerta_cerrada');
		expect(ruidos).toHaveLength(1);
		expect(ruidos[0]).toMatchObject({ tile: puerta, actor: jugador });
		expect(accionesPosibles(jugador, puerta).map(({ id }) => id)).not.toContain('cerrarConLlave');
	});

	test('guardar y cargar a mitad de un intento conserva la actividad con su progreso, y termina igual', () => {
		darle('ganzua');
		hacer('forzarCerradura');
		for (let i = 0; i < 10; i++) EventManager.avanzar({ pasosDeActividad: 1 });
		const guardado = JSON.parse(JSON.stringify(serializar(jugador)));

		const cargado = deserializar(guardado);

		const { id, metodo, duracion, transcurrido, origen } = jugador.actividad;
		expect(cargado.actividad).toEqual({ id, metodo, duracion, transcurrido, origen });
		expect(cargado.actividad.transcurrido).toBeGreaterThan(0);
	});

});

describe('accionesPosibles en una puerta con llave (CER-6)', () => {

	test('sin nada | abrir con la llave, forzar con ganzúa y con pata de cabra, bloqueadas, y caminar no se puede', () => {
		const acciones = accionesPosibles(jugador, puerta);

		expect(acciones.map(({ id }) => id)).toEqual(expect.arrayContaining(['abrirConLlave', 'forzarCerradura', 'forzarConPalanca', 'romper']));
		expect(acciones.find(({ id }) => id === 'abrirConLlave').motivo).toMatch(/^It's locked/);
		expect(accionPorDefecto(acciones)).toBeNull();
	});

	test('con la llave | abrir con la llave es la acción por defecto', () => {
		darle('llave_mausoleo');

		expect(accionPorDefecto(accionesPosibles(jugador, puerta))?.id).toBe('abrirConLlave');
	});

	test('con una ganzúa | forzar está disponible pero nunca es la acción por defecto, y empezar no consume el turno', () => {
		darle('ganzua');
		const acciones = accionesPosibles(jugador, puerta);

		expect(acciones.find(({ id }) => id === 'forzarCerradura')?.motivo).toBeUndefined();
		expect(accionPorDefecto(acciones)).toBeNull();
	});

	test('lejos | todo bloqueado por la distancia', () => {
		darle('llave_mausoleo');
		tile(10, 10).actor = null;
		tile(10, 14).actor = jugador;
		calcularFOV(jugador);

		expect(buscarAccion(jugador, puerta, 'abrirConLlave').motivo).toBe('It\'s too far away.');
	});

});

describe('trancas (TRA-1 a TRA-3)', () => {

	beforeEach(() => {
		// La puerta en una pared: no se puede dar la vuelta.
		for (let x = 0; x <= 20; x++) poner(x, 9, 'pared_tierra');
		poner(10, 9, 'puerta_trabada_norte');
		calcularFOV(jugador);
	});

	test('delLadoDeLaTranca | con la tranca al norte, una y menor (también en diagonal)', () => {
		expect(delLadoDeLaTranca(obtenerLocal({ x: 10, y: 8, z: 1 }), puerta)).toBe(true);
		expect(delLadoDeLaTranca(obtenerLocal({ x: 11, y: 8, z: 1 }), puerta)).toBe(true);
		expect(delLadoDeLaTranca(obtenerLocal({ x: 9, y: 9, z: 1 }), puerta)).toBe(false);
		expect(delLadoDeLaTranca(obtenerLocal({ x: 10, y: 10, z: 1 }), puerta)).toBe(false);
	});

	test('del otro lado | no puede, no consume el turno y el motivo lo dice', () => {
		expect(Acciones.destrabar(jugador, puerta)).toBe(false);
		expect(Acciones.bump(jugador, NORTE)).toBe(false);

		expect(puerta.terreno.id).toBe('puerta_trabada_norte');
		expect(buscarAccion(jugador, puerta, 'destrabar').motivo).toBe('It\'s barred from the other side.');
		expect(accionPorDefecto(accionesPosibles(jugador, puerta))).toBeNull();
	});

	test('del lado de la tranca (o en diagonal) | la destraba y queda una puerta cerrada común', () => {
		tile(10, 10).actor = null;
		tile(9, 8).actor = jugador;
		calcularFOV(jugador);
		const destrabadas: EventosDeJuego['destrabar'][] = [];
		Eventos.suscribir('destrabar', (datos) => destrabadas.push(datos));

		expect(accionPorDefecto(accionesPosibles(jugador, puerta))?.id).toBe('destrabar');
		expect(Acciones.bump(jugador, SUDESTE)).toBe(true);

		expect(puerta.terreno.id).toBe('puerta_cerrada');
		expect(destrabadas).toEqual([{ actor: jugador, tile: puerta }]);
	});

});
