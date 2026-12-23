import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { monedasDe } from '../../src/entidades/comercio';
import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { TIEMPO_DE_LECCION, duracionDeLeccion, leccionesDe, precioDeLeccion, precioDeReceta } from '../../src/entidades/maestros';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Skills, experienciaParaNivel } from '../../src/entidades/skills/Skills';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Los maestros (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, punto 5). */

let jugador: Actor;
let herrero: Actor;

beforeEach(() => {
	RNG.setSemilla('maestros');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	excavarArea(0, 0, 20, 10);
	jugador = actorEn('player', 5, 5);
	herrero = actorEn('blacksmith', 6, 5);
	EventManager.quitar(herrero);
});

function darMonedas(cantidad: number): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem('coin', cantidad));
}

/** El jugador hace su actividad hasta que termina (o se pausa), como el `EventManager` en cada turno. */
function hastaTerminar(): void {
	for (let i = 0; i < 100_000 && jugador.actividad && !jugador.actividad.pausa; i++) {
		Actividades.continuar(jugador);
		Actividades.avanzar(jugador, 1000);
	}
}

describe('Lo que enseña un maestro (MAE-1)', () => {

	test('el herrero | sus recetas con precio y la herrería al nivel siguiente', () => {
		darMonedas(200);

		const lecciones = leccionesDe(herrero, jugador);

		expect(lecciones.map((leccion) => (leccion.tipo === 'receta' ? [leccion.receta.id, leccion.precio] : leccion.tipo === 'skill' ? [leccion.skill.id, leccion.nivel, leccion.precio] : [leccion.hechizo.id, leccion.precio])))
			.toEqual([
				['hammer', 20], ['axe', 30], ['pickaxe', 30], ['short_sword', 40],
				// Hasta el escalón II (LIBR-3 de `specs/archivo/60-materiales-y-equipo.md`).
				['bronze_ingot', 20], ['bronze_helm', 30], ['iron_saw', 30], ['iron_mace', 40], ['iron_spear', 30], ['iron_arrows', 30], ['bolts', 30],
				['throwing_axes', 30], ['kite_shield', 40], ['crossbow', 40], ['chain_coif', 40], ['chain_leggings', 50],
				['smithing', 1, 15],
			]);
		expect(lecciones.every((leccion) => leccion.motivo === undefined)).toBe(true);
	});

	test('una receta conocida | con motivo', () => {
		darMonedas(200);
		jugador.recetasAprendidas = ['hammer'];

		expect(leccionesDe(herrero, jugador)[0].motivo).toBe('You already know it.');
	});

	test('una skill en el nivel que enseña | con motivo', () => {
		darMonedas(200);
		jugador.skills = { smithing: experienciaParaNivel(3) };

		expect(leccionesDe(herrero, jugador).slice(-1)[0].motivo).toBe('The blacksmith can\'t teach you more smithing.');
	});

	test('sin monedas | con motivo', () => {
		expect(leccionesDe(herrero, jugador)[0].motivo).toBe('You need 20 coins; you have 0.');
	});

	test('precios y duración', () => {
		expect(precioDeReceta(RegistroDeRecetas.obtener('short_sword'))).toBe(40);
		expect(precioDeLeccion(2)).toBe(30);
		expect(duracionDeLeccion(jugador, 2)).toBe(2 * TIEMPO_DE_LECCION);
	});

});

describe('Aprender una receta (MAE-2)', () => {

	test('paga y la aprende, en el acto', () => {
		darMonedas(25);
		const avisos: unknown[] = [];
		Eventos.suscribir('aprenderRecetas', (datos) => avisos.push(datos));

		expect(Acciones.aprenderReceta(jugador, herrero, 'hammer')).toBe(true);

		expect(conoceReceta(jugador, RegistroDeRecetas.obtener('hammer'))).toBe(true);
		expect(monedasDe(jugador)).toBe(5);
		expect(monedasDe(herrero)).toBe(20);
		expect(avisos).toEqual([{ actor: jugador, recetas: [RegistroDeRecetas.obtener('hammer')], maestro: herrero }]);
	});

	test('una conocida o sin monedas | no hace nada', () => {
		darMonedas(10);

		expect(Acciones.aprenderReceta(jugador, herrero, 'hammer')).toBe(false);
		expect(monedasDe(jugador)).toBe(10);
		jugador.recetasAprendidas = ['hammer'];
		darMonedas(100);
		expect(Acciones.aprenderReceta(jugador, herrero, 'hammer')).toBe(false);
		expect(monedasDe(jugador)).toBe(110);
	});

});

describe('Una lección (MAE-3)', () => {

	test('paga, dura lo que dice y sube la skill un nivel', () => {
		darMonedas(15);
		const subidas: unknown[] = [];
		Eventos.suscribir('skillSubio', ({ nivel }) => subidas.push(nivel));

		expect(Acciones.tomarLeccion(jugador, herrero, 'smithing')).toBe(true);

		expect(monedasDe(jugador)).toBe(0);
		expect(jugador.actividad).toMatchObject({ id: 'leccion', recurso: 'smithing', nivel: 1, duracion: TIEMPO_DE_LECCION });
		hastaTerminar();
		expect(jugador.actividad).toBeUndefined();
		expect(Skills.nivel(jugador, 'smithing')).toBe(1);
		expect(subidas).toEqual([1]);
	});

	test('con más INT | dura menos', () => {
		const listo = EntidadFactory.crearEntidad('player', { atributos: { INT: 4 } });

		expect(duracionDeLeccion(listo, 1)).toBeLessThan(TIEMPO_DE_LECCION);
	});

	test('pausada y retomada | no vuelve a pagar', () => {
		darMonedas(40);
		Acciones.tomarLeccion(jugador, herrero, 'smithing');
		Actividades.continuar(jugador);
		Actividades.avanzar(jugador, 1000);

		Actividades.detener(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		hastaTerminar();

		expect(monedasDe(jugador)).toBe(25);
		expect(Skills.nivel(jugador, 'smithing')).toBe(1);
	});

	test('con un enemigo a la vista | no empieza ni paga', () => {
		darMonedas(40);
		actorEn('goblin', 9, 5);
		calcularFOV(jugador);

		expect(Acciones.tomarLeccion(jugador, herrero, 'smithing')).toBe(false);
		expect(monedasDe(jugador)).toBe(40);
	});

	test('guardar y cargar | conserva la lección en curso', () => {
		darMonedas(40);
		Acciones.tomarLeccion(jugador, herrero, 'smithing');
		Actividades.continuar(jugador);
		Actividades.avanzar(jugador, 1000);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toEqual({ id: 'leccion', transcurrido: 1000, duracion: TIEMPO_DE_LECCION, recurso: 'smithing', nivel: 1 });
	});

});
