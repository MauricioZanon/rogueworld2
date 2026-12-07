import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ARCHIVOS_DE_DATOS } from '../../src/datos';
import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { IDS_ENTIDADES, IdEntidad } from '../../src/types/types';

// Estos tests usan los datos reales de src/datos/, tal como los registra el índice.
const datosJson: any[] = ARCHIVOS_DE_DATOS.flatMap((archivo) => archivo.datos);

describe('datos de las entidades', () => {

	test('pasan la validación al cargar', () => {
		expect(() => cargarDefiniciones(ARCHIVOS_DE_DATOS)).not.toThrow();
	});

	test('cada id de IDS_ENTIDADES existe en los datos', () => {
		const idsJson = datosJson.map((entidad) => entidad.id);

		IDS_ENTIDADES.forEach((id) => {
			expect(idsJson).toContain(id);
		});
	});

	test('guarda los stats como números', () => {
		datosJson.filter((entidad) => entidad.statsComp).forEach((entidad) => {
			const { base = {}, salud = {} } = entidad.statsComp;
			[...Object.values(base), ...Object.values(salud)].forEach((valor) => {
				expect(typeof valor).toBe('number');
			});
		});
	});

	test('las plantillas de los datos | abstractas, no se pueden usar', () => {
		const { abstractas } = cargarDefiniciones(ARCHIVOS_DE_DATOS);

		expect(abstractas).toEqual(expect.arrayContaining(['piso', 'pared', 'humanoide', 'no_muerto']));
		abstractas.forEach((id) => {
			expect(() => EntidadFactory.obtenerDefinicion(id as IdEntidad)).toThrow(/abstracta/);
		});
	});

	test('con herencia | las paredes y los pisos conservan sus flags y su símbolo', () => {
		const paredTierra = EntidadFactory.obtenerDefinicion('pared_tierra');
		const pisoLadrillo = EntidadFactory.obtenerDefinicion('piso_ladrillo');

		expect([...paredTierra.flags].sort()).toEqual(['INTRANSITABLE', 'OPACO']);
		expect(paredTierra.renderComp.simbolo).toBe('#');
		expect(paredTierra.pisoEquivalente).toBe('piso_tierra');
		expect([...pisoLadrillo.flags]).toEqual(['PISO']);
		expect(pisoLadrillo.renderComp.simbolo).toBe('·');
		expect(EntidadFactory.crearEntidad('goblin').movimientoComp).toEqual({ tipoMovimiento: 'walk' });
	});

	test('jugador tiene el flag JUGADOR', () => {
		expect(EntidadFactory.crearEntidad('jugador').flags.has('JUGADOR')).toBe(true);
	});

});

describe('crearEntidad con los datos reales', () => {

	test('goblin | inicializa la salud actual con la máxima, sin que el JSON tenga actual', () => {
		expect(datosJson.find((entidad) => entidad.id === 'goblin').statsComp.salud.actual).toBeUndefined();

		expect(EntidadFactory.crearEntidad('goblin').statsComp.salud).toEqual({ max: 10, actual: 10, regeneracion: 1 });
	});

	test('dos goblins, bajarle la salud a uno | la del otro no cambia', () => {
		const herido = EntidadFactory.crearEntidad('goblin');
		const sano = EntidadFactory.crearEntidad('goblin');

		herido.statsComp.salud.actual -= 4;

		expect(herido.statsComp.salud.actual).toBe(6);
		expect(sano.statsComp.salud.actual).toBe(10);
		expect(EntidadFactory.crearEntidad('goblin').statsComp.salud.actual).toBe(10);
	});

	test('los terrenos | no tienen statsComp', () => {
		const terrenos = datosJson.filter((entidad) => entidad.tipo === 'TERRENO');

		expect(terrenos.length).toBeGreaterThan(0);
		terrenos.forEach((terreno) => expect(terreno.statsComp).toBeUndefined());
	});

	test('una entidad recién creada | no tiene posición hasta que un tile la coloca', () => {
		expect(EntidadFactory.crearEntidad('goblin').posicion).toBeUndefined();
		expect(EntidadFactory.obtenerDefinicion('pared_tierra').posicion).toBeUndefined();
	});

	test('pared_tierra | devuelve la entidad con nombre visible dirt wall', () => {
		const pared = EntidadFactory.obtenerDefinicion('pared_tierra');

		expect(pared.id).toBe('pared_tierra');
		expect(pared.nombreComp.nombre).toBe('dirt wall');
	});

	test('con el nombre visible en vez del id | lanza un error que lo nombra', () => {
		expect(() => EntidadFactory.crearEntidad('dirt wall' as IdEntidad)).toThrow('Entidad desconocida: dirt wall');
	});

	test('cada entidad con statsComp | todos sus stats son number', () => {
		IDS_ENTIDADES.forEach((id) => {
			const { statsComp } = EntidadFactory.obtenerDefinicion(id);
			if (!statsComp) return;
			const valores = [...Object.values(statsComp.base ?? {}), ...Object.values(statsComp.salud ?? {})];
			valores.forEach((valor) => expect(typeof valor).toBe('number'));
		});
	});

	test('cada definición | congelada, con flags que no se pueden modificar', () => {
		IDS_ENTIDADES.forEach((id) => {
			const definicion = EntidadFactory.obtenerDefinicion(id);
			expect(Object.isFrozen(definicion)).toBe(true);
			expect(() => definicion.flags.add('OPACO')).toThrow(TypeError);
		});
	});

	test('goblin | tiene los tres estados de IA cargados', () => {
		const { estados } = EntidadFactory.crearEntidad('goblin').aiComp;

		expect(estados.idle).toBeDefined();
		expect(estados.combat).toBeDefined();
		expect(estados.searching).toBeDefined();
		expect(estados.idle).not.toBeNull();
		expect(estados.combat).not.toBeNull();
		expect(estados.searching).not.toBeNull();
	});

	test('crear entidades con IA | no escribe errores en la consola', () => {
		const errores = jest.spyOn(console, 'error').mockImplementation(() => undefined);

		EntidadFactory.crearEntidad('goblin');
		EntidadFactory.crearEntidad('jugador');

		expect(errores).not.toHaveBeenCalled();
		errores.mockRestore();
	});

});
