import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeSkills } from '../../src/entidades/skills/RegistroDeSkills';
import { Tipo } from '../../src/entidades/Tipos';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos y el contenido de la construcción (spec `specs/archivo/construccion-y-muebles.md`, puntos 1 y 5). */

const RENDER = { simbolo: 'x', colorSimbolo: '#ffffff' };

function item(campos: Record<string, unknown> = {}): Record<string, unknown> {
	return { id: 'tabla', tipo: 'ITEM', nombreComp: { nombre: 'plank' }, renderComp: RENDER, peso: 1, ...campos };
}

function terreno(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'muro', tipo: 'TERRENO', nombreComp: { nombre: 'wall' }, renderComp: RENDER, flags: ['INTRANSITABLE'], ...campos };
}

function piso(): Record<string, unknown> {
	return { id: 'suelo', tipo: 'TERRENO', nombreComp: { nombre: 'floor' }, renderComp: RENDER, flags: ['PISO'] };
}

function feature(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'mueble', tipo: 'FEATURE', nombreComp: { nombre: 'furniture' }, renderComp: RENDER, ...campos };
}

const DESARMAR = { tiempo: 60, da: [{ id: 'tabla' }] };

function cargar(terrenos: Record<string, unknown>[], features: Record<string, unknown>[] = []): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones([
		{ ruta: 'items.json', datos: [item({ apilable: true })] },
		{ ruta: 'terrenos.json', datos: [piso(), ...terrenos] },
		{ ruta: 'features.json', datos: features },
	]);
}

beforeEach(() => {
	EventManager.reiniciar();
});

describe('desarmar y las camas en los datos (COND-2, COND-3)', () => {

	test('un terreno y una feature que se desarman | cargan', () => {
		expect(() => cargar(
			[terreno({ desarmar: { ...DESARMAR, herramienta: { cualidad: 'MARTILLAR', nivel: 1 }, queda: 'suelo' } })],
			[feature({ desarmar: DESARMAR, cama: { descanso: 1.5 } })],
		)).not.toThrow();
		// Sin `queda`, un terreno con `pisoEquivalente` queda en él.
		expect(() => cargar([terreno({ pisoEquivalente: 'suelo', desarmar: DESARMAR })])).not.toThrow();
	});

	test.each([
		['un desarmar que da un terreno', [terreno({ desarmar: { ...DESARMAR, da: [{ id: 'suelo' }], queda: 'suelo' } })], [], /terrenos\.json: muro: desarmar\.da\.0\.id/],
		['un desarmar que queda en un item', [terreno({ desarmar: { ...DESARMAR, queda: 'tabla' } })], [], /terrenos\.json: muro: desarmar\.queda/],
		['un terreno sin pisoEquivalente ni queda', [terreno({ desarmar: DESARMAR })], [], /terrenos\.json: muro: desarmar\.queda: falta/],
		['una feature que queda en un terreno', [], [feature({ desarmar: { ...DESARMAR, queda: 'suelo' } })], /features\.json: mueble: desarmar\.queda/],
		['una cama con descanso 0', [], [feature({ cama: { descanso: 0 } })], /features\.json: mueble: cama\.descanso/],
		['un desarmar sin tiempo', [], [feature({ desarmar: { da: [] } })], /features\.json: mueble: desarmar\.tiempo/],
	])('%s | no carga y el error lo dice', (_caso, terrenos, features, error) => {
		expect(() => cargar(terrenos, features)).toThrow(error);
	});

	test('más de uno de un item que no se apila | no carga', () => {
		expect(() => cargarDefiniciones([
			{ ruta: 'items.json', datos: [item()] },
			{ ruta: 'features.json', datos: [feature({ desarmar: { tiempo: 10, da: [{ id: 'tabla', cantidad: 2 }] } })] },
		])).toThrow(/mueble: desarmar\.da\.0\.cantidad: tabla no es apilable/);
	});

});

describe('el contenido (CONC-1 a CONC-7)', () => {

	test('la herrería | es una skill de crafteo que acelera sus recetas', () => {
		expect(RegistroDeSkills.obtener('herreria')).toMatchObject({ nombre: 'smithing', aplica: 'crafteo', porNivel: [{ stat: 'ritmoDeCrafteo', valor: 10 }] });
	});

	test('los martillos | martillan; el de hierro, mejor', () => {
		expect(Definiciones.obtener('martillo_piedra').cualidades).toEqual({ MARTILLAR: 1 });
		expect(Definiciones.obtener('martillo').cualidades).toEqual({ MARTILLAR: 2 });
		expect(Definiciones.obtener('lingote_hierro').apilable).toBe(true);
		expect(Definiciones.obtener('clavo').apilable).toBe(true);
	});

	test('la empalizada | es intransitable, opaca, arde y se rompe', () => {
		const empalizada = Definiciones.obtener('empalizada');

		expect(empalizada.tipo).toBe(Tipo.TERRENO);
		expect(empalizada.nombreComp.nombre).toBe('palisade');
		expect([...empalizada.flags]).toEqual(expect.arrayContaining(['INTRANSITABLE', 'OPACO']));
		expect(empalizada.inflamable).toBeDefined();
		expect(empalizada.romper).toBeDefined();
	});

	test('los muebles | la cama descansa, el horno da luz', () => {
		expect(Definiciones.obtener('cama')).toMatchObject({ tipo: Tipo.FEATURE, nombreComp: { nombre: 'straw bed' }, cama: { descanso: 1.5 } });
		expect(Definiciones.obtener('horno').luzComp.radio).toBeGreaterThan(0);
		['banco_trabajo', 'yunque'].forEach((id) => expect(Definiciones.obtener(id).tipo).toBe(Tipo.FEATURE));
	});

	test.each([
		['pared_madera', 'piso_tierra'], ['empalizada', 'piso_tierra'], ['puerta_cerrada', 'piso_tierra'], ['puerta_abierta', 'piso_tierra'],
	])('%s | se desarma y queda en %s', (id, queda) => {
		expect(Definiciones.obtener(id).desarmar.queda).toBe(queda);
	});

	test.each(['cama', 'banco_trabajo', 'horno', 'yunque', 'fogata'])('%s | se desarma y desaparece', (id) => {
		expect(Definiciones.obtener(id).desarmar).toBeDefined();
		expect(Definiciones.obtener(id).desarmar.queda).toBeUndefined();
	});

	test('las puertas con llave o trabadas | no se desarman: serían un atajo', () => {
		['puerta_mausoleo_con_llave', 'puerta_trabada_norte', 'puerta_trabada_sur'].forEach((id) => {
			expect(Definiciones.obtener(id).desarmar).toBeUndefined();
		});
	});

	test('las construcciones | dan un terreno o una feature y se hacen con carpintería', () => {
		[['empalizada', 'construccion'], ['pared_madera', 'construccion'], ['puerta', 'construccion'], ['cama', 'muebles'], ['banco_trabajo', 'muebles']].forEach(([id, categoria]) => {
			const receta = RegistroDeRecetas.obtener(id);
			expect(receta.categoria).toBe(categoria);
			expect(receta.skill).toBe('carpinteria');
			expect([Tipo.TERRENO, Tipo.FEATURE]).toContain(Definiciones.obtener(receta.resultado.id).tipo);
		});
		expect(RegistroDeRecetas.obtener('puerta').resultado.id).toBe('puerta_cerrada');
		expect(RegistroDeRecetas.obtener('pared_madera').herramientas).toEqual([{ cualidad: 'MARTILLAR' }]);
	});

	test('con lo del claro inicial | se hace un martillo de piedra, y con él un muro de madera', () => {
		const materiales = new Set(['piedra', 'rama', 'fibra', 'tronco']);
		['martillo_piedra', 'pared_madera'].forEach((id) => {
			RegistroDeRecetas.obtener(id).componentes.forEach((alternativas) => {
				expect(alternativas.some((alternativa) => materiales.has(alternativa.id))).toBe(true);
			});
		});
		expect(RegistroDeRecetas.obtener('martillo_piedra').herramientas).toBeUndefined();
		expect(Definiciones.obtener('arbol').recoleccion.da.map(({ id }: { id: string }) => id)).toContain('tronco');
	});

	test('del mineral al hacha | lingotes en el horno, el yunque junto al horno, y el martillo y el hacha junto al yunque', () => {
		expect(RegistroDeRecetas.obtener('lingote_hierro')).toMatchObject({ cerca: ['horno'], skill: 'herreria', componentes: [[{ id: 'mineral_hierro' }]] });
		expect(RegistroDeRecetas.obtener('yunque')).toMatchObject({ cerca: ['horno'], resultado: { id: 'yunque' } });
		['clavos', 'martillo', 'hacha', 'pico', 'espada_corta'].forEach((id) => {
			expect(RegistroDeRecetas.obtener(id)).toMatchObject({ cerca: ['yunque'], skill: 'herreria', herramientas: [{ cualidad: 'MARTILLAR' }] });
		});
		expect(RegistroDeRecetas.obtener('hacha').resultado.id).toBe('hacha');
		expect(RegistroDeRecetas.obtener('carne_asada').cerca).toContain('horno');
		expect(RegistroDeRecetas.obtener('escudo_madera').cerca).toEqual(['banco_trabajo']);
	});

	test('el jugador | conoce las construcciones y las básicas de herrería; el resto, con la práctica', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');

		['martillo_piedra', 'empalizada', 'pared_madera', 'puerta', 'cama', 'banco_trabajo', 'horno', 'lingote_hierro', 'yunque', 'clavos'].forEach((id) => {
			expect(conoceReceta(jugador, RegistroDeRecetas.obtener(id))).toBe(true);
		});
		[['martillo', 1], ['hacha', 2], ['pico', 2], ['espada_corta', 3]].forEach(([id, nivel]) => {
			expect(conoceReceta(jugador, RegistroDeRecetas.obtener(id as string))).toBe(false);
			expect(RegistroDeRecetas.obtener(id as string)).toMatchObject({ skill: 'herreria', conPractica: nivel });
		});
	});

});
