import Entidad from '../../src/entidades/Entidad';
import { Tipo } from '../../src/entidades/Tipos';
import { PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';

function crearActor(): Entidad {
	const actor = new Entidad(1, Tipo.ACTOR);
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

describe('Tile.version (REND-4)', () => {

	function crearEntidad(tipo: Tipo): Entidad {
		const entidad = new Entidad(2, tipo);
		entidad.nombreComp = { nombre: 'prueba' } as Entidad['nombreComp'];
		entidad.renderComp = { simbolo: 'x', colorSimbolo: '#fff', colorFondo: '#000' } as Entidad['renderComp'];
		return entidad;
	}

	test.each([
		['actor', () => crearActor()],
		['terreno', () => crearEntidad(Tipo.TERRENO)],
		['feature', () => crearEntidad(Tipo.FEATURE)],
	] as const)('asignar %s | aumenta la versión', (slot, crear) => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 });
		const antes = Tile.version;

		tile[slot] = crear();

		expect(Tile.version).toBeGreaterThan(antes);
	});

	test('vaciar el actor | aumenta la versión', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 });
		tile.actor = crearActor();
		const antes = Tile.version;

		tile.actor = null;

		expect(Tile.version).toBeGreaterThan(antes);
	});

});
