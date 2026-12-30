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
import { itemEn, itemsEquipados } from '../../src/entidades/equipo';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Skills } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import { RegistroDeTrasfondos } from '../../src/entidades/trasfondos/RegistroDeTrasfondos';
import { motivoParaElegir, motivoParaQuitar } from '../../src/entidades/traits/eleccion';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { describirStat, marcaDeCambio } from '../../src/vistas/gamescreen/utils/describirStat';

/** La creación de personaje sin interfaz (spec `specs/archivo/28-creacion-de-personaje.md`, puntos 2, 3 y 4). */

beforeEach(() => {
	RNG.setSemilla('creación');
	EventManager.reiniciar();
});

const primero = (): number => 0;

describe('lo que el personaje recibe (CRP)', () => {

	test('los atributos | son la base, sin marca de cambio, y la vida empieza en la máxima', () => {
		const jugador = EntidadFactory.crearEntidad('player', { atributos: { STR: 2, CON: 2 } });
		const normal = EntidadFactory.crearEntidad('player');

		expect(Stats.valor(jugador, 'STR')).toBe(12);
		expect(describirStat(jugador, 'STR')).toBe('Strength 12: base 12');
		expect(marcaDeCambio(Stats.explicar(jugador, 'STR'))).toBe('');
		expect(Stats.valor(jugador, 'saludMaxima')).toBe(Stats.valor(normal, 'saludMaxima') + 10);
		expect(jugador.statsComp.salud.actual).toBe(Stats.valor(jugador, 'saludMaxima'));
	});

	test('un elfo cazador | arcos 2, el arco puesto, las flechas y la receta sin aprenderla', () => {
		const jugador = EntidadFactory.crearEntidad('player', { raza: 'elf', trasfondo: 'hunter' });

		expect(Skills.nivel(jugador, 'bows')).toBe(2);
		expect(itemEn(jugador, 'manoPrincipal')?.id).toBe('short_bow');
		expect(jugador.inventarioComp.items.find((item) => item.id === 'arrow')?.cantidad).toBe(20);
		expect(jugador.inventarioComp.items.map((item) => item.id)).toEqual(expect.arrayContaining(['bread', 'stone_knife']));
		expect(conoceReceta(jugador, RegistroDeRecetas.obtener('arrows'))).toBe(true);
		expect(jugador.recetasAprendidas).toEqual([]);
	});

	test('el nombre | queda en el actor', () => {
		expect(EntidadFactory.crearEntidad('player', { nombre: 'Aldric' }).nombrePropio).toBe('Aldric');
	});

	test('un atributo desconocido o un trasfondo que no existe | error al crearlo', () => {
		expect(() => EntidadFactory.crearEntidad('player', { atributos: { LUCK: 1 } as never })).toThrow('Atributo desconocido: LUCK');
		expect(() => EntidadFactory.crearEntidad('player', { trasfondo: 'pirata' })).toThrow('Trasfondo desconocido: pirata');
	});

	test('guardar y cargar | conserva el nombre, el trasfondo, sus recetas, los atributos y sus stats', () => {
		Mapa.reiniciar();
		const jugador = EntidadFactory.crearEntidad('player', { raza: 'dwarf', trasfondo: 'smith', atributos: { STR: 3, INT: -1 }, nombre: 'Dagny' });

		const cargado = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(cargado.nombrePropio).toBe('Dagny');
		expect(cargado.trasfondo).toBe('smith');
		expect(cargado.atributos).toEqual({ STR: 3, INT: -1 });
		expect(Stats.valor(cargado, 'STR')).toBe(Stats.valor(jugador, 'STR'));
		expect(conoceReceta(cargado, RegistroDeRecetas.obtener('pickaxe'))).toBe(true);
	});

	test('cargar con un trasfondo que ya no existe | error que lo nombra', () => {
		const datos = { ...serializar(EntidadFactory.crearEntidad('player', { trasfondo: 'hunter' })), trasfondo: 'pirata' };

		expect(() => deserializar(datos)).toThrow(/actor \d+.*pirata/);
	});

});

describe('crear: puntos y atributos (CRC-1, CRC-2, CRC-3)', () => {

	test('los puntos | 6 sin nada; STR +2 y ojo de halcón, 3; STR +4, 0; WIS −2 y frágil, 10', () => {
		expect(PUNTOS_DE_CREACION).toBe(6);
		expect(puntosDeLaEleccion({ raza: 'human' })).toBe(6);
		expect(puntosDeLaEleccion({ raza: 'human', atributos: { STR: 2 }, traits: ['hawk_eye'] })).toBe(3);
		expect(puntosDeLaEleccion({ raza: 'human', atributos: { STR: 4 } })).toBe(0);
		expect(puntosDeLaEleccion({ raza: 'human', atributos: { WIS: -2 }, traits: ['frail'] })).toBe(10);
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
		expect(motivoParaElegir({ raza: 'human', traits: [], atributos: { STR: 4 } }, 'robust')).toBe('Not enough points: it costs 2 and you have 0 left.');
		expect(motivoParaElegir({ raza: 'human', traits: [], atributos: { STR: 4 } }, 'near_sighted')).toBeUndefined();
		expect(motivoParaQuitar({ raza: 'human', traits: ['frail'], atributos: { STR: 4, DEX: 2 } }, 'frail'))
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
		expect(motivoContraLaCreacion({ raza: 'human', atributos: { STR: 4, DEX: 1 } })).toBe('Not enough points: you\'ve spent 1 more than you have.');
		expect(motivoContraLaCreacion({ raza: 'human', traits: ['hawk_eye', 'near_sighted'] })).toBe('It can\'t go with near-sighted.');
		expect(motivoContraLaCreacion({ raza: 'human', nombre: '' })).toBe('Choose a name.');
	});

	test('comenzarNuevaPartida | crea al jugador con todo; con una elección inválida, no la empieza', () => {
		comenzarNuevaPartida('normal', { raza: 'dwarf', trasfondo: 'smith', atributos: { STR: 2 }, traits: ['thick_skin'], nombre: ' Dagny ' });
		const jugador = useStore.getState().player;

		expect(jugador.raza).toBe('dwarf');
		expect(jugador.trasfondo).toBe('smith');
		expect(jugador.atributos).toEqual({ STR: 2 });
		expect(jugador.traits).toEqual(['thick_skin']);
		expect(jugador.nombrePropio).toBe('Dagny');

		expect(() => comenzarNuevaPartida('normal', { raza: 'human', atributos: { STR: 4 }, traits: ['robust'] }))
			.toThrow(/Personaje inválido: Not enough points/);
		expect(useStore.getState().player).toBe(jugador);
	});

	test('cambiar de raza | quita los traits que no puede tener y cambia el nombre de la raza anterior', () => {
		const humano = { raza: 'human', traits: ['light_sleeper', 'forager'], nombre: 'Aldric' };

		const semielfo = conRaza(humano, 'half_elf', primero);

		expect(semielfo.traits).toEqual(['forager']);
		expect(semielfo.nombre).toBe('Elwyn');
		expect(conRaza({ ...humano, nombre: 'Zed' }, 'half_elf', primero).nombre).toBe('Zed');
		expect(conRaza({ raza: 'human', traits: ['dark_sight'] }, 'dwarf', primero).traits).toEqual([]);
	});

});

describe('crear: vista previa, avisos y azar (CRC-6, CRC-7)', () => {

	test('la vista previa | tiene los stats y las skills, sin items ni cola de turnos', () => {
		const actor = vistaPreviaDelPersonaje({ raza: 'elf', trasfondo: 'hunter', atributos: { DEX: 2 } });

		expect(Stats.valor(actor, 'DEX')).toBe(14);
		expect(Skills.nivel(actor, 'bows')).toBe(2);
		expect(actor.inventarioComp.items).toEqual([]);
		expect(EventManager.obtenerActores()).not.toContain(actor);
	});

	test('los avisos | la vida sola; la fuerza, la vista y la combinación; nada para un elfo', () => {
		expect(avisosDeLaCreacion({ raza: 'human', atributos: { CON: -3 }, traits: ['frail'] }))
			.toEqual(['Very little health: a few blows can kill you.']);
		expect(avisosDeLaCreacion({ raza: 'dwarf', atributos: { STR: -3 }, traits: ['near_sighted'] })).toEqual([
			'Very weak: you can carry little.',
			'Short-sighted: you\'ll see danger late.',
			AVISO_MUY_DIFICIL,
		]);
		expect(avisosDeLaCreacion({ raza: 'elf' })).toEqual([]);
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
		expect(eleccionDelPersonaje('soldier', primero)).toEqual({
			raza: 'human', trasfondo: 'deserter', atributos: { STR: 2, CON: 2 }, traits: ['robust'], nombre: 'Aldric',
		});
	});

});

describe('el contenido (CRT)', () => {

	test('lo justo para la primera noche (BSI-2 de `specs/archivo/65-balance-de-supervivencia.md`)', () => {
		const deCadaUno = [{ id: 'sin trasfondo', trasfondo: undefined }, ...RegistroDeTrasfondos.todos().map(({ id }) => ({ id, trasfondo: id }))];
		deCadaUno.forEach(({ trasfondo }) => {
			const jugador = EntidadFactory.crearEntidad('player', { raza: 'human', trasfondo });
			const cuantos = (id: string): number => jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
			expect([cuantos('bread'), cuantos('flask_of_water'), cuantos('torch'), cuantos('tinderbox')]).toEqual([1, 1, 2, 1]);
			// Una venda, y las del acólito, que es de lo que sabe.
			expect(cuantos('bandage')).toBe(trasfondo === 'acolyte' ? 4 : 1);
			// Con qué defenderse, y ninguna herramienta de las que se hacen en una herrería.
			const todo = [...jugador.inventarioComp.items, ...itemsEquipados(jugador)];
			if (trasfondo) expect(todo.some((item) => item.armaComp)).toBe(true);
			todo.forEach((item) => Object.values(item.cualidades ?? {}).forEach((nivel) => expect(nivel).toBeLessThan(2)));
		});
	});

	test.each(RegistroDePersonajes.todos().map(({ id }) => id))('%s | una elección válida, sin avisos ni puntos de más', (id) => {
		const eleccion = eleccionDelPersonaje(id, primero);

		expect(motivoContraLaCreacion(eleccion)).toBeUndefined();
		expect(avisosDeLaCreacion(eleccion)).toEqual([]);
		expect(puntosDeLaEleccion(eleccion)).toBeGreaterThanOrEqual(0);
	});

	test('exactamente un recomendado, el soldado', () => {
		expect(RegistroDePersonajes.todos().filter(({ recomendado }) => recomendado).map(({ id }) => id)).toEqual(['soldier']);
	});

	test('cada raza | al menos seis nombres', () => {
		RegistroDeRazas.todas().forEach((raza) => {
			expect(raza.nombres?.length).toBeGreaterThanOrEqual(6);
		});
	});

});
