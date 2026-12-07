import Entidad from '../../src/entidades/Entidad';
import { Tipo } from '../../src/entidades/Tipos';
import { PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';

function crearActor(): Entidad {
	const actor = new Entidad('actor_prueba', Tipo.ACTOR);
	actor.nombreComp = { nombre: 'goblin' } as Entidad['nombreComp'];
	actor.renderComp = { simbolo: 'g', colorSimbolo: '#0f0', colorFondo: '#000' } as Entidad['renderComp'];
	return actor;
}

describe('posición de un tile', () => {

	test('después de crearlo | no se puede modificar', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 3, ty: 4 });

		expect(Object.isFrozen(tile.posicion)).toBe(true);
		expect(() => {
			(tile.posicion as PosicionLocal).tx = 99;
		}).toThrow(TypeError);
		expect(tile.posicion).toEqual({ cx: 0, cy: 0, cz: 0, tx: 3, ty: 4 });
	});

	test('si se modifica el objeto con el que se creó | el tile no cambia', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 3, ty: 4 };
		const tile = new Tile(posicion);

		posicion.tx = 99;

		expect(tile.posicion.tx).toBe(3);
	});

	test('al colocar un actor y hacer actor.posicion.tx = 99 | el tile mantiene su posición', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 3, ty: 4 });
		const actor = crearActor();

		tile.actor = actor;
		actor.posicion.tx = 99;

		expect(tile.posicion).toEqual({ cx: 0, cy: 0, cz: 0, tx: 3, ty: 4 });
	});

	test('al colocar un actor | el actor recibe una copia de la posición del tile', () => {
		const tile = new Tile({ cx: 1, cy: -2, cz: 1, tx: 3, ty: 4 });
		const actor = crearActor();

		tile.actor = actor;

		expect(actor.posicion).toEqual(tile.posicion);
		expect(actor.posicion).not.toBe(tile.posicion);
	});

});

describe('un actor por tile (B1)', () => {

	test('tile ocupado, se asigna otro actor | lanza un error y el tile conserva al primero', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 3, ty: 4 });
		const primero = crearActor();
		const segundo = crearActor();
		tile.actor = primero;

		expect(() => {
			tile.actor = segundo;
		}).toThrow(/ocupado/);
		expect(tile.actor).toBe(primero);
	});

	test('se vuelve a asignar el mismo actor | no lanza', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 3, ty: 4 });
		const actor = crearActor();
		tile.actor = actor;

		expect(() => {
			tile.actor = actor;
		}).not.toThrow();
	});

	test('se vacía el tile y se asigna otro actor | no lanza', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 3, ty: 4 });
		tile.actor = crearActor();
		const segundo = crearActor();

		tile.actor = null;
		tile.actor = segundo;

		expect(tile.actor).toBe(segundo);
	});

});

describe('tiles modificados (rendimiento: redibujar solo lo que cambió)', () => {

	function crearEntidad(tipo: Tipo): Entidad {
		const entidad = new Entidad('entidad_prueba', tipo);
		entidad.nombreComp = { nombre: 'prueba' } as Entidad['nombreComp'];
		entidad.renderComp = { simbolo: 'x', colorSimbolo: '#fff', colorFondo: '#000' } as Entidad['renderComp'];
		return entidad;
	}

	beforeEach(() => {
		Tile.tomarCambios();
	});

	test.each([
		['actor', () => crearActor()],
		['terreno', () => crearEntidad(Tipo.TERRENO)],
		['feature', () => crearEntidad(Tipo.FEATURE)],
	] as const)('asignar %s | el tile queda entre los modificados', (slot, crear) => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 });
		Tile.tomarCambios();

		tile[slot] = crear();

		const cambios = Tile.tomarCambios();
		expect(cambios.todos).toBe(false);
		expect([...cambios.tiles]).toEqual([tile]);
	});

	test('vaciar el actor | el tile queda entre los modificados', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 });
		tile.actor = crearActor();
		Tile.tomarCambios();

		tile.actor = null;

		expect(Tile.tomarCambios().tiles.has(tile)).toBe(true);
	});

	test('tomar los cambios dos veces | la segunda vez no hay ninguno', () => {
		new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).actor = crearActor();
		Tile.tomarCambios();

		const cambios = Tile.tomarCambios();

		expect(cambios.todos).toBe(false);
		expect(cambios.tiles.size).toBe(0);
	});

	test('más modificaciones que el máximo (por ejemplo, al generar chunks) | indica que cambió todo, sin guardar los tiles', () => {
		for (let i = 0; i <= Tile.MAX_MODIFICADOS_REGISTRADOS; i++) {
			new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).terreno = crearEntidad(Tipo.TERRENO);
		}

		const cambios = Tile.tomarCambios();

		expect(cambios.todos).toBe(true);
		expect(cambios.tiles.size).toBe(0);
		expect(Tile.tomarCambios().todos).toBe(false);
	});

});
