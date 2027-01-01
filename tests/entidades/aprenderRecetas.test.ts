import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { aprenderRecetas, conoceReceta, recetasConocidas } from '../../src/entidades/crafteo/conocimiento';
import { motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { duracionDeLectura, motivoParaNoLeer } from '../../src/entidades/lectura';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Skills } from '../../src/entidades/skills/Skills';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Conocer y aprender recetas, y leer (spec `specs/archivo/22-aprender-recetas.md`, puntos 2 y 3). En `z = 1`, todo pared salvo lo excavado. */

const SEGUNDO = 1000;
const INICIALES = [
	'stone_knife', 'stone_axe', 'torch', 'campfire', 'piece_of_roasted_meat', 'piece_of_roasted_fish', 'roasted_turnip', 'fried_egg', 'boil_water',
	'flour', 'porridge', 'piece_of_smoked_meat', 'batch_of_smoked_meat', 'piece_of_smoked_fish', 'batch_of_smoked_fish', 'piece_of_dried_meat', 'batch_of_dried_meat', 'handful_of_dried_berries', 'batch_of_dried_berries', 'piece_of_salted_meat',
	'bandage', 'splint', 'leather_cap', 'leather_boots', 'fiber_sack',
	'stone_hammer', 'fishing_rod', 'palisade', 'wooden_wall', 'closed_door', 'fence', 'closed_fence_gate',
	// La cerca, la tranquera, el comedero, los fardos y el huevo frito son de `specs/archivo/68-domar-y-criar.md`.
	// El techo, los muros, las trancas y las trampas (spec `specs/archivo/56-refugio-y-base.md`).
	'door_bar', 'plank_floor', 'roof', 'masonry_wall', 'snare', 'fish_trap', 'spiked_pit',
	'straw_bed', 'wooden_chest', 'pantry', 'trough', 'root_cellar', 'quern', 'workbench', 'furnace', 'fireplace', 'iron_ingot', 'anvil', 'nails',
	// El carbón, el curtidero, las tablas y la aguja (spec `specs/archivo/60-materiales-y-equipo.md`).
	// `finish_forge` es de `specs/archivo/62-locaciones-por-nivel.md` (LPB-2).
	'charcoal_kiln', 'finish_forge', 'tanning_rack', 'charcoal', 'planks', 'bundles_of_hay', 'tanned_leather', 'bone_needle',
];

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Los ids de los items nuevos no están en `IDS_ENTIDADES`: el código no los usa directamente. */
function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function receta(id: string): ReturnType<typeof RegistroDeRecetas.obtener> {
	return RegistroDeRecetas.obtener(id);
}

function leer(libro: Item): boolean {
	EventManager.avanzar();
	return Actividades.empezar(jugador, 'leer', { item: libro.idInstancia, recurso: libro.id });
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

let jugador: Actor;
let aprendidas: EventosDeJuego['aprenderRecetas'][];

beforeEach(() => {
	RNG.setSemilla('aprender');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	// Estos tests miden las actividades de a un paso: los pasos grandes están en `pasosGrandes.test.ts`.
	EventManager.usarPasosGrandes(false);
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 20; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile(10, 10).actor = jugador;
	calcularFOV(jugador);
	aprendidas = [];
	Eventos.suscribir('aprenderRecetas', (datos) => aprendidas.push(datos));
});

describe('conocer y aprender (CON-1, CON-2)', () => {

	test('el jugador recién creado | conoce sus recetas iniciales y no las demás', () => {
		expect(recetasConocidas(jugador).map(({ id }) => id)).toEqual(INICIALES);
		expect(conoceReceta(jugador, receta('short_bow'))).toBe(false);
		expect(jugador.recetasAprendidas).toEqual([]);
	});

	test('aprenderRecetas | le enseña las que no conocía y emite el evento una vez; repetirlo no hace nada', () => {
		const nuevas = aprenderRecetas(jugador, ['torch', 'yarrow_poultice']);

		expect(nuevas.map(({ id }) => id)).toEqual(['yarrow_poultice']);
		expect(conoceReceta(jugador, receta('yarrow_poultice'))).toBe(true);
		expect(jugador.recetasAprendidas).toEqual(['yarrow_poultice']);
		expect(aprendidas).toEqual([{ actor: jugador, recetas: [receta('yarrow_poultice')] }]);

		expect(aprenderRecetas(jugador, ['yarrow_poultice'])).toEqual([]);
		expect(aprendidas).toHaveLength(1);
	});

});

describe('practicar enseña (CON-3)', () => {

	test('con carpintería en 0 | no conoce las flechas; al llegar al nivel 1 las aprende, y el arco todavía no', () => {
		const orden: string[] = [];
		Eventos.suscribir('skillSubio', () => orden.push('skillSubio'));
		Eventos.suscribir('aprenderRecetas', () => orden.push('aprenderRecetas'));

		expect(conoceReceta(jugador, receta('arrows'))).toBe(false);
		Skills.practicar(jugador, 'woodworking', experienciaParaNivel(1));

		expect(conoceReceta(jugador, receta('arrows'))).toBe(true);
		expect(conoceReceta(jugador, receta('short_bow'))).toBe(false);
		// El escudo de madera, el carro (MOND-4 de `specs/archivo/43-monturas-y-carros.md`), el ahumadero y el secadero (CNS-1 de
		// `specs/archivo/55-agricultura-y-conservacion.md`) y la balsa (BOT-1 de `specs/archivo/67-pesca-y-botes.md`) también son de carpintería 1.
		expect(aprendidas).toHaveLength(1);
		expect(aprendidas[0].actor).toBe(jugador);
		expect(aprendidas[0].recetas.map(({ id }) => id)).toEqual(['stone_spear', 'arrows', 'raft', 'smoking_rack', 'drying_rack', 'wooden_cart', 'wooden_shield']);
		expect(aprendidas[0].skill?.id).toBe('woodworking');
		expect(orden).toEqual(['skillSubio', 'aprenderRecetas']);
		// Se deduce del nivel: no queda entre las aprendidas.
		expect(jugador.recetasAprendidas).toEqual([]);
	});

	test('subir dos niveles de una vez | enseña las de los dos', () => {
		Skills.practicar(jugador, 'woodworking', experienciaParaNivel(2));

		expect(aprendidas[0].recetas.map(({ id }) => id)).toEqual(['stone_spear', 'short_bow', 'arrows', 'raft', 'smoking_rack', 'drying_rack', 'wooden_cart', 'wooden_shield', 'loom']);
	});

	test('una receta que ya conocía leyendo | no se vuelve a avisar al subir', () => {
		aprenderRecetas(jugador, ['stone_spear', 'arrows', 'raft', 'smoking_rack', 'drying_rack', 'wooden_cart', 'wooden_shield']);
		aprendidas.length = 0;

		Skills.practicar(jugador, 'woodworking', experienciaParaNivel(1));

		expect(aprendidas).toEqual([]);
	});

});

describe('para craftear hay que conocer la receta (CON-4)', () => {

	test('sin conocer las flechas, aunque tenga todo | You don\'t know how to make that.', () => {
		darle('stone_knife');
		darle('branch');
		darle('stone');
		darle('plant_fiber');

		expect(motivoParaNoCraftear(jugador, receta('arrows'))).toBe('You don\'t know how to make that.');
		EventManager.avanzar();
		expect(Actividades.motivoParaEmpezar(jugador, 'craftear', { receta: 'arrows' })).toBe('You don\'t know how to make that.');
		expect(Actividades.empezar(jugador, 'craftear', { receta: 'arrows' })).toBe(false);

		aprenderRecetas(jugador, ['arrows']);
		expect(motivoParaNoCraftear(jugador, receta('arrows'))).toBeUndefined();
	});

	test('sin conocer la receta y sin materiales | el motivo es que no la conoce', () => {
		expect(motivoParaNoCraftear(jugador, receta('short_bow'))).toBe('You don\'t know how to make that.');
	});

});

describe('guardar y cargar (CON-5)', () => {

	test('conserva las recetas aprendidas', () => {
		aprenderRecetas(jugador, ['yarrow_poultice', 'arrows']);

		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		const copia = deserializar(datos);

		expect(datos.recetasAprendidas).toEqual(['yarrow_poultice', 'arrows']);
		expect(copia.recetasAprendidas).toEqual(['yarrow_poultice', 'arrows']);
		expect(conoceReceta(copia, receta('arrows'))).toBe(true);
	});

	test('sin recetas aprendidas | no guarda el campo', () => {
		expect(serializar(jugador).recetasAprendidas).toBeUndefined();
	});

	test('una receta guardada que ya no existe | el error la nombra', () => {
		const datos = { ...serializar(jugador), recetasAprendidas: ['sopa'] };

		expect(() => deserializar(datos)).toThrow(/Receta desconocida: sopa/);
	});

});

describe('leer (LEE-1 a LEE-3)', () => {

	test('el manual del flechero | dura su tiempo, enseña sus recetas y queda en el inventario', () => {
		const libro = darle('fletchers_handbook');

		expect(motivoParaNoLeer(jugador, libro)).toBeUndefined();
		expect(duracionDeLectura(jugador, libro)).toBe(3600 * SEGUNDO);
		expect(leer(libro)).toBe(true);
		expect(jugador.actividad).toMatchObject({ id: 'leer', duracion: 3600 * SEGUNDO, item: libro.idInstancia, recurso: 'fletchers_handbook' });
		expect(Actividades.nombres(jugador.actividad)).toEqual({
			verbo: 'read the fletcher\'s handbook', gerundio: 'Reading the fletcher\'s handbook',
		});
		avanzarMientrasHaga();

		expect(jugador.actividad).toBeUndefined();
		expect(conoceReceta(jugador, receta('arrows'))).toBe(true);
		expect(conoceReceta(jugador, receta('short_bow'))).toBe(true);
		expect(jugador.inventarioComp.items).toContain(libro);
		expect(aprendidas).toEqual([{ actor: jugador, recetas: [receta('arrows'), receta('short_bow')], libro }]);
	});

	test('con INT 14 | tarda menos', () => {
		const libro = darle('fletchers_handbook');
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'test', stat: 'INT', tipo: 'suma', valor: 4 });

		expect(duracionDeLectura(jugador, libro)).toBe(3000 * SEGUNDO);
	});

	test('sin lecturaComp | no hay nada que aprender', () => {
		expect(motivoParaNoLeer(jugador, darle('bread'))).toBe('There\'s nothing to learn from it.');
	});

	test('si ya conoce todo lo que enseña | You already know everything in it.', () => {
		const libro = darle('herbal');
		aprenderRecetas(jugador, libro.lecturaComp.recetas);

		expect(motivoParaNoLeer(jugador, libro)).toBe('You already know everything in it.');
	});

	test('a oscuras | no se puede empezar', () => {
		usarLuzNatural(() => 0);
		calcularFOV(jugador);
		const libro = darle('fletchers_handbook');

		expect(motivoParaNoLeer(jugador, libro)).toBe('It\'s too dark to read.');
		expect(leer(libro)).toBe(false);
	});

	test('si se apaga la luz a mitad | se pausa con el motivo, y retomarla con luz sigue con el progreso', () => {
		const libro = darle('fletchers_handbook');
		leer(libro);
		for (let i = 0; i < 5; i++) EventManager.avanzar({ pasosDeActividad: 20 });
		usarLuzNatural(() => 0);
		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe('It\'s too dark to read.');
		const transcurrido = jugador.actividad.transcurrido;
		expect(transcurrido).toBeGreaterThan(0);
		expect(Actividades.retomar(jugador)).toBe(false);

		usarLuzNatural(() => 1);
		expect(Actividades.retomar(jugador)).toBe(true);
		expect(jugador.actividad.transcurrido).toBe(transcurrido);
		avanzarMientrasHaga();
		expect(conoceReceta(jugador, receta('short_bow'))).toBe(true);
	});

	test('si suelta el libro | se pausa: no lo lleva', () => {
		const libro = darle('fletchers_handbook');
		leer(libro);
		EventManager.avanzar({ pasosDeActividad: 20 });
		jugador.inventarioComp.items.length = 0;
		tile(10, 10).agregarItem(libro);
		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe('You aren\'t carrying it.');
	});

	test('un actor que no sabe leer | no puede leer un libro, pero sí estudiar el patrón', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(12, 12).actor = goblin;
		const libro = EntidadFactory.crearItem('fletchers_handbook' as IdEntidad);
		const patron = EntidadFactory.crearItem('leather_armor_pattern' as IdEntidad);

		expect(motivoParaNoLeer(goblin, libro)).toBe('You can\'t read.');
		expect(motivoParaNoLeer(goblin, patron)).toBeUndefined();
	});

	test('guardar y cargar con una lectura pausada a la mitad | retomarla da lo mismo que no haber guardado', () => {
		const libro = darle('herbal');
		leer(libro);
		for (let i = 0; i < 5; i++) EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toEqual({
			id: 'leer', item: libro.idInstancia, recurso: 'herbal',
			duracion: 1800 * SEGUNDO, transcurrido: jugador.actividad.transcurrido, pausa: 'you stopped',
		});
		EventManager.quitar(jugador);
		tile(10, 10).actor = null;
		tile(10, 10).actor = copia;
		EventManager.agregar(copia);
		jugador = copia as Actor;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(conoceReceta(jugador, receta('yarrow_poultice'))).toBe(true);
	});

});
