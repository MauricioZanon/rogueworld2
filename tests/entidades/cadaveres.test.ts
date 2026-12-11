import Acciones from '../../src/entidades/acciones/Acciones';
import { accionesPosibles, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Morir from '../../src/entidades/acciones/Morir';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { duracionDeRecoleccion, motivoParaNoRecolectar, recursoDe } from '../../src/entidades/recoleccion';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Skills } from '../../src/entidades/skills/Skills';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** Los cadáveres y carnear (spec `specs/archivo/fauna-y-caza.md`, punto 2). En `z = 1`, todo pared salvo lo excavado. */

function darle(id: IdEntidad, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

function cuantos(id: string, items: readonly Item[]): number {
	return items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
}

/** Un animal muerto en el tile: deja su cadáver. */
function cadaverEn(id: IdEntidad, x: number, y: number): Tile {
	const animal = actorEn(id, x, y);
	Morir(animal);
	return tile(x, y);
}

function avanzarMientrasHaga(): void {
	for (let i = 0; i < 5000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

function carnear(elTile: Tile): boolean {
	EventManager.avanzar();
	return ejecutarAccion(jugador, elTile, 'recolectar');
}

let jugador: Actor;
let recolecciones: EventosDeJuego['recolectar'][];

beforeEach(() => {
	RNG.setSemilla('carnear');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 20, 20);
	jugador = actorEn('jugador', 10, 10);
	jugador.inventarioComp.items.length = 0;
	calcularFOV(jugador);
	recolecciones = [];
	Eventos.suscribir('recolectar', (datos) => recolecciones.push(datos));
});

describe('el cadáver al morir (CAD-1)', () => {

	test('un ciervo | deja su cadáver en el tile', () => {
		const elTile = cadaverEn('ciervo', 11, 10);

		expect(elTile.actor).toBeNull();
		expect(elTile.items.map((item) => item.id)).toEqual(['cadaver_ciervo']);
	});

	test('un goblin | deja su cadáver debajo de lo que llevaba', () => {
		const elTile = cadaverEn('goblin', 11, 10);

		expect(elTile.items[0].id).toBe('cadaver_goblin');
		expect(elTile.items.map((item) => item.id)).toEqual(expect.arrayContaining(['moneda', 'daga_oxidada']));
		expect(elTile.itemDeArriba.id).not.toBe('cadaver_goblin');
	});

	test('un esqueleto | no deja cadáver', () => {
		const elTile = cadaverEn('esqueleto', 11, 10);

		expect(elTile.items.map((item) => item.id)).not.toContain(expect.stringMatching(/^cadaver/));
	});

	test('matarlo de un golpe | también deja el cadáver', () => {
		const conejo = actorEn('conejo', 11, 10);
		EventManager.quitar(conejo);
		conejo.statsComp.salud.actual = 1;
		Acciones.atacar(jugador, tile(11, 10), { acierto: () => 0, daño: () => 4, critico: () => 0.99 });

		expect(tile(11, 10).itemDeArriba.id).toBe('cadaver_conejo');
	});

});

describe('el cadáver como recurso (CAD-2)', () => {

	test('un cadáver de ciervo | es el recurso del tile, con el item', () => {
		const elTile = cadaverEn('ciervo', 11, 10);

		expect(recursoDe(elTile)).toMatchObject({ parte: 'item', item: elTile.items[0], recoleccion: { accion: 'Butcher the deer corpse' } });
	});

	test('un cadáver sobre un arbusto de bayas | primero el cadáver; carneado, el arbusto', () => {
		const elTile = tile(11, 10);
		elTile.terreno = EntidadFactory.obtenerDefinicion('piso_pasto');
		elTile.feature = EntidadFactory.obtenerDefinicion('arbusto_bayas');
		elTile.agregarItem(EntidadFactory.crearItem('cadaver_conejo' as IdEntidad));

		expect(recursoDe(elTile).parte).toBe('item');
		elTile.quitarItem(elTile.items[0]);
		expect(recursoDe(elTile).parte).toBe('feature');
	});

	test('el cadáver de un goblin | no es un recurso (sigue el del terreno, si hay)', () => {
		const elTile = cadaverEn('goblin', 11, 10);

		expect(recursoDe(elTile)).toBeNull();
	});

	test('un cadáver debajo de otros items | sigue siendo el recurso', () => {
		const elTile = cadaverEn('ciervo', 11, 10);
		elTile.agregarItem(EntidadFactory.crearItem('piedra', 2));

		expect(recursoDe(elTile).item.id).toBe('cadaver_ciervo');
	});

});

describe('carnear (CAD-3)', () => {

	test('sin nada que corte | no se puede, y el motivo nombra un ejemplo', () => {
		const elTile = cadaverEn('ciervo', 11, 10);

		expect(motivoParaNoRecolectar(jugador, elTile)).toBe('You need something to cut with, like a rusty dagger.');
	});

	test('con una daga | dura lo que dicen los datos', () => {
		darle('daga_oxidada');
		const { recoleccion } = Definiciones.obtener('cadaver_ciervo');

		expect(duracionDeRecoleccion(jugador, recoleccion)).toBe(1800 * 1000);
	});

	test('en accionesPosibles | Butcher the deer corpse, en el tile de al lado y en el propio', () => {
		darle('daga_oxidada');
		const alLado = cadaverEn('ciervo', 11, 10);
		const propio = tile(10, 10);
		propio.agregarItem(EntidadFactory.crearItem('cadaver_conejo' as IdEntidad));

		expect(accionesPosibles(jugador, alLado).find((accion) => accion.id === 'recolectar')).toEqual({ id: 'recolectar', texto: 'Butcher the deer corpse' });
		expect(accionesPosibles(jugador, propio).find((accion) => accion.id === 'recolectar')).toEqual({ id: 'recolectar', texto: 'Butcher the rabbit corpse' });
	});

	test('al terminar | el cadáver desaparece, da carne, cuero y huesos y practica recoleccion', () => {
		darle('daga_oxidada');
		const elTile = cadaverEn('ciervo', 11, 10);

		expect(carnear(elTile)).toBe(true);
		avanzarMientrasHaga();

		expect(elTile.items).toHaveLength(0);
		expect(recolecciones).toHaveLength(1);
		const recibido = [...recolecciones[0].obtenidos, ...recolecciones[0].enElSuelo];
		expect(cuantos('carne_cruda', recibido)).toBeGreaterThanOrEqual(6);
		expect(cuantos('cuero', recibido)).toBe(2);
		expect(cuantos('hueso', recibido)).toBeGreaterThanOrEqual(3);
		expect(cuantos('carne_cruda', jugador.inventarioComp.items)).toBe(cuantos('carne_cruda', recolecciones[0].obtenidos));
		expect(Skills.experiencia(jugador, 'recoleccion')).toBeGreaterThan(0);
	});

	test('un cadáver debajo de otros items | se carnea ese y quedan los otros', () => {
		darle('daga_oxidada');
		const elTile = cadaverEn('goblin', 11, 10);
		const cantidadAntes = elTile.items.length;
		elTile.agregarItem(EntidadFactory.crearItem('cadaver_conejo' as IdEntidad));
		elTile.agregarItem(EntidadFactory.crearItem('piedra', 2));

		carnear(elTile);
		avanzarMientrasHaga();

		expect(elTile.items.map((item) => item.id)).not.toContain('cadaver_conejo');
		expect(elTile.items).toHaveLength(cantidadAntes + 1);
	});

	test('si se llevan el cadáver | se pausa con el motivo', () => {
		darle('daga_oxidada');
		const elTile = cadaverEn('ciervo', 11, 10);
		carnear(elTile);
		EventManager.avanzar({ pasosDeActividad: 3 });
		elTile.quitarItem(elTile.items[0]);
		EventManager.avanzar({ pasosDeActividad: 3 });

		expect(jugador.actividad.pausa).toBe('The deer corpse is gone.');
		expect(Actividades.motivoParaRetomar(jugador)).toBe('The deer corpse is gone.');
	});

	test('si cambian el cadáver por otro de la misma especie | sigue', () => {
		darle('daga_oxidada');
		const elTile = cadaverEn('ciervo', 11, 10);
		carnear(elTile);
		EventManager.avanzar({ pasosDeActividad: 3 });
		elTile.quitarItem(elTile.items[0]);
		elTile.agregarItem(EntidadFactory.crearItem('cadaver_ciervo' as IdEntidad));
		avanzarMientrasHaga();

		expect(jugador.actividad).toBeUndefined();
		expect(elTile.items).toHaveLength(0);
	});

	test('guardar y cargar con la carneada pausada | retomarla da lo mismo', () => {
		darle('daga_oxidada');
		const elTile = cadaverEn('conejo', 11, 10);
		carnear(elTile);
		EventManager.avanzar({ pasosDeActividad: 5 });
		Actividades.detener(jugador);
		const guardado = JSON.parse(JSON.stringify(serializar(jugador)));

		const copia = deserializar(guardado);

		expect(copia.actividad).toEqual(jugador.actividad);
		expect(copia.actividad.recurso).toBe('cadaver_conejo');
		expect(copia.actividad.parte).toBe('item');
	});

});
