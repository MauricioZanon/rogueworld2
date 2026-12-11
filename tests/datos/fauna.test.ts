import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Facciones } from '../../src/entidades/Facciones';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos de los animales y los cadáveres (spec `specs/archivo/fauna-y-caza.md`, punto 1). */

const RENDER = { simbolo: 'x', colorSimbolo: '#ffffff' };
const RECURSO = { accion: 'Butcher the thing', gerundio: 'Butchering the thing', tiempo: 10, da: [] as unknown[] };

function item(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'cosa', tipo: 'ITEM', nombreComp: { nombre: 'cosa' }, renderComp: RENDER, peso: 1, ...campos };
}

function actor(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'bicho', tipo: 'ACTOR', nombreComp: { nombre: 'bicho' }, renderComp: RENDER, ...campos };
}

const ANIMALES = ['conejo', 'ciervo', 'jabali', 'lobo', 'oso'] as const;

beforeEach(() => {
	EventManager.reiniciar();
});

describe('los animales (FAUD-1, FAUD-5)', () => {

	test.each(ANIMALES)('%s | carga, es un animal y deja su cadáver', (id) => {
		const animal = EntidadFactory.crearEntidad(id);

		expect(animal.flags.has('ANIMAL')).toBe(true);
		expect(Definiciones.obtener(`cadaver_${ id }`).tipo).toBe('ITEM');
		expect(animal.cadaver).toBe(`cadaver_${ id }`);
	});

	test.each([
		['conejo', 'fauna'],
		['ciervo', 'fauna'],
		['jabali', 'fauna'],
		['lobo', 'depredadores'],
		['oso', 'depredadores'],
	])('%s | es de la facción %s', (id, faccion) => {
		expect(EntidadFactory.crearEntidad(id as typeof ANIMALES[number]).faccion).toBe(faccion);
	});

	test('las presas | huyen a su distancia; el jabalí y los depredadores, no', () => {
		expect(EntidadFactory.crearEntidad('conejo').aiComp.distanciaDeHuida).toBe(4);
		expect(EntidadFactory.crearEntidad('ciervo').aiComp.distanciaDeHuida).toBe(6);
		expect(EntidadFactory.crearEntidad('jabali').aiComp.distanciaDeHuida).toBeUndefined();
		expect(EntidadFactory.crearEntidad('lobo').aiComp.distanciaDeHuida).toBeUndefined();
	});

	test('los animales | no abren puertas', () => {
		ANIMALES.forEach((id) => expect(EntidadFactory.crearEntidad(id).flags.has('ABRE_PUERTAS')).toBe(false));
	});

	test('las relaciones | la fauna es neutral, los depredadores hostiles salvo con la fauna', () => {
		expect(Facciones.relacion('fauna', 'jugador')).toBe('neutral');
		expect(Facciones.relacion('fauna', 'no_muertos')).toBe('hostil');
		expect(Facciones.relacion('depredadores', 'jugador')).toBe('hostil');
		expect(Facciones.relacion('depredadores', 'fauna')).toBe('neutral');
	});

	test('el goblin, el arquero, el chamán y el zombi | dejan cadáver; el esqueleto y el jugador, no', () => {
		expect(EntidadFactory.crearEntidad('goblin').cadaver).toBe('cadaver_goblin');
		expect(EntidadFactory.crearEntidad('goblin_arquero').cadaver).toBe('cadaver_goblin');
		expect(EntidadFactory.crearEntidad('goblin_chaman').cadaver).toBe('cadaver_goblin');
		expect(EntidadFactory.crearEntidad('zombi').cadaver).toBe('cadaver_zombi');
		expect(EntidadFactory.crearEntidad('esqueleto').cadaver).toBeUndefined();
		expect(EntidadFactory.crearEntidad('jugador').cadaver).toBeUndefined();
	});

});

describe('los cadáveres y lo que dan (FAUD-3, FAUD-6)', () => {

	test.each(ANIMALES)('el cadáver de %s | se carnea con algo que corte y da carne', (id) => {
		const { recoleccion, apilable } = Definiciones.obtener(`cadaver_${ id }`);

		expect(apilable).toBeFalsy();
		expect(recoleccion.herramienta).toEqual({ cualidad: 'CORTAR', nivel: 1 });
		expect(recoleccion.accion).toMatch(/^Butcher the /);
		expect(recoleccion.da.map((dado) => dado.id)).toContain('carne_cruda');
	});

	test('el cadáver del ciervo | pesa más de lo que carga el jugador', () => {
		expect(Definiciones.obtener('cadaver_ciervo').peso).toBe(60);
		expect(Definiciones.obtener('cadaver_conejo').peso).toBe(2);
	});

	test('los cadáveres del goblin y del zombi | no se carnean', () => {
		expect(Definiciones.obtener('cadaver_goblin').recoleccion).toBeUndefined();
		expect(Definiciones.obtener('cadaver_zombi').recoleccion).toBeUndefined();
	});

	test('la carne cruda | se come y alivia el hambre menos que el pan', () => {
		const carne = Definiciones.obtener('carne_cruda');

		expect(carne.apilable).toBe(true);
		expect(carne.usoComp.verbo).toBe('comer');
		expect(carne.usoComp.alivia.hambre).toBeLessThan(Definiciones.obtener('pan').usoComp.alivia.hambre);
	});

	test('el cuero y el hueso | son apilables', () => {
		expect(Definiciones.obtener('cuero').apilable).toBe(true);
		expect(Definiciones.obtener('hueso').apilable).toBe(true);
		expect(EntidadFactory.crearItem('hueso', 3).nombreConCantidad()).toBe('3 bones');
	});

});

describe('la validación (FAUD-2, FAUD-3)', () => {

	test('un actor con un cadáver válido | carga', () => {
		expect(() => cargarDefiniciones([
			{ ruta: 'actores.json', datos: [actor({ cadaver: 'cosa' })] },
			{ ruta: 'items.json', datos: [item({})] },
		])).not.toThrow();
	});

	test('un actor con un cadáver que no existe | no carga', () => {
		expect(() => cargarDefiniciones([{ ruta: 'actores.json', datos: [actor({ cadaver: 'nada' })] }])).toThrow(/bicho: cadaver/);
	});

	test('un actor con un cadáver apilable | no carga', () => {
		expect(() => cargarDefiniciones([
			{ ruta: 'actores.json', datos: [actor({ cadaver: 'cosa' })] },
			{ ruta: 'items.json', datos: [item({ apilable: true })] },
		])).toThrow(/bicho: cadaver: cosa es apilable/);
	});

	test('un item con recoleccion | carga y valida lo que da', () => {
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item({ recoleccion: RECURSO })] }])).not.toThrow();
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item({ recoleccion: { ...RECURSO, da: [{ id: 'nada' }] } })] }]))
			.toThrow(/cosa: recoleccion\.da\.0\.id/);
	});

	test('un item con recoleccion.queda | no carga (desaparece)', () => {
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item({ recoleccion: { ...RECURSO, queda: 'cosa' } })] }]))
			.toThrow(/cosa: recoleccion\.queda/);
	});

	test('un item apilable con recoleccion | no carga', () => {
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item({ apilable: true, recoleccion: RECURSO })] }]))
			.toThrow(/cosa: apilable/);
	});

	test('distanciaDeHuida | tiene que ser un entero de 1 o más', () => {
		const ia = { idle: 'deambular', combat: 'huir', searching: 'searching' };
		expect(() => cargarDefiniciones([{ ruta: 'actores.json', datos: [actor({ aiComp: { ...ia, distanciaDeHuida: 3 } })] }])).not.toThrow();
		expect(() => cargarDefiniciones([{ ruta: 'actores.json', datos: [actor({ aiComp: { ...ia, distanciaDeHuida: 0 } })] }]))
			.toThrow(/bicho: aiComp\.distanciaDeHuida/);
	});

});
