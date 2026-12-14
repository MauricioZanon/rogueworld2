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

/** Los datos de las barreras mágicas (spec `specs/archivo/barreras-magicas.md`, puntos 1 a 4). */

const NUEVOS = ['respirar_bajo_el_agua', 'calor_interior', 'romper_sello', 'moldear_piedra'];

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

		const nadador = EntidadFactory.crearEntidad('jugador', { traits: ['nadador'] });
		['puerta_sellada', 'rastrillo_sellado', 'roca_viva'].forEach((id) => {
			expect([id, puedePisar(nadador, Definiciones.obtener(id))]).toEqual([id, false]);
		});
	});

	test.each([
		['puerta_sellada', 'sealed door', 'A magic seal holds the door shut.', true],
		['rastrillo_sellado', 'sealed portcullis', 'A magic seal holds the portcullis down.', false],
		// Desde el punto 38, el pico rúnico la cava (MAGI-4 de `specs/archivo/contenido-magico.md`).
		['roca_viva', 'living rock', 'This rock is too hard for any ordinary tool.', true],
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
		expect(terreno.recoleccion?.herramienta).toEqual(id === 'roca_viva' ? { cualidad: 'CAVAR', nivel: 3 } : undefined);
	});

	test('romper sello y moldear piedra | transforman las barreras; hechizosQueAbren los encuentra', () => {
		expect(RegistroDeHechizos.obtener('romper_sello')).toMatchObject({
			nombre: 'break seal', escuela: 'mente', nivel: 1, objetivo: 'tile', alcance: 1,
			hace: { transforma: [{ de: 'puerta_sellada', a: 'puerta_cerrada' }, { de: 'rastrillo_sellado', a: 'rastrillo_cerrado' }] },
		});
		expect(RegistroDeHechizos.obtener('moldear_piedra')).toMatchObject({
			nombre: 'shape stone', escuela: 'tierra', nivel: 2, objetivo: 'tile', alcance: 1,
			hace: { transforma: [{ de: 'roca_viva', a: 'piso_piedra' }, { de: 'pared_piedra', a: 'piso_piedra' }] },
		});
		expect(hechizosQueAbren(Definiciones.obtener('puerta_sellada')).map(({ id }) => id)).toEqual(['romper_sello']);
		expect(hechizosQueAbren(Definiciones.obtener('rastrillo_sellado')).map(({ id }) => id)).toEqual(['romper_sello']);
		expect(hechizosQueAbren(Definiciones.obtener('roca_viva')).map(({ id }) => id)).toEqual(['moldear_piedra']);
		expect(hechizosQueAbren(Definiciones.obtener('pared_ladrillo'))).toEqual([]);
	});

	test('la palanca solo alterna los rastrillos sin sello (BMS-5)', () => {
		const deLaPalanca = ['palanca_arriba', 'palanca_abajo'].flatMap((id) => Definiciones.obtener(id).mecanismo.alterna.map(({ de }) => de));
		expect(deLaPalanca).not.toContain('rastrillo_sellado');
	});

});

describe('bajo el agua (BMA-1 a BMA-5)', () => {

	test('ahogo y respirar bajo el agua', () => {
		expect(Efectos.obtener('ahogo')).toMatchObject({ nombre: 'drowning', perjudicial: true, duracion: 4, periodico: { cada: 10, daño: 8 } });
		expect(Efectos.obtener('respirar_agua')).toMatchObject({ nombre: 'water breathing', duracion: 600 });
		expect(Efectos.obtener('respirar_agua').perjudicial).toBeFalsy();
	});

	test('el pasaje inundado | agua, cuesta 3, se pasa nadando o respirando bajo el agua, y ahoga', () => {
		const terreno = Definiciones.obtener('agua_sumergida');

		expect(terreno.nombreComp.nombre).toBe('flooded passage');
		expect([...terreno.flags].sort()).toEqual(['AGUA', 'INTRANSITABLE']);
		expect(terreno.costoMovimiento).toBe(3);
		expect(terreno.paso).toEqual({ con: [{ flag: 'NADA' }, { efecto: 'respirar_agua' }], motivo: 'You can\'t swim.' });
		expect(terreno.peligro).toEqual({
			efecto: 'ahogo', salvo: [{ efecto: 'respirar_agua' }], aviso: 'There\'s no air down there: you\'ll have to hold your breath.',
		});
	});

	test('el agua profunda también deja pasar con respirar bajo el agua', () => {
		expect(Definiciones.obtener('agua_profunda').paso.con).toEqual([{ flag: 'NADA' }, { efecto: 'respirar_agua' }]);
	});

	test('el hechizo y la poción aplican respirar bajo el agua', () => {
		expect(RegistroDeHechizos.obtener('respirar_bajo_el_agua')).toMatchObject({
			nombre: 'water breathing', escuela: 'vida', objetivo: 'propio', hace: { aplica: ['respirar_agua'] },
		});
		expect(Definiciones.obtener('pocion_respirar_agua')).toMatchObject({
			nombreComp: { nombre: 'water-breathing potion' }, usoComp: { verbo: 'beber', efectos: ['respirar_agua'] },
		});
	});

});

describe('el pantano maldito (BMP-1 a BMP-5)', () => {

	test('la fiebre del pantano se vuelve podredumbre', () => {
		expect(Efectos.obtener('fiebre_del_pantano')).toMatchObject({
			nombre: 'marsh-sick', perjudicial: true, duracion: 21600, alVencer: 'podredumbre',
		});
		expect(Efectos.obtener('podredumbre')).toMatchObject({
			nombre: 'rotting', perjudicial: true, periodico: { cada: 90, daño: 1 }, modificadores: [{ stat: 'CON', tipo: 'suma', valor: -2 }],
		});
		expect(Efectos.obtener('podredumbre').duracion).toBeUndefined();
	});

	test('el barro maldito | contagia la fiebre, salvo a quien ya está enfermo', () => {
		const terreno = Definiciones.obtener('barro_maldito');

		expect(terreno.nombreComp.nombre).toBe('cursed mire');
		expect(terreno.flags.has('PISO')).toBe(true);
		expect(terreno.costoMovimiento).toBe(2);
		expect(terreno.peligro).toEqual({
			efecto: 'fiebre_del_pantano',
			salvo: [{ efecto: 'fiebre_del_pantano' }, { efecto: 'podredumbre' }],
			aviso: 'The cursed mire will make you sick.',
		});
	});

	test('purificar cura las dos; el tónico amargo vuelve la podredumbre a fiebre', () => {
		expect(RegistroDeHechizos.obtener('purificar').hace.quita).toEqual(expect.arrayContaining(['fiebre_del_pantano', 'podredumbre']));
		expect(Definiciones.obtener('tonico_amargo')).toMatchObject({
			nombreComp: { nombre: 'bitter tonic' }, usoComp: { verbo: 'beber', quitaEfectos: ['podredumbre'], efectos: ['fiebre_del_pantano'] },
		});
	});

});

describe('calor interior y dónde se aprenden (BMC-1 a BMC-4)', () => {

	test('calor interior | una hora de +10 de abrigo', () => {
		expect(Efectos.obtener('calor_interior')).toMatchObject({
			nombre: 'inner warmth', duracion: 3600, modificadores: [{ stat: 'abrigo', tipo: 'suma', valor: 10 }],
		});
		expect(RegistroDeHechizos.obtener('calor_interior')).toMatchObject({
			nombre: 'inner warmth', escuela: 'elementos', objetivo: 'propio', hace: { aplica: ['calor_interior'] },
		});
	});

	test.each(NUEVOS)('%s | tiene su pergamino', (id) => {
		expect(Definiciones.obtener(`pergamino_${ id }`).pergaminoComp).toEqual({ hechizo: id });
	});

	test('los grimorios y los maestros', () => {
		expect(Definiciones.obtener('grimorio_elementos').lecturaComp.hechizos).toContain('calor_interior');
		expect(Definiciones.obtener('grimorio_mente').lecturaComp.hechizos).toContain('romper_sello');
		expect(Definiciones.obtener('grimorio_tierra').lecturaComp.hechizos).toContain('moldear_piedra');
		const curandero = Definiciones.obtener('curandero');
		expect(curandero.maestro.hechizos).toContain('respirar_bajo_el_agua');
		expect(curandero.inventarioComp.inicial.filter((item) => item === 'tonico_amargo')).toHaveLength(2);
		expect(Definiciones.obtener('ermitano').maestro.hechizos).toContain('calor_interior');
	});

	test('el botín | nada nuevo en el nivel 1; en el 4, todo puede salir', () => {
		const ids = (nivel: number): Set<string> => {
			RNG.setSemilla(`botin ${ nivel }`);
			const vistos = new Set<string>();
			for (let i = 0; i < 400; i++) botin(nivel, 3).forEach(({ id }) => vistos.add(id));
			return vistos;
		};
		const nuevos = [...NUEVOS.map((id) => `pergamino_${ id }`), 'pocion_respirar_agua', 'tonico_amargo'];
		const uno = ids(1);
		const dos = ids(2);
		const cuatro = ids(4);

		nuevos.forEach((id) => expect([id, uno.has(id)]).toEqual([id, false]));
		['pergamino_romper_sello', 'pocion_respirar_agua', 'tonico_amargo'].forEach((id) => expect([id, dos.has(id)]).toEqual([id, true]));
		expect(dos.has('pergamino_moldear_piedra')).toBe(false);
		nuevos.forEach((id) => expect([id, cuatro.has(id as IdEntidad)]).toEqual([id, true]));
	});

});
