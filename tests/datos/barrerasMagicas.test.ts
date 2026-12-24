import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import { hechizosQueAbren } from '../../src/entidades/magia/barreras';
import { RegistroDeHechizos } from '../../src/entidades/magia/RegistroDeHechizos';
import { puedePisar } from '../../src/entidades/transitabilidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { botin } from '../../src/mapa/locaciones/botin';
import { IdEntidad } from '../../src/types/types';
import RNG from '../../src/utils/RNG/RNG';

/** Los datos de las barreras mágicas (spec `specs/archivo/37-barreras-magicas.md`, puntos 1 a 4). */

const NUEVOS = ['water_breathing', 'inner_warmth', 'break_seal', 'shape_stone'];

describe('barreras que solo abre la magia (BMS-1 a BMS-4)', () => {

	test('un terreno con paso sin condiciones | carga, y nadie lo pisa (tampoco con NADA)', () => {
		const { definiciones } = cargarDefiniciones([{
			ruta: 'terrenos.json',
			datos: [{
				id: 'sello', tipo: 'TERRENO', nombreComp: { nombre: 'seal' }, renderComp: { simbolo: '+', colorSimbolo: '#ffffff' },
				flags: ['INTRANSITABLE'], paso: { motivo: 'Sealed.' },
			}],
		}]);
		expect(definiciones[0]).toMatchObject({ paso: { motivo: 'Sealed.' } });

		const nadador = EntidadFactory.crearEntidad('player', { traits: ['swimmer'] });
		['sealed_door', 'sealed_portcullis', 'living_rock'].forEach((id) => {
			expect([id, puedePisar(nadador, Definiciones.obtener(id))]).toEqual([id, false]);
		});
	});

	test.each([
		['sealed_door', 'sealed door', 'A magic seal holds the door shut.', true],
		['sealed_portcullis', 'sealed portcullis', 'A magic seal holds the portcullis down.', false],
		// Desde el punto 38, el pico rúnico la cava (MAGI-4 de `specs/archivo/38-contenido-magico.md`).
		['living_rock', 'living rock', 'This rock is too hard for any ordinary tool.', true],
	])('%s | intransitable, con su motivo, sin forma de pasar que no sea la magia', (id, nombre, motivo, opaco) => {
		const terreno = Definiciones.obtener(id);

		expect(terreno.nombreComp.nombre).toBe(nombre);
		expect(terreno.flags.has('INTRANSITABLE')).toBe(true);
		expect(terreno.flags.has('OPACO')).toBe(opaco);
		expect(terreno.paso).toEqual({ motivo });
		expect([terreno.abrir, terreno.romper, terreno.cerradura, terreno.desarmar, terreno.tranca]).toEqual(
			[undefined, undefined, undefined, undefined, undefined]
		);
		// Solo la roca viva se cava, y solo con una herramienta rara (CAVAR 3: el pico rúnico).
		expect(terreno.recoleccion?.herramienta).toEqual(id === 'living_rock' ? { cualidad: 'CAVAR', nivel: 3 } : undefined);
	});

	test('romper sello y moldear piedra | transforman las barreras; hechizosQueAbren los encuentra', () => {
		expect(RegistroDeHechizos.obtener('break_seal')).toMatchObject({
			nombre: 'break seal', escuela: 'mind', nivel: 1, objetivo: 'tile', alcance: 1,
			hace: { transforma: [{ de: 'sealed_door', a: 'closed_door' }, { de: 'sealed_portcullis', a: 'portcullis' }] },
		});
		expect(RegistroDeHechizos.obtener('shape_stone')).toMatchObject({
			nombre: 'shape stone', escuela: 'earth', nivel: 2, objetivo: 'tile', alcance: 1,
			hace: { transforma: [{ de: 'living_rock', a: 'stone_floor' }, { de: 'stone_wall', a: 'stone_floor' }] },
		});
		expect(hechizosQueAbren(Definiciones.obtener('sealed_door')).map(({ id }) => id)).toEqual(['break_seal']);
		expect(hechizosQueAbren(Definiciones.obtener('sealed_portcullis')).map(({ id }) => id)).toEqual(['break_seal']);
		expect(hechizosQueAbren(Definiciones.obtener('living_rock')).map(({ id }) => id)).toEqual(['shape_stone']);
		expect(hechizosQueAbren(Definiciones.obtener('brick_wall'))).toEqual([]);
	});

	test('la palanca solo alterna los rastrillos sin sello (BMS-5)', () => {
		const deLaPalanca = ['lever_up', 'lever_down'].flatMap((id) => Definiciones.obtener(id).mecanismo.alterna.map(({ de }) => de));
		expect(deLaPalanca).not.toContain('sealed_portcullis');
	});

});

describe('bajo el agua (BMA-1 a BMA-5)', () => {

	test('ahogo y respirar bajo el agua', () => {
		expect(Efectos.obtener('drowning')).toMatchObject({ nombre: 'drowning', perjudicial: true, duracion: 4, periodico: { cada: 10, daño: 8 } });
		expect(Efectos.obtener('water_breathing')).toMatchObject({ nombre: 'water breathing', duracion: 600 });
		expect(Efectos.obtener('water_breathing').perjudicial).toBeFalsy();
	});

	test('el pasaje inundado | agua, cuesta 3, se pasa nadando o respirando bajo el agua, y ahoga', () => {
		const terreno = Definiciones.obtener('flooded_passage');

		expect(terreno.nombreComp.nombre).toBe('flooded passage');
		expect([...terreno.flags].sort()).toEqual(['AGUA', 'INTRANSITABLE']);
		expect(terreno.costoMovimiento).toBe(3);
		expect(terreno.paso).toEqual({ con: [{ flag: 'NADA' }, { efecto: 'water_breathing' }, { flag: 'JUGADOR' }], motivo: 'You can\'t swim.' });
		expect(terreno.peligro).toEqual({
			efecto: 'drowning', salvo: [{ efecto: 'water_breathing' }], aviso: 'There\'s no air down there: you\'ll have to hold your breath.',
		});
	});

	test('el agua profunda también deja pasar con respirar bajo el agua', () => {
		expect(Definiciones.obtener('deep_water').paso.con).toEqual([{ flag: 'NADA' }, { efecto: 'water_breathing' }, { flag: 'JUGADOR' }]);
	});

	test('el hechizo y la poción aplican respirar bajo el agua', () => {
		expect(RegistroDeHechizos.obtener('water_breathing')).toMatchObject({
			nombre: 'water breathing', escuela: 'life', objetivo: 'propio', hace: { aplica: ['water_breathing'] },
		});
		expect(Definiciones.obtener('water_breathing_potion')).toMatchObject({
			nombreComp: { nombre: 'water-breathing potion' }, usoComp: { verbo: 'beber', efectos: ['water_breathing'] },
		});
	});

});

describe('el pantano maldito (BMP-1 a BMP-5)', () => {

	test('la fiebre del pantano se vuelve podredumbre', () => {
		expect(Efectos.obtener('marsh_sick')).toMatchObject({
			nombre: 'marsh-sick', perjudicial: true, duracion: 21600, alVencer: 'rotting',
		});
		expect(Efectos.obtener('rotting')).toMatchObject({
			nombre: 'rotting', perjudicial: true, periodico: { cada: 90, daño: 1 }, modificadores: [{ stat: 'CON', tipo: 'suma', valor: -2 }],
		});
		expect(Efectos.obtener('rotting').duracion).toBeUndefined();
	});

	test('el barro maldito | contagia la fiebre, salvo a quien ya está enfermo', () => {
		const terreno = Definiciones.obtener('cursed_mire');

		expect(terreno.nombreComp.nombre).toBe('cursed mire');
		expect(terreno.flags.has('PISO')).toBe(true);
		expect(terreno.costoMovimiento).toBe(2);
		expect(terreno.peligro).toEqual({
			efecto: 'marsh_sick',
			salvo: [{ flag: 'DEL_PANTANO' }, { efecto: 'marsh_sick' }, { efecto: 'rotting' }],
			aviso: 'The cursed mire will make you sick.',
		});
	});

	test('purificar cura las dos; el tónico amargo vuelve la podredumbre a fiebre', () => {
		expect(RegistroDeHechizos.obtener('cleanse').hace.quita).toEqual(expect.arrayContaining(['marsh_sick', 'rotting']));
		expect(Definiciones.obtener('bitter_tonic')).toMatchObject({
			nombreComp: { nombre: 'bitter tonic' }, usoComp: { verbo: 'beber', quitaEfectos: ['rotting'], efectos: ['marsh_sick'] },
		});
	});

});

describe('calor interior y dónde se aprenden (BMC-1 a BMC-4)', () => {

	test('calor interior | una hora de +10 de abrigo', () => {
		expect(Efectos.obtener('inner_warmth')).toMatchObject({
			nombre: 'inner warmth', duracion: 3600, modificadores: [{ stat: 'abrigo', tipo: 'suma', valor: 10 }],
		});
		expect(RegistroDeHechizos.obtener('inner_warmth')).toMatchObject({
			nombre: 'inner warmth', escuela: 'elements', objetivo: 'propio', hace: { aplica: ['inner_warmth'] },
		});
	});

	test.each(NUEVOS)('%s | tiene su pergamino', (id) => {
		expect(Definiciones.obtener(`scroll_of_${ id }`).pergaminoComp).toEqual({ hechizo: id });
	});

	test('los grimorios y los maestros', () => {
		expect(Definiciones.obtener('tome_of_the_elements').lecturaComp.hechizos).toContain('inner_warmth');
		expect(Definiciones.obtener('book_of_the_mind').lecturaComp.hechizos).toContain('break_seal');
		expect(Definiciones.obtener('book_of_stone').lecturaComp.hechizos).toContain('shape_stone');
		const curandero = Definiciones.obtener('healer');
		expect(curandero.maestro.hechizos).toContain('water_breathing');
		expect(curandero.inventarioComp.inicial.filter((item) => item === 'bitter_tonic')).toHaveLength(2);
		expect(Definiciones.obtener('hermit').maestro.hechizos).toContain('inner_warmth');
	});

	test('el botín | nada nuevo en el nivel 1; en el 4, todo puede salir', () => {
		const ids = (nivel: number): Set<string> => {
			RNG.setSemilla(`botin ${ nivel }`);
			const vistos = new Set<string>();
			for (let i = 0; i < 400; i++) botin('general', nivel, 3).forEach(({ id }) => vistos.add(id));
			return vistos;
		};
		const nuevos = [...NUEVOS.map((id) => `scroll_of_${ id }`), 'water_breathing_potion', 'bitter_tonic'];
		const uno = ids(1);
		const dos = ids(2);
		const cuatro = ids(4);

		nuevos.forEach((id) => expect([id, uno.has(id)]).toEqual([id, false]));
		['scroll_of_break_seal', 'water_breathing_potion', 'bitter_tonic'].forEach((id) => expect([id, dos.has(id)]).toEqual([id, true]));
		expect(dos.has('scroll_of_shape_stone')).toBe(false);
		nuevos.forEach((id) => expect([id, cuatro.has(id as IdEntidad)]).toEqual([id, true]));
	});

});
