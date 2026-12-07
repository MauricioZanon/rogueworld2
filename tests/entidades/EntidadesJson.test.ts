import fs from 'fs';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { normalizarEntidades } from '../../src/entidades/normalizarEntidades';
import { NOMBRES_ENTIDADES } from '../../src/types/types';
import RNG from '../../src/utils/RNG/RNG';

// Estos tests usan el entidades.json real (la ruta es relativa a la raíz del repo, igual que en el juego).
const datosJson: any[] = JSON.parse(fs.readFileSync('./src/assets/entidades.json', 'utf8'));

describe('entidades.json', () => {

	test('pasa la validación al cargar', () => {
		expect(() => normalizarEntidades(JSON.parse(fs.readFileSync('./src/assets/entidades.json', 'utf8')))).not.toThrow();
	});

	test('cada nombre de NombreEntidad existe en el JSON', () => {
		const nombresJson = datosJson.map((entidad) => entidad.nombreComp.nombre);

		NOMBRES_ENTIDADES.forEach((nombre) => {
			expect(nombresJson).toContain(nombre);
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

	test('player tiene el flag JUGADOR', () => {
		expect(EntidadFactory.crearEntidad('player').flags.has('JUGADOR')).toBe(true);
	});

});

describe('crearEntidad con los datos reales', () => {

	test('cada entidad con statsComp | todos sus stats son number', () => {
		NOMBRES_ENTIDADES.forEach((nombre) => {
			const { statsComp } = EntidadFactory.crearEntidad(nombre);
			if (!statsComp) return;
			const valores = [...Object.values(statsComp.base ?? {}), ...Object.values(statsComp.salud ?? {})];
			valores.forEach((valor) => expect(typeof valor).toBe('number'));
		});
	});

	test('dos stone wall, quitar OPACO a una | la otra y las nuevas lo conservan', () => {
		const primera = EntidadFactory.crearEntidad('stone wall');
		const segunda = EntidadFactory.crearEntidad('stone wall');

		primera.flags.delete('OPACO');

		expect(primera.flags.has('OPACO')).toBe(false);
		expect(segunda.flags.has('OPACO')).toBe(true);
		expect(EntidadFactory.crearEntidad('stone wall').flags.has('OPACO')).toBe(true);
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
		EntidadFactory.crearEntidad('player');

		expect(errores).not.toHaveBeenCalled();
		errores.mockRestore();
	});

	test('con semilla fija, 50 grass floor | no tienen todos el mismo color de fondo', () => {
		RNG.setSemilla(7);
		const colores = new Set(Array.from({ length: 50 }, () => EntidadFactory.crearEntidad('grass floor').renderComp.colorFondo));

		expect(colores.size).toBeGreaterThan(1);
	});

	test('con la misma semilla | los colores de fondo se repiten', () => {
		const crearColores = (): string[] => Array.from({ length: 20 }, () => EntidadFactory.crearEntidad('grass floor').renderComp.colorFondo);
		RNG.setSemilla('colores');
		const primera = crearColores();
		RNG.setSemilla('colores');
		const segunda = crearColores();

		expect(segunda).toEqual(primera);
	});

});
