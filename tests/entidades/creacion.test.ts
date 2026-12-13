import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { personajeAleatorio } from '../../src/entidades/creacion/aleatorio';
import { AVISO_MUY_DIFICIL, avisosDeLaCreacion } from '../../src/entidades/creacion/avisos';
import {
	conAtributo, conRaza, eleccionDelPersonaje, eleccionPorDefecto, motivoContraElNombre, motivoContraLaCreacion, motivoParaBajar,
	motivoParaSubir, puntosDeLaEleccion
} from '../../src/entidades/creacion/creacion';
import { PUNTOS_DE_CREACION, costoDeAtributo } from '../../src/entidades/creacion/puntos';
import { RegistroDeRazas } from '../../src/entidades/razas/RegistroDeRazas';
import { RegistroDePersonajes } from '../../src/entidades/creacion/RegistroDePersonajes';
import { vistaPreviaDelPersonaje } from '../../src/entidades/creacion/vistaPrevia';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { itemEn } from '../../src/entidades/equipo';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Skills } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import { motivoParaElegir, motivoParaQuitar } from '../../src/entidades/traits/eleccion';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { describirStat, marcaDeCambio } from '../../src/vistas/gamescreen/utils/describirStat';

/** La creación de personaje sin interfaz (spec `specs/archivo/creacion-de-personaje.md`, puntos 2, 3 y 4). */

beforeEach(() => {
	RNG.setSemilla('creación');
	EventManager.reiniciar();
});

const primero = (): number => 0;

describe('lo que el personaje recibe (CRP)', () => {

	test('los atributos | son la base, sin marca de cambio, y la vida empieza en la máxima', () => {
		const jugador = EntidadFactory.crearEntidad('jugador', { atributos: { STR: 2, CON: 2 } });
		const normal = EntidadFactory.crearEntidad('jugador');

		expect(Stats.valor(jugador, 'STR')).toBe(12);
		expect(describirStat(jugador, 'STR')).toBe('Strength 12: base 12');
		expect(marcaDeCambio(Stats.explicar(jugador, 'STR'))).toBe('');
		expect(Stats.valor(jugador, 'saludMaxima')).toBe(Stats.valor(normal, 'saludMaxima') + 10);
		expect(jugador.statsComp.salud.actual).toBe(Stats.valor(jugador, 'saludMaxima'));
	});

	test('un elfo cazador | arcos 2, el arco puesto, las flechas y la receta sin aprenderla', () => {
		const jugador = EntidadFactory.crearEntidad('jugador', { raza: 'elfo', trasfondo: 'cazador' });

		expect(Skills.nivel(jugador, 'arcos')).toBe(2);
		expect(itemEn(jugador, 'manoPrincipal')?.id).toBe('arco_corto');
		expect(jugador.inventarioComp.items.find((item) => item.id === 'flecha')?.cantidad).toBe(20);
		expect(jugador.inventarioComp.items.map((item) => item.id)).toEqual(expect.arrayContaining(['pan', 'cuchillo_piedra']));
		expect(conoceReceta(jugador, RegistroDeRecetas.obtener('flechas'))).toBe(true);
		expect(jugador.recetasAprendidas).toEqual([]);
	});

	test('el nombre | queda en el actor', () => {
		expect(EntidadFactory.crearEntidad('jugador', { nombre: 'Aldric' }).nombrePropio).toBe('Aldric');
	});

	test('un atributo desconocido o un trasfondo que no existe | error al crearlo', () => {
		expect(() => EntidadFactory.crearEntidad('jugador', { atributos: { LUCK: 1 } as never })).toThrow('Atributo desconocido: LUCK');
		expect(() => EntidadFactory.crearEntidad('jugador', { trasfondo: 'pirata' })).toThrow('Trasfondo desconocido: pirata');
	});

	test('guardar y cargar | conserva el nombre, el trasfondo, sus recetas, los atributos y sus stats', () => {
		Mapa.reiniciar();
		const jugador = EntidadFactory.crearEntidad('jugador', { raza: 'enano', trasfondo: 'herrero', atributos: { STR: 3, INT: -1 }, nombre: 'Dagny' });

		const cargado = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(cargado.nombrePropio).toBe('Dagny');
		expect(cargado.trasfondo).toBe('herrero');
		expect(cargado.atributos).toEqual({ STR: 3, INT: -1 });
		expect(Stats.valor(cargado, 'STR')).toBe(Stats.valor(jugador, 'STR'));
		expect(conoceReceta(cargado, RegistroDeRecetas.obtener('pico'))).toBe(true);
	});

	test('cargar con un trasfondo que ya no existe | error que lo nombra', () => {
		const datos = { ...serializar(EntidadFactory.crearEntidad('jugador', { trasfondo: 'cazador' })), trasfondo: 'pirata' };

		expect(() => deserializar(datos)).toThrow(/actor \d+.*pirata/);
	});

});

describe('crear: puntos y atributos (CRC-1, CRC-2, CRC-3)', () => {

	test('los puntos | 6 sin nada; STR +2 y ojo de halcón, 3; STR +4, 0; WIS −2 y frágil, 10', () => {
		expect(PUNTOS_DE_CREACION).toBe(6);
		expect(puntosDeLaEleccion({ raza: 'humano' })).toBe(6);
		expect(puntosDeLaEleccion({ raza: 'humano', atributos: { STR: 2 }, traits: ['ojo_de_halcon'] })).toBe(3);
		expect(puntosDeLaEleccion({ raza: 'humano', atributos: { STR: 4 } })).toBe(0);
		expect(puntosDeLaEleccion({ raza: 'humano', atributos: { WIS: -2 }, traits: ['fragil'] })).toBe(10);
		expect([-3, -1, 0, 1, 2, 3, 4].map(costoDeAtributo)).toEqual([-3, -1, 0, 1, 2, 4, 6]);
	});

	test('subir y bajar | los límites, los puntos y lo que dan los bajados', () => {
		expect(motivoParaSubir({ atributos: { STR: 4 } }, 'STR')).toBe('Strength can\'t go above 14.');
		expect(motivoParaBajar({ atributos: { STR: -3 } }, 'STR')).toBe('Strength can\'t go below 7.');
		expect(motivoParaBajar({ atributos: { WIS: -2, CUN: -2 } }, 'DEX')).toBe('Lowering attributes can\'t give more than 4 points.');
		expect(motivoParaSubir({ atributos: { STR: 2, DEX: 2, CON: 1 } }, 'STR')).toBe('Not enough points: it costs 2 and you have 1 left.');
		expect(motivoParaBajar({ atributos: { STR: 4, DEX: 2, WIS: -2, CUN: -2 } }, 'STR')).toBeUndefined();
		expect(motivoParaSubir({ atributos: { WIS: -2, CUN: -2, STR: 4, DEX: 3 } }, 'WIS')).toBe('Not enough points: it costs 1 and you have 0 left.');
		expect(conAtributo({ atributos: { STR: 1 } }, 'STR', 0).atributos).toEqual({});
	});

	test('los traits cuentan los atributos | robusto no alcanza con STR +4; miope sí se elige; frágil no se quita', () => {
		expect(motivoParaElegir({ raza: 'humano', traits: [], atributos: { STR: 4 } }, 'robusto')).toBe('Not enough points: it costs 2 and you have 0 left.');
		expect(motivoParaElegir({ raza: 'humano', traits: [], atributos: { STR: 4 } }, 'miope')).toBeUndefined();
		expect(motivoParaQuitar({ raza: 'humano', traits: ['fragil'], atributos: { STR: 4, DEX: 2 } }, 'fragil'))
			.toBe('You\'ve spent the points it gives: remove an advantage first.');
	});

});

describe('crear: el nombre y la elección completa (CRC-4, CRC-5)', () => {

	test('los nombres | vacío, largo y con números no; con guion y apóstrofo sí', () => {
		expect(motivoContraElNombre('  ')).toBe('Choose a name.');
		expect(motivoContraElNombre('a'.repeat(21))).toBe('The name can\'t be longer than 20 characters.');
		expect(motivoContraElNombre('R2D2')).toBe('Use only letters, spaces, \' and -.');
		expect(motivoContraElNombre('Aldric')).toBeUndefined();
		expect(motivoContraElNombre('Mira-Lou')).toBeUndefined();
		expect(motivoContraElNombre(' O\'Neil ')).toBeUndefined();
	});

	test('la elección completa | el primer problema, o nada', () => {
		expect(motivoContraLaCreacion(eleccionPorDefecto())).toBeUndefined();
		expect(motivoContraLaCreacion({ raza: 'orco' })).toBe('Raza desconocida: orco');
		expect(motivoContraLaCreacion({ trasfondo: 'pirata' })).toBe('Trasfondo desconocido: pirata');
		expect(motivoContraLaCreacion({ atributos: { STR: 5 } })).toBe('Strength can\'t go above 14.');
		expect(motivoContraLaCreacion({ atributos: { STR: -3, DEX: -2 } })).toBe('Lowering attributes can\'t give more than 4 points.');
		expect(motivoContraLaCreacion({ raza: 'humano', atributos: { STR: 4, DEX: 1 } })).toBe('Not enough points: you\'ve spent 1 more than you have.');
		expect(motivoContraLaCreacion({ raza: 'humano', traits: ['ojo_de_halcon', 'miope'] })).toBe('It can\'t go with near-sighted.');
		expect(motivoContraLaCreacion({ raza: 'humano', nombre: '' })).toBe('Choose a name.');
	});

	test('comenzarNuevaPartida | crea al jugador con todo; con una elección inválida, no la empieza', () => {
		comenzarNuevaPartida('normal', { raza: 'enano', trasfondo: 'herrero', atributos: { STR: 2 }, traits: ['piel_gruesa'], nombre: ' Dagny ' });
		const jugador = useStore.getState().player;

		expect(jugador.raza).toBe('enano');
		expect(jugador.trasfondo).toBe('herrero');
		expect(jugador.atributos).toEqual({ STR: 2 });
		expect(jugador.traits).toEqual(['piel_gruesa']);
		expect(jugador.nombrePropio).toBe('Dagny');

		expect(() => comenzarNuevaPartida('normal', { raza: 'humano', atributos: { STR: 4 }, traits: ['robusto'] }))
			.toThrow(/Personaje inválido: Not enough points/);
		expect(useStore.getState().player).toBe(jugador);
	});

	test('cambiar de raza | quita los traits que no puede tener y cambia el nombre de la raza anterior', () => {
		const humano = { raza: 'humano', traits: ['sueno_liviano', 'recolector'], nombre: 'Aldric' };

		const semielfo = conRaza(humano, 'semielfo', primero);

		expect(semielfo.traits).toEqual(['recolector']);
		expect(semielfo.nombre).toBe('Elwyn');
		expect(conRaza({ ...humano, nombre: 'Zed' }, 'semielfo', primero).nombre).toBe('Zed');
		expect(conRaza({ raza: 'humano', traits: ['vision_en_la_oscuridad'] }, 'enano', primero).traits).toEqual([]);
	});

});

describe('crear: vista previa, avisos y azar (CRC-6, CRC-7)', () => {

	test('la vista previa | tiene los stats y las skills, sin items ni cola de turnos', () => {
		const actor = vistaPreviaDelPersonaje({ raza: 'elfo', trasfondo: 'cazador', atributos: { DEX: 2 } });

		expect(Stats.valor(actor, 'DEX')).toBe(14);
		expect(Skills.nivel(actor, 'arcos')).toBe(2);
		expect(actor.inventarioComp.items).toEqual([]);
		expect(EventManager.obtenerActores()).not.toContain(actor);
	});

	test('los avisos | la vida sola; la fuerza, la vista y la combinación; nada para un elfo', () => {
		expect(avisosDeLaCreacion({ raza: 'humano', atributos: { CON: -3 }, traits: ['fragil'] }))
			.toEqual(['Very little health: a few blows can kill you.']);
		expect(avisosDeLaCreacion({ raza: 'enano', atributos: { STR: -3 }, traits: ['miope'] })).toEqual([
			'Very weak: you can carry little.',
			'Short-sighted: you\'ll see danger late.',
			AVISO_MUY_DIFICIL,
		]);
		expect(avisosDeLaCreacion({ raza: 'elfo' })).toEqual([]);
	});

	test('el aleatorio | con la misma semilla, el mismo; 200 son válidos y sin avisos', () => {
		RNG.setSemilla('aleatorio');
		const uno = personajeAleatorio();
		RNG.setSemilla('aleatorio');
		expect(personajeAleatorio()).toEqual(uno);

		for (let i = 0; i < 200; i++) {
			const eleccion = personajeAleatorio();
			expect(motivoContraLaCreacion(eleccion)).toBeUndefined();
			expect(avisosDeLaCreacion(eleccion)).toEqual([]);
		}
	});

	test('un personaje armado | su elección, con un nombre de su raza', () => {
		expect(eleccionDelPersonaje('soldado', primero)).toEqual({
			raza: 'humano', trasfondo: 'desertor', atributos: { STR: 2, CON: 2 }, traits: ['robusto'], nombre: 'Aldric',
		});
	});

});

describe('el contenido (CRT)', () => {

	test.each(RegistroDePersonajes.todos().map(({ id }) => id))('%s | una elección válida, sin avisos ni puntos de más', (id) => {
		const eleccion = eleccionDelPersonaje(id, primero);

		expect(motivoContraLaCreacion(eleccion)).toBeUndefined();
		expect(avisosDeLaCreacion(eleccion)).toEqual([]);
		expect(puntosDeLaEleccion(eleccion)).toBeGreaterThanOrEqual(0);
	});

	test('exactamente un recomendado, el soldado', () => {
		expect(RegistroDePersonajes.todos().filter(({ recomendado }) => recomendado).map(({ id }) => id)).toEqual(['soldado']);
	});

	test('cada raza | al menos seis nombres', () => {
		RegistroDeRazas.todas().forEach((raza) => {
			expect(raza.nombres?.length).toBeGreaterThanOrEqual(6);
		});
	});

});
