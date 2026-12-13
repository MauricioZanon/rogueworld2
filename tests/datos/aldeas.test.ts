import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { IdEntidad } from '../../src/types/types';

/** Los datos de las aldeas (spec `specs/archivo/aldeas-npc-y-comercio.md`, punto 1). */

type Definicion = Record<string, unknown> & { id: string };

const archivo = (ruta: string): Definicion[] => ARCHIVOS_DE_DATOS.find((datos) => datos.ruta === ruta).datos as Definicion[];

/** Todos los datos del juego, con la definición `id` de `ruta` cambiada (los campos `undefined` se quitan). */
function cargarCon(ruta: string, id: string, cambio: Record<string, unknown>): ReturnType<typeof cargarDefiniciones> {
	const datos = archivo(ruta).map((definicion) => {
		if (definicion.id !== id) return definicion;
		const nueva = { ...definicion, ...cambio };
		Object.keys(nueva).filter((campo) => nueva[campo] === undefined).forEach((campo) => delete nueva[campo]);
		return nueva;
	});
	return cargarDefiniciones([...ARCHIVOS_DE_DATOS.filter((datos) => datos.ruta !== ruta), { ruta, datos }]);
}

describe('Datos de las aldeas (ALDD)', () => {

	test('los datos cargan con los aldeanos, el mercader, el herrero, el curandero y el guardia', () => {
		['aldeano', 'mercader', 'herrero', 'curandero', 'guardia'].forEach((id) => {
			const definicion = Definiciones.obtener(id);
			expect(definicion.faccion).toBe('aldeanos');
			expect(definicion.saludos?.length).toBeGreaterThan(0);
		});
		expect(Definiciones.obtener('mercader').comercio).toEqual({ venta: 1.5, compra: 0.4 });
		expect(Definiciones.obtener('herrero').maestro.skills).toEqual([{ id: 'herreria', hasta: 3 }]);
		expect(Definiciones.obtener('guardia').aiComp).toMatchObject({ idle: 'rutina', combat: 'meleeCombat' });
		expect(Definiciones.obtener('aldeano').aiComp).toMatchObject({ idle: 'rutina', combat: 'huir' });
	});

	test('la moneda vale 1; lo que vende el mercader y lo que enseña el herrero tienen valor', () => {
		expect(Definiciones.obtener('moneda').valor).toBe(1);
		['mercader', 'herrero', 'curandero'].forEach((id) => {
			const actor = EntidadFactory.crearEntidad(id as IdEntidad);
			actor.inventarioComp.items.forEach((item) => expect([item.id, item.valor]).toEqual([item.id, expect.any(Number)]));
		});
	});

	test.each([
		['un valor negativo', { valor: -1 }, /items\.json: espada_corta: valor/],
		['un valor con decimales', { valor: 1.5 }, /items\.json: espada_corta: valor/],
	])('item con %s | error de carga', (_caso, cambio, error) => {
		expect(() => cargarCon('items.json', 'espada_corta', cambio)).toThrow(error);
	});

	test.each([
		['una venta menor que 1', { comercio: { venta: 0.9, compra: 0.4 } }, /herrero: comercio\.venta/],
		['una compra mayor que 1', { comercio: { venta: 1.5, compra: 1.2 } }, /herrero: comercio\.compra/],
		['un maestro que no enseña nada', { maestro: {} }, /herrero: maestro/],
		['una receta que no existe', { maestro: { recetas: ['espada_magica'] } }, /herrero: maestro\.recetas\.0: no existe la receta: espada_magica/],
		['una skill que no existe', { maestro: { skills: [{ id: 'magia', hasta: 2 }] } }, /herrero: maestro\.skills\.0\.id: no existe la skill: magia/],
		['un hasta de 0', { maestro: { skills: [{ id: 'herreria', hasta: 0 }] } }, /herrero: maestro\.skills\.0\.hasta/],
		['saludos vacío', { saludos: [] }, /herrero: saludos/],
		['un mercader sin inventario', { inventarioComp: undefined, copiaDe: undefined, tipo: 'ACTOR' }, /herrero: comercio: falta inventarioComp/],
	])('actor con %s | error de carga con el archivo, el id y el campo', (_caso, cambio, error) => {
		expect(() => cargarCon('actores.json', 'herrero', cambio)).toThrow(/actores\.json: /);
		expect(() => cargarCon('actores.json', 'herrero', cambio)).toThrow(error);
	});

});
