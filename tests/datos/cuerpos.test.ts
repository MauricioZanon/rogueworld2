import { ARCHIVOS_DE_DATOS } from '../../src/datos';
import { cargarDefiniciones, DefinicionesCargadas } from '../../src/datos/cargarDefiniciones';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeCuerpos } from '../../src/entidades/RegistroDeCuerpos';
import { RANURAS_DE_ARMADURA } from '../../src/entidades/ranuras';
import { Tipo } from '../../src/entidades/Tipos';

/** Los datos de los cuerpos (spec `specs/archivo/50-partes-del-cuerpo.md`, punto 1). */

const CABEZA = { id: 'head', nombre: 'head', tamaño: 10, resistencia: 0.4, vital: true, muerte: 'a crushed skull' };
const TORSO = { id: 'torso', nombre: 'torso', tamaño: 30, resistencia: 0.8, vital: true, muerte: 'a caved-in chest' };

function cargar(partes: unknown[], extra: Record<string, unknown[]> = {}): DefinicionesCargadas {
	return cargarDefiniciones([
		{ ruta: 'cuerpos.json', datos: [{ id: 'humanoid', nombre: 'humanoid', partes }] },
		...Object.entries(extra).map(([ruta, datos]) => ({ ruta, datos })),
	]);
}

function armadura(cubre: string[]): Record<string, unknown> {
	return { id: 'cota', tipo: 'ITEM', nombreComp: { nombre: 'cota' }, renderComp: { simbolo: '[', colorSimbolo: '#fff' }, peso: 1, armaduraComp: { ranura: 'torso', cubre } };
}

describe('cuerpos.json (PCD-1)', () => {

	test('los del juego | humanoid, quadruped y simple, con sus partes en orden', () => {
		expect(RegistroDeCuerpos.todos().map(({ id, partes }) => [id, partes.map((parte) => parte.id)])).toEqual([
			['humanoid', ['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg']],
			['quadruped', ['head', 'torso', 'forelegs', 'hind_legs']],
			['simple', []],
		]);
	});

	test('el humanoide | los tamaños y las resistencias de la spec', () => {
		expect(RegistroDeCuerpos.buscar('humanoid').partes.map(({ id, tamaño, resistencia, vital }) => [id, tamaño, resistencia, !!vital])).toEqual([
			['head', 8, 0.35, true], ['torso', 36, 0.8, true],
			['left_arm', 14, 0.5, false], ['right_arm', 14, 0.5, false],
			['left_leg', 14, 0.6, false], ['right_leg', 14, 0.6, false],
		]);
	});

	test('un cuerpo con una cabeza y un torso vitales | carga; sin partes, también', () => {
		expect(cargar([CABEZA, TORSO]).cuerpos[0].partes).toHaveLength(2);
		expect(cargar([]).cuerpos[0].partes).toEqual([]);
	});

	test.each([
		['una ranura que no existe', [CABEZA, { ...TORSO, ranuras: ['codo'] }], /partes\.1\.ranuras\.0: ranura inválida: codo/],
		['una parte repetida', [CABEZA, TORSO, TORSO], /partes\.2\.id: parte repetida: torso/],
		['sin torso', [CABEZA], /falta una parte vital torso/],
		['una cabeza que no es vital', [{ ...CABEZA, vital: undefined, muerte: undefined }, TORSO], /falta una parte vital head/],
		['una parte vital sin la causa de la muerte', [CABEZA, { ...TORSO, muerte: undefined }], /partes\.1\.muerte: una parte vital pide muerte/],
		['una resistencia de más de 1', [CABEZA, { ...TORSO, resistencia: 1.2 }], /partes\.1\.resistencia/],
		['un tamaño de 0', [CABEZA, { ...TORSO, tamaño: 0 }], /partes\.1\.tamaño/],
		['un impedimento desconocido', [CABEZA, { ...TORSO, consecuencias: { herida: { impide: ['volar'] } } }], /impedimento desconocido: volar/],
		['una consecuencia que no hace nada', [CABEZA, { ...TORSO, consecuencias: { herida: {} } }], /no hace nada/],
		['una consecuencia que cambia la vida máxima', [CABEZA, { ...TORSO, consecuencias: { herida: { modificadores: [{ stat: 'CON', tipo: 'suma', valor: -1 }] } } }], /no puede cambiar CON/],
	])('%s | no carga', (_, partes, error) => {
		expect(() => cargar(JSON.parse(JSON.stringify(partes)) as unknown[])).toThrow(error);
	});

});

describe('el cuerpo de los actores (PCD-2)', () => {

	test.each([
		['player', 'humanoid'], ['goblin', 'humanoid'], ['skeleton', 'humanoid'], ['villager', 'humanoid'],
		['rabbit', 'quadruped'], ['deer', 'quadruped'], ['boar', 'quadruped'], ['wolf', 'quadruped'], ['bear', 'quadruped'], ['horse', 'quadruped'], ['mule', 'quadruped'],
		['giant_bat', 'simple'], ['fish', 'simple'], ['giant_spider', 'simple'], ['giant_rat', 'simple'],
	])('%s | %s', (id, cuerpo) => {
		expect(Definiciones.obtener(id).cuerpo).toBe(cuerpo);
	});

	test('todo actor del juego tiene un cuerpo', () => {
		expect(Definiciones.todas().filter(({ tipo, cuerpo }) => tipo === Tipo.ACTOR && !cuerpo)).toEqual([]);
	});

	test('un cuerpo que no existe | no carga', () => {
		const archivos = ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'cuerpos.json');

		expect(() => cargarDefiniciones(JSON.parse(JSON.stringify(archivos)))).toThrow(/goblin: cuerpo: no existe el cuerpo: humanoid/);
	});

});

describe('lo que cubre una armadura (PCD-3 y PCD-5)', () => {

	test('hay una ranura para los brazos', () => {
		expect(RANURAS_DE_ARMADURA).toContain('brazos');
		expect(Definiciones.obtener('leather_bracers').armaduraComp.ranura).toBe('brazos');
	});

	test.each([
		['leather_armor', ['torso', 'left_arm', 'right_arm']], ['chain_mail', ['torso', 'left_arm', 'right_arm']], ['leather_trousers', ['left_leg', 'right_leg']],
	])('%s | cubre %j', (id, cubre) => {
		expect(Definiciones.obtener(id).armaduraComp.cubre).toEqual(cubre);
	});

	test('un cubre con una parte del humanoide | carga; con una que no existe, no', () => {
		expect(cargar([CABEZA, TORSO], { 'items.json': [armadura(['torso'])] }).definiciones).toHaveLength(1);
		expect(() => cargar([CABEZA, TORSO], { 'items.json': [armadura(['tail'])] })).toThrow(/cota: armaduraComp\.cubre\.0: no existe la parte del cuerpo: tail/);
	});

});
