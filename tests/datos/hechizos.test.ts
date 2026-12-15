import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { RegistroDeHechizos } from '../../src/entidades/magia/RegistroDeHechizos';
import { RegistroDeSkills } from '../../src/entidades/skills/RegistroDeSkills';
import Definiciones from '../../src/entidades/Definiciones';

/** Los datos de las escuelas, los hechizos y los pergaminos (spec `specs/archivo/mana-y-hechizos.md`, puntos 2 y 4). */

const ESCUELAS = [
	{ id: 'elementos', nombre: 'elements', descripcion: 'Fuego.', aplica: 'hechizo', porNivel: [{ stat: 'lanzarHechizos', valor: 10 }] },
	{ id: 'arcos', nombre: 'bows', descripcion: 'Arcos.', aplica: 'ataque', porNivel: [{ stat: 'punteria', valor: 1 }] },
];

const EFECTOS = [
	{ id: 'quemado', nombre: 'burning', descripcion: 'Arde.', perjudicial: true, duracion: 3, periodico: { cada: 1, daño: 2 } },
	{ id: 'luz_magica', nombre: 'magic light', descripcion: 'Brilla.', duracion: 600, luz: { radio: 4 } },
];

const TERRENOS = [
	{
		id: 'piso_tierra', tipo: 'TERRENO', nombreComp: { nombre: 'dirt' }, renderComp: { simbolo: '.', colorSimbolo: '#fff' }, flags: ['PISO'],
	},
	{
		id: 'pared_tierra', tipo: 'TERRENO', nombreComp: { nombre: 'dirt wall' }, renderComp: { simbolo: '#', colorSimbolo: '#fff' }, flags: ['INTRANSITABLE', 'OPACO'],
	},
];

function hechizo(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'dardo',
		nombre: 'fire dart',
		descripcion: 'A dart of fire.',
		escuela: 'elementos',
		costo: 5,
		dificultad: 15,
		objetivo: 'actor',
		alcance: 8,
		hace: { daño: { min: 4, max: 9 } },
		contragolpe: { daño: { min: 2, max: 5 } },
		...extra,
	};
}

function pergamino(hechizoId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'pergamino_dardo',
		tipo: 'ITEM',
		nombreComp: { nombre: 'scroll of fire dart' },
		renderComp: { simbolo: '?', colorSimbolo: '#fff' },
		peso: 0.05,
		apilable: true,
		pergaminoComp: { hechizo: hechizoId },
		...extra,
	};
}

function cargar({ hechizos = [hechizo()] as unknown[], items = [] as unknown[], efectos = EFECTOS as unknown[] } = {}) {
	return cargarDefiniciones([
		{ ruta: 'skills.json', datos: ESCUELAS },
		{ ruta: 'efectos.json', datos: efectos },
		{ ruta: 'terrenos.json', datos: TERRENOS },
		{ ruta: 'items.json', datos: items },
		{ ruta: 'hechizos.json', datos: hechizos },
	]);
}

function errorAlCargar(opciones: Parameters<typeof cargar>[0]): string {
	try {
		cargar(opciones);
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('se esperaba un error al cargar');
}

describe('los hechizos (HEZD-2 a HEZD-4)', () => {

	test('un hechizo válido | carga, con el tiempo opcional', () => {
		const { hechizos } = cargar({ hechizos: [hechizo(), hechizo({ id: 'luz', objetivo: 'propio', alcance: undefined, tiempo: 2, hace: { aplica: ['luz_magica'] } })] });

		expect(hechizos.map(({ id }) => id)).toEqual(['dardo', 'luz']);
		expect(hechizos[1].tiempo).toBe(2);
	});

	test('un área con radio y una transformación de terrenos | carga', () => {
		const { hechizos } = cargar({
			hechizos: [hechizo({ objetivo: 'area', radio: 1, hace: { daño: { min: 1, max: 2 }, transforma: [{ de: 'pared_tierra', a: 'piso_tierra' }], incendia: true } })],
		});

		expect(hechizos[0].radio).toBe(1);
	});

	test.each([
		['una escuela que no es de hechizos', { escuela: 'arcos' }, 'escuela: no es una escuela: arcos'],
		['una escuela que no existe', { escuela: 'nigromancia' }, 'escuela: no es una escuela: nigromancia'],
		['un efecto que no existe', { hace: { aplica: ['peste'] } }, 'hace.aplica.0: no existe el efecto: peste'],
		['un efecto a quitar que no existe', { hace: { quita: ['peste'] } }, 'hace.quita.0: no existe el efecto: peste'],
		['un efecto del contragolpe que no existe', { contragolpe: { aplica: ['peste'] } }, 'contragolpe.aplica.0: no existe el efecto: peste'],
		['un terreno que no existe', { hace: { transforma: [{ de: 'pared_tierra', a: 'lava' }] } }, 'hace.transforma.0.a: no existe el terreno: lava'],
		['un propio con alcance', { objetivo: 'propio', alcance: 3 }, 'alcance'],
		['un actor sin alcance', { alcance: undefined }, 'alcance'],
		['un área sin radio', { objetivo: 'area' }, 'radio'],
		['un radio fuera de un área', { radio: 2 }, 'radio'],
		['un radio de 4', { objetivo: 'area', radio: 4 }, 'radio'],
		['un hace vacío', { hace: {} }, 'hace'],
		['un contragolpe vacío', { contragolpe: {} }, 'contragolpe'],
		['un costo negativo', { costo: -1 }, 'costo'],
		['una dificultad de 120', { dificultad: 120 }, 'dificultad'],
		['un tiempo de 0', { tiempo: 0 }, 'tiempo'],
		['un objetivo desconocido', { objetivo: 'cono' }, 'objetivo'],
	])('%s | no carga, y el error nombra el archivo, el id y el campo', (_, extra, mensaje) => {
		expect(errorAlCargar({ hechizos: [hechizo(extra)] })).toContain(`hechizos.json: dardo: ${ mensaje }`);
	});

	test('un id repetido | no carga', () => {
		expect(errorAlCargar({ hechizos: [hechizo(), hechizo()] })).toContain('dardo: id repetido');
	});

});

describe('un efecto con luz (HEZD-5)', () => {

	test('un radio de 0 o de 11 | no carga', () => {
		const sinLuz = { ...EFECTOS[1], luz: { radio: 0 } };
		const demasiada = { ...EFECTOS[1], luz: { radio: 11 } };

		expect(errorAlCargar({ efectos: [EFECTOS[0], sinLuz] })).toContain('efectos.json: luz_magica: luz.radio');
		expect(errorAlCargar({ efectos: [EFECTOS[0], demasiada] })).toContain('efectos.json: luz_magica: luz.radio');
	});

});

describe('los pergaminos (PERG-1)', () => {

	test('un pergamino con un hechizo que existe | carga', () => {
		const { definiciones } = cargar({ items: [pergamino('dardo')] });

		expect(definiciones.find(({ id }) => id === 'pergamino_dardo')).toMatchObject({ pergaminoComp: { hechizo: 'dardo' } });
	});

	test('un pergamino con un hechizo que no existe | no carga', () => {
		expect(errorAlCargar({ items: [pergamino('bola_de_fuego')] })).toContain('items.json: pergamino_dardo: pergaminoComp.hechizo: no existe el hechizo: bola_de_fuego');
	});

	test('un pergamino que no es apilable o que se usa | no carga', () => {
		expect(errorAlCargar({ items: [pergamino('dardo', { apilable: undefined })] })).toContain('items.json: pergamino_dardo: apilable');
		expect(errorAlCargar({ items: [pergamino('dardo', { usoComp: { verbo: 'usar', curacion: 1 } })] })).toContain('items.json: pergamino_dardo: pergaminoComp');
	});

});

describe('los datos del juego', () => {

	test('hay cinco escuelas y cada hechizo es de una', () => {
		const escuelas = RegistroDeSkills.todas().filter(({ aplica }) => aplica === 'hechizo').map(({ id }) => id);

		expect(escuelas).toEqual(['elementos', 'vida', 'mente', 'tierra', 'sombra']);
		RegistroDeHechizos.todos().forEach((datos) => expect(escuelas).toContain(datos.escuela));
	});

	test('los hechizos del contenido (PERG-3, CNH-1, BMC-2; el velo de sombras, SIGC-5 de `specs/archivo/sigilo.md`) | los dieciocho con su pergamino y los cinco de los santuarios sin pergamino', () => {
		const ids = RegistroDeHechizos.todos().map(({ id }) => id);
		const deLosSantuarios = ['bola_de_fuego', 'renovacion', 'onda_mental', 'terremoto', 'plaga'];

		expect(ids).toEqual([
			'luz', 'chispa', 'dardo_de_fuego', 'rafaga_de_escarcha', 'curar_heridas', 'purificar', 'ojos_de_gato', 'aturdir', 'piel_de_piedra',
			'moldear_tierra', 'temblor', 'debilitar', 'velo_de_sombras', 'toque_marchito',
			// Los de las barreras mágicas (BMS-3, BMA-5 y BMC-1 de `specs/archivo/barreras-magicas.md`).
			'calor_interior', 'respirar_bajo_el_agua', 'romper_sello', 'moldear_piedra',
			...deLosSantuarios,
		]);
		const pergaminos = Definiciones.todas().filter((definicion) => definicion.pergaminoComp).map((definicion) => definicion.pergaminoComp.hechizo);
		expect(new Set(pergaminos)).toEqual(new Set(ids.filter((id) => !deLosSantuarios.includes(id))));
	});

});
