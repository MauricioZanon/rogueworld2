import * as fs from 'fs';
import * as path from 'path';
import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import Definiciones from '../../../src/entidades/Definiciones';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { Modificador, Stats } from '../../../src/entidades/stats/stats';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import RNG from '../../../src/utils/RNG/RNG';

function modificador(fuente: string, nombre: string, cambios: Partial<Modificador>): Modificador {
	return { fuente, nombre, stat: 'STR', tipo: 'suma', valor: 0, ...cambios };
}

const FUERZA_DE_GIGANTE = modificador('efecto:fuerza_de_gigante', 'fuerza de gigante', { valor: 2 });
const BENDECIDO = modificador('efecto:bendecido', 'bendecido', { tipo: 'multiplicador', valor: 1.5 });

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('stats');
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
});

describe('Stats.valor', () => {

	test('un goblin sin modificadores | el STR de su definición', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		expect(Stats.valor(goblin, 'STR')).toBe(Definiciones.obtener('goblin').statsComp.base.STR);
	});

	test('+2 y ×1.5 de STR sobre 10 | floor((10 + 2) × 1.5) = 18', () => {
		Stats.agregarModificador(jugador, BENDECIDO);
		Stats.agregarModificador(jugador, FUERZA_DE_GIGANTE);

		expect(Stats.valor(jugador, 'STR')).toBe(18);
	});

	test('redondea hacia abajo | ×1.25 de 10 es 12', () => {
		Stats.agregarModificador(jugador, modificador('x', 'x', { tipo: 'multiplicador', valor: 1.25 }));

		expect(Stats.valor(jugador, 'STR')).toBe(12);
	});

	test('-20 de STR | queda en 0, no en negativo', () => {
		Stats.agregarModificador(jugador, modificador('maldicion', 'maldición', { valor: -20 }));

		expect(Stats.valor(jugador, 'STR')).toBe(0);
	});

	test('un modificador de otro stat | no cambia este', () => {
		Stats.agregarModificador(jugador, modificador('x', 'x', { stat: 'DEX', valor: 5 }));

		expect(Stats.valor(jugador, 'STR')).toBe(10);
		expect(Stats.valor(jugador, 'DEX')).toBe(15);
	});

	test('+2 de CON | la vida máxima sube 10', () => {
		const antes = Stats.valor(jugador, 'saludMaxima');

		Stats.agregarModificador(jugador, modificador('x', 'x', { stat: 'CON', valor: 2 }));

		expect(Stats.valor(jugador, 'saludMaxima')).toBe(antes + 10);
	});

});

describe('agregar y quitar modificadores', () => {

	test('dos fuentes | quitar una deja la otra y dice cuántos quitó', () => {
		Stats.agregarModificador(jugador, FUERZA_DE_GIGANTE);
		Stats.agregarModificador(jugador, { ...FUERZA_DE_GIGANTE, stat: 'CON' });
		Stats.agregarModificador(jugador, modificador('equipo:1', 'guantes', { valor: 1 }));

		expect(Stats.quitarModificadores(jugador, FUERZA_DE_GIGANTE.fuente)).toBe(2);

		expect(Stats.valor(jugador, 'STR')).toBe(11);
		expect(jugador.modificadores).toEqual([modificador('equipo:1', 'guantes', { valor: 1 })]);
	});

	test('una fuente sin modificadores | quita 0', () => {
		expect(Stats.quitarModificadores(jugador, 'no_existe')).toBe(0);
	});

	test('los modificadores son de la instancia | otro actor y la definición no cambian', () => {
		const otro = EntidadFactory.crearEntidad('jugador');

		Stats.agregarModificador(jugador, FUERZA_DE_GIGANTE);

		expect(Stats.valor(otro, 'STR')).toBe(10);
		expect(Definiciones.obtener('jugador').statsComp.base.STR).toBe(10);
		expect(otro.modificadores).toEqual([]);
	});

});

describe('atacar con el STR efectivo', () => {

	test('el jugador con +3 de STR | le saca 13 a un zombi', () => {
		const zombi = EntidadFactory.crearEntidad('zombi');
		new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).actor = jugador;
		const tileZombi = new Tile({ cx: 0, cy: 0, cz: 0, tx: 2, ty: 1 });
		tileZombi.actor = zombi;
		const vidaInicial = zombi.statsComp.salud.actual;
		Stats.agregarModificador(jugador, modificador('x', 'x', { valor: 3 }));

		Acciones.atacar(jugador, tileZombi);

		expect(zombi.statsComp.salud.actual).toBe(vidaInicial - 13);
	});

});

describe('guardar y cargar', () => {

	test('serializar y deserializar | conserva los modificadores y su orden', () => {
		const maldicion = modificador('maldicion', 'maldición', { stat: 'DEX', valor: -1 });
		Stats.agregarModificador(jugador, FUERZA_DE_GIGANTE);
		Stats.agregarModificador(jugador, BENDECIDO);
		Stats.agregarModificador(jugador, maldicion);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.modificadores).toEqual([FUERZA_DE_GIGANTE, BENDECIDO, maldicion]);
		expect(Stats.valor(copia, 'STR')).toBe(18);
	});

	test('un guardado sin modificadores | empieza sin modificadores', () => {
		const datos = serializar(jugador);
		delete datos.modificadores;

		expect(deserializar(datos).modificadores).toEqual([]);
	});

});

describe('una sola puerta de entrada (STAT-8)', () => {

	const RAIZ = path.join(__dirname, '../../../src');
	// Los stats y la validación de los datos crudos (que exige `statsComp.base` en algunos casos).
	const PERMITIDOS = [path.join(RAIZ, 'entidades', 'stats'), path.join(RAIZ, 'datos')];

	function archivos(directorio: string): string[] {
		return fs.readdirSync(directorio, { withFileTypes: true }).flatMap((entrada) => {
			const ruta = path.join(directorio, entrada.name);
			if (entrada.isDirectory()) return PERMITIDOS.includes(ruta) ? [] : archivos(ruta);
			return /\.tsx?$/.test(entrada.name) ? [ruta] : [];
		});
	}

	test('fuera de entidades/stats y datos | nadie lee statsComp.base ni visionComp.rango', () => {
		const infractores = archivos(RAIZ).filter((archivo) => {
			const codigo = fs.readFileSync(archivo, 'utf8')
				.replace(/\/\*[\s\S]*?\*\//g, '')
				.replace(/\/\/.*$/gm, '');
			return /statsComp\??\.base|visionComp\??\.rango/.test(codigo);
		});

		expect(infractores.map((archivo) => path.relative(RAIZ, archivo))).toEqual([]);
	});

});
