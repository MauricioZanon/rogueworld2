import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { IDS_SKILLS } from '../../src/entidades/skills/RegistroDeSkills';
import { Skills } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';

/** Los datos de las cerraduras y las barreras (spec `specs/archivo/20-cerraduras-y-barreras.md`, punto 1). */

function terreno(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id,
		tipo: 'TERRENO',
		nombreComp: { nombre: id },
		renderComp: { simbolo: '+', colorSimbolo: '#fff' },
		flags: ['INTRANSITABLE', 'OPACO'],
		...extra,
	};
}

const PISO = terreno('floor', { flags: ['PISO'] });
const ABIERTA = terreno('abierta', { flags: [], cerrar: 'cerrada' });
const CERRADA = terreno('cerrada', { abrir: 'abierta' });
const LLAVE = { id: 'llave', tipo: 'ITEM', nombreComp: { nombre: 'key' }, renderComp: { simbolo: '-', colorSimbolo: '#fff' }, peso: 0.1 };

function conLlave(cerradura: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return terreno('con_llave', { cerradura: { llave: 'llave', dificultad: 20, queda: 'cerrada', ...cerradura }, ...extra });
}

function palanca(mecanismo: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'palanca',
		tipo: 'FEATURE',
		nombreComp: { nombre: 'lever' },
		renderComp: { simbolo: '/', colorSimbolo: '#fff' },
		mecanismo: { accion: 'Pull the lever', alterna: [{ de: 'cerrada', a: 'abierta' }], radio: 5, queda: 'palanca', ...mecanismo },
	};
}

function cargar({ terrenos = [] as unknown[], features = [] as unknown[] } = {}) {
	return cargarDefiniciones([
		{ ruta: 'terrenos.json', datos: [PISO, ABIERTA, CERRADA, ...terrenos] },
		{ ruta: 'features.json', datos: features },
		{ ruta: 'items.json', datos: [LLAVE] },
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

describe('cerraduras, trancas y romper (BARD-1, BARD-2, BARD-4)', () => {

	test('una puerta con llave, una que se cierra con llave, una trabada y una que se rompe | cargan', () => {
		const { definiciones } = cargar({
			terrenos: [
				conLlave(),
				terreno('cerrable', { abrir: 'abierta', cerrarConLlave: 'con_llave' }),
				terreno('trabada', { tranca: { lado: 'norte', queda: 'cerrada' } }),
				terreno('rompible', { abrir: 'abierta', romper: { tiempo: 60, queda: 'floor' } }),
			],
		});

		expect(definiciones.map(({ id }) => id)).toEqual(expect.arrayContaining(['con_llave', 'cerrable', 'trabada', 'rompible']));
	});

	test.each([
		['con abrir', conLlave({}, { abrir: 'abierta' }), 'terrenos.json: con_llave: abrir: una puerta con cerradura se abre con la llave'],
		['con una llave que no es un item', conLlave({ llave: 'floor' }), 'terrenos.json: con_llave: cerradura.llave: floor no es un item'],
		['con una llave que no existe', conLlave({ llave: 'lockpick' }), 'terrenos.json: con_llave: cerradura.llave: no es una entidad existente: lockpick'],
		['con un queda que no es una puerta cerrada', conLlave({ queda: 'floor' }), 'terrenos.json: con_llave: cerradura.queda: floor no es una puerta cerrada'],
		['con una dificultad de más de 100', conLlave({ dificultad: 120 }), 'terrenos.json: con_llave: cerradura.dificultad'],
		['con cerradura y tranca', conLlave({}, { tranca: { lado: 'sur', queda: 'cerrada' } }), 'terrenos.json: con_llave: tranca: una puerta no puede tener cerradura y tranca'],
	])('una puerta con llave %s | no carga', (_, definicion, mensaje) => {
		expect(errorAlCargar({ terrenos: [definicion] })).toContain(mensaje);
	});

	test('cerrarConLlave con un terreno sin cerradura | no carga', () => {
		const cerrable = terreno('cerrable', { abrir: 'abierta', cerrarConLlave: 'cerrada' });

		expect(errorAlCargar({ terrenos: [cerrable] })).toContain('terrenos.json: cerrable: cerrarConLlave: cerrada no tiene cerradura');
	});

	test('una tranca con un lado desconocido | no carga', () => {
		const trabada = terreno('trabada', { tranca: { lado: 'arriba', queda: 'cerrada' } });

		expect(errorAlCargar({ terrenos: [trabada] })).toContain('terrenos.json: trabada: tranca.lado: lado desconocido: arriba');
	});

	test('una trabada con abrir, o un romper que queda en algo que no existe | no carga', () => {
		const trabada = terreno('trabada', { abrir: 'abierta', tranca: { lado: 'norte', queda: 'cerrada' } });
		const rompible = terreno('rompible', { romper: { tiempo: 60, queda: 'astillas' } });

		const error = errorAlCargar({ terrenos: [trabada, rompible] });

		expect(error).toContain('terrenos.json: trabada: abrir: una puerta trabada se destraba antes de abrirla');
		expect(error).toContain('terrenos.json: rompible: romper.queda: no es una entidad existente: astillas');
	});

});

describe('mecanismos (BARD-3, BARD-4)', () => {

	test('una palanca que alterna terrenos | carga', () => {
		const { definiciones } = cargar({ features: [palanca()] });

		expect(definiciones.find(({ id }) => id === 'palanca')).toMatchObject({ mecanismo: { radio: 5 } });
	});

	test('una palanca sin nada que alternar | no carga', () => {
		expect(errorAlCargar({ features: [palanca({ alterna: [] })] })).toContain('features.json: palanca: mecanismo.alterna: tiene que alternar al menos un terreno');
	});

	test('una palanca que queda en un terreno, o que alterna algo que no es un terreno | no carga', () => {
		const error = errorAlCargar({ features: [palanca({ queda: 'cerrada', alterna: [{ de: 'llave', a: 'abierta' }] })] });

		expect(error).toContain('features.json: palanca: mecanismo.queda: cerrada no es un feature');
		expect(error).toContain('features.json: palanca: mecanismo.alterna.0.de: llave no es un terreno');
	});

});

describe('el stat y la skill de forzar cerraduras (BARD-6)', () => {

	test('con DEX 10, forzarCerraduras es 50', () => {
		expect(Stats.valor(EntidadFactory.crearEntidad('player'), 'forzarCerraduras')).toBe(50);
	});

	test('con DEX 14 y cerrajería 2, es 90', () => {
		const jugador = EntidadFactory.crearEntidad('player');
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'DEX', tipo: 'suma', valor: 4 });
		Skills.practicar(jugador, IDS_SKILLS.cerrajeria, experienciaParaNivel(2) * 100 / Stats.valor(jugador, 'aprendizaje'));

		expect(Skills.nivel(jugador, IDS_SKILLS.cerrajeria)).toBe(2);
		expect(Stats.valor(jugador, 'forzarCerraduras')).toBe(90);
	});

});

describe('los datos del juego (BARI-5)', () => {

	test('cargan con las puertas con llave, trabadas y rotas, el derrumbe, el zarzal, los rastrillos y las palancas', () => {
		const { definiciones } = cargarDefiniciones(ARCHIVOS_DE_DATOS);
		const ids = definiciones.map(({ id }) => id);

		expect(ids).toEqual(expect.arrayContaining([
			'locked_mausoleum_door', 'closed_mausoleum_door', 'open_mausoleum_door',
			'barred_door_north', 'barred_door_south', 'barred_door_east', 'barred_door_west', 'broken_door',
			'rubble', 'brambles', 'portcullis', 'raised_portcullis', 'lever_up', 'lever_down',
			'mausoleum_key', 'lockpick', 'crowbar',
		]));
		expect(Definiciones.obtener('locked_mausoleum_door').cerradura).toEqual({
			llave: 'mausoleum_key', dificultad: 20, queda: 'closed_mausoleum_door', rota: 'closed_door',
		});
		expect(Definiciones.obtener('barred_door_east').tranca).toEqual({ lado: 'este', queda: 'closed_door', devuelve: 'door_bar' });
		expect(Definiciones.obtener('closed_door').romper).toEqual({ tiempo: 60, queda: 'broken_door' });
	});

	test('los no muertos rompen puertas y no las abren', () => {
		const zombi = Definiciones.obtener('zombie');

		expect(zombi.flags.has('ROMPE_PUERTAS')).toBe(true);
		expect(zombi.flags.has('ABRE_PUERTAS')).toBe(false);
	});

});
