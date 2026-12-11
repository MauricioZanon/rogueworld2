import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { itemEn, ponerEquipo, ranuraDe } from '../../src/entidades/equipo';
import { Stats } from '../../src/entidades/stats/stats';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos de la luz y del fuego (spec `specs/archivo/luz-y-fuego.md`, punto 1). */

const RENDER = { simbolo: 'x', colorSimbolo: '#ffffff' };

function item(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'cosa', tipo: 'ITEM', nombreComp: { nombre: 'cosa' }, renderComp: RENDER, peso: 1, ...campos };
}

function terreno(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'suelo', tipo: 'TERRENO', nombreComp: { nombre: 'suelo' }, renderComp: RENDER, ...campos };
}

const LUZ = { radio: 5, duracion: 60 };

beforeEach(() => {
	EventManager.reiniciar();
});

describe('el contenido carga (LUZD-1 a LUZD-4)', () => {

	test.each(['antorcha', 'farol', 'aceite', 'yesquero', 'fogata', 'brasero', 'fuego', 'piso_ceniza'])('%s | existe', (id) => {
		expect(() => Definiciones.obtener(id)).not.toThrow();
	});

	test('la antorcha | ilumina a 5 tiles durante 1 h y prende fuego', () => {
		expect(Definiciones.obtener('antorcha').luzComp).toEqual({ radio: 5, duracion: 3600, prendeFuego: true });
	});

	test('el farol | se recarga con aceite', () => {
		expect(Definiciones.obtener('farol').luzComp).toMatchObject({ recarga: 'aceite' });
	});

	test('el yesquero | es un encendedor', () => {
		expect(Definiciones.obtener('yesquero').flags.has('ENCENDEDOR')).toBe(true);
	});

	test.each(['fogata', 'brasero', 'fuego'])('%s | quema y da luz', (id) => {
		const feature = Definiciones.obtener(id);

		expect(feature.flags.has('QUEMA')).toBe(true);
		expect(feature.luzComp.radio).toBeGreaterThan(0);
	});

	test('el pasto | arde y queda tierra; la madera, ceniza', () => {
		expect(Definiciones.obtener('piso_pasto').inflamable.alQuemarse).toBe('piso_tierra');
		expect(Definiciones.obtener('pared_madera').inflamable.alQuemarse).toBe('piso_ceniza');
		expect(Definiciones.obtener('puerta_cerrada').inflamable.alQuemarse).toBe('piso_ceniza');
		expect(Definiciones.obtener('piso_piedra').inflamable).toBeUndefined();
	});

});

describe('validación (LUZD-1, LUZD-3, LUZD-6)', () => {

	test('un item de luz válido | carga', () => {
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item({ luzComp: LUZ })] }])).not.toThrow();
	});

	test.each([
		['apilable', { luzComp: LUZ, apilable: true }, /cosa: apilable/],
		['con armaComp', { luzComp: LUZ, armaComp: { daño: { min: 1, max: 2 }, skill: 'desarmado' } }, /cosa: luzComp/],
		['con armaduraComp', { luzComp: LUZ, armaduraComp: { ranura: 'manoSecundaria' } }, /cosa: luzComp/],
		['radio 0', { luzComp: { radio: 0, duracion: 60 } }, /cosa: luzComp\.radio/],
		['sin duración', { luzComp: { radio: 3 } }, /cosa: luzComp\.duracion/],
		['un campo desconocido', { luzComp: { ...LUZ, raido: 3 } }, /cosa: luzComp: .*raido/],
		['una recarga que no existe', { luzComp: { ...LUZ, recarga: 'no_existe' } }, /cosa: luzComp\.recarga: no es una entidad existente: no_existe/],
	])('un item de luz %s | no carga, con su campo', (_caso, campos, error) => {
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item(campos)] }])).toThrow(error);
	});

	test('una feature de luz con duración | no carga (siempre está encendida)', () => {
		const feature = { id: 'farola', tipo: 'FEATURE', nombreComp: { nombre: 'farola' }, renderComp: RENDER, luzComp: { radio: 3, duracion: 5 } };

		expect(() => cargarDefiniciones([{ ruta: 'features.json', datos: [feature] }])).toThrow(/farola: luzComp: .*duracion/);
	});

	test('un terreno inflamable válido | carga', () => {
		const datos = [terreno({ inflamable: { duracion: 10, propagacion: 0.5, alQuemarse: 'ceniza' } }), terreno({ id: 'ceniza' })];

		expect(() => cargarDefiniciones([{ ruta: 'terrenos.json', datos }])).not.toThrow();
	});

	test.each([
		['una propagación mayor que 1', { duracion: 10, propagacion: 1.5 }, /suelo: inflamable\.propagacion/],
		['duración 0', { duracion: 0, propagacion: 0.1 }, /suelo: inflamable\.duracion/],
		['un alQuemarse que no existe', { duracion: 10, propagacion: 0.1, alQuemarse: 'no_existe' }, /suelo: inflamable\.alQuemarse: no es una entidad existente/],
	])('un terreno inflamable con %s | no carga', (_caso, inflamable, error) => {
		expect(() => cargarDefiniciones([{ ruta: 'terrenos.json', datos: [terreno({ inflamable })] }])).toThrow(error);
	});

	test('un alQuemarse que es un item | no carga', () => {
		const datos = [terreno({ inflamable: { duracion: 10, propagacion: 0.1, alQuemarse: 'cosa' } }), item({})];

		expect(() => cargarDefiniciones([{ ruta: 'terrenos.json', datos: datos.slice(0, 1) }, { ruta: 'items.json', datos: datos.slice(1) }]))
			.toThrow(/suelo: inflamable\.alQuemarse: cosa no es un terreno/);
	});

	test('visionComp.enLaOscuridad negativo | no carga', () => {
		const actor = { id: 'bicho', tipo: 'ACTOR', nombreComp: { nombre: 'bicho' }, renderComp: RENDER, visionComp: { rango: 5, enLaOscuridad: -1 } };

		expect(() => cargarDefiniciones([{ ruta: 'actores.json', datos: [actor] }])).toThrow(/bicho: visionComp\.enLaOscuridad/);
	});

});

describe('la ranura de las luces (LUZD-1)', () => {

	test('la antorcha | va en la mano secundaria', () => {
		expect(ranuraDe(EntidadFactory.crearItem('antorcha'))).toBe('manoSecundaria');
	});

	test('ponerse la antorcha con un arco puesto | quita el arco', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		ponerEquipo(goblin, EntidadFactory.crearItem('arco_corto'));

		const quitados = ponerEquipo(goblin, EntidadFactory.crearItem('antorcha'));

		expect(quitados.map((otro) => otro.idDefinicion)).toEqual(['arco_corto']);
		expect(itemEn(goblin, 'manoSecundaria').idDefinicion).toBe('antorcha');
	});

	test('ponerse la antorcha con un escudo | quita el escudo', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		ponerEquipo(goblin, EntidadFactory.crearItem('escudo_madera'));

		const quitados = ponerEquipo(goblin, EntidadFactory.crearItem('antorcha'));

		expect(quitados.map((otro) => otro.idDefinicion)).toEqual(['escudo_madera']);
	});

	test('un jugador con equipo inicial de antorcha y escudo | no carga (comparten ranura)', () => {
		const actor = {
			id: 'bicho', tipo: 'ACTOR', nombreComp: { nombre: 'bicho' }, renderComp: RENDER,
			statsComp: { base: { STR: 10, DEX: 10, INT: 10, CUN: 10, WIS: 10, CON: 10 } },
			inventarioComp: { equipoInicial: ['lampara', 'escudito'] },
		};
		const items = [
			item({ id: 'lampara', luzComp: LUZ }),
			item({ id: 'escudito', armaduraComp: { ranura: 'manoSecundaria' } }),
		];

		expect(() => cargarDefiniciones([{ ruta: 'actores.json', datos: [actor] }, { ruta: 'items.json', datos: items }]))
			.toThrow(/bicho: inventarioComp\.equipoInicial: escudito y lampara ocupan la misma ranura/);
	});

});

describe('la visión en la oscuridad (LUZD-5)', () => {

	test.each([
		['jugador', 1],
		['goblin', 5],
		['goblin_arquero', 5],
		['esqueleto', 4],
		['zombi', 3],
	] as const)('%s | ve sin luz a %i tiles', (id, tiles) => {
		expect(Stats.valor(EntidadFactory.crearEntidad(id), 'visionEnLaOscuridad')).toBe(tiles);
	});

});
