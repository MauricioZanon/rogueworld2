import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { IdEntidad } from '../../src/types/types';

/** Los datos de las aldeas (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, punto 1). */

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
		['villager', 'merchant', 'blacksmith', 'healer', 'guard'].forEach((id) => {
			const definicion = Definiciones.obtener(id);
			expect(definicion.faccion).toBe('villagers');
			expect(definicion.saludos?.length).toBeGreaterThan(0);
		});
		// Vende las monturas (MOND-3 de `specs/archivo/43-monturas-y-carros.md`).
		// Y el ganado (DOM-6 de `specs/archivo/68-domar-y-criar.md`).
		expect(Definiciones.obtener('merchant').comercio).toEqual({ venta: 1.5, compra: 0.2, monturas: ['horse', 'mule'], ganado: ['hen', 'sheep', 'goat'] });
		expect(Definiciones.obtener('blacksmith').maestro.skills).toEqual([{ id: 'smithing', hasta: 3 }]);
		expect(Definiciones.obtener('guard').aiComp).toMatchObject({ idle: 'rutina', combat: 'meleeCombat' });
		expect(Definiciones.obtener('villager').aiComp).toMatchObject({ idle: 'rutina', combat: 'huir' });
	});

	test('la moneda vale 1; lo que vende el mercader y lo que enseña el herrero tienen valor', () => {
		expect(Definiciones.obtener('coin').valor).toBe(1);
		['merchant', 'blacksmith', 'healer'].forEach((id) => {
			const actor = EntidadFactory.crearEntidad(id as IdEntidad);
			actor.inventarioComp.items.forEach((item) => expect([item.id, item.valor]).toEqual([item.id, expect.any(Number)]));
		});
	});

	test.each([
		['un valor negativo', { valor: -1 }, /items\.json: short_sword: valor/],
		['un valor con decimales', { valor: 1.5 }, /items\.json: short_sword: valor/],
	])('item con %s | error de carga', (_caso, cambio, error) => {
		expect(() => cargarCon('items.json', 'short_sword', cambio)).toThrow(error);
	});

	test.each([
		['una venta menor que 1', { comercio: { venta: 0.9, compra: 0.4 } }, /blacksmith: comercio\.venta/],
		['una compra mayor que 1', { comercio: { venta: 1.5, compra: 1.2 } }, /blacksmith: comercio\.compra/],
		['un maestro que no enseña nada', { maestro: {} }, /blacksmith: maestro/],
		['una receta que no existe', { maestro: { recetas: ['espada_magica'] } }, /blacksmith: maestro\.recetas\.0: no existe la receta: espada_magica/],
		['una skill que no existe', { maestro: { skills: [{ id: 'magia', hasta: 2 }] } }, /blacksmith: maestro\.skills\.0\.id: no existe la skill: magia/],
		['un hasta de 0', { maestro: { skills: [{ id: 'smithing', hasta: 0 }] } }, /blacksmith: maestro\.skills\.0\.hasta/],
		['saludos vacío', { saludos: [] }, /blacksmith: saludos/],
		['un mercader sin inventario', { inventarioComp: undefined, copiaDe: undefined, tipo: 'ACTOR' }, /blacksmith: comercio: falta inventarioComp/],
	])('actor con %s | error de carga con el archivo, el id y el campo', (_caso, cambio, error) => {
		expect(() => cargarCon('actores.json', 'blacksmith', cambio)).toThrow(/actores\.json: /);
		expect(() => cargarCon('actores.json', 'blacksmith', cambio)).toThrow(error);
	});

});
