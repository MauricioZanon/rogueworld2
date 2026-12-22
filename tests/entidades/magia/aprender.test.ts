import Acciones from '../../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles } from '../../../src/entidades/acciones/accionesPosibles';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import Actor from '../../../src/entidades/Actor';
import { monedasDe } from '../../../src/entidades/comercio';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import Item from '../../../src/entidades/Item';
import { duracionDeLectura, motivoParaNoLeer } from '../../../src/entidades/lectura';
import { leccionDe, precioDeHechizo } from '../../../src/entidades/maestros';
import { aprenderHechizos, conoceHechizo, hechizosConocidos, motivoParaAprenderHechizo } from '../../../src/entidades/magia/conocimiento';
import { motivoParaLanzar, potenciaDe } from '../../../src/entidades/magia/hechizos';
import { comoLanzar, hechizosDisponibles } from '../../../src/entidades/magia/pergaminos';
import { RegistroDeHechizos } from '../../../src/entidades/magia/RegistroDeHechizos';
import { TIEMPO_EN_EL_SANTUARIO, duracionDeMeditar, motivoParaMeditar } from '../../../src/entidades/magia/santuarios';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { experienciaParaNivel } from '../../../src/entidades/skills/niveles';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import Tile from '../../../src/mapa/Tile';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../../src/utils/FOV/luz';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, excavarArea, tile } from '../AI-states/mapaDePrueba';

/** Conocer y aprender hechizos (spec `specs/archivo/35-aprender-hechizos.md`, puntos 1 a 4). En `z = 1`, todo pared salvo lo excavado. */

conTodoIluminado();

const MINUTO = 60 * 1000;
const SALE_BIEN = { lanzar: 0 };

function conAtributo(actor: Actor, stat: 'INT' | 'WIS' | 'CON', valor: number): void {
	Stats.agregarModificador(actor, { fuente: `test:${ stat }`, nombre: 'test', stat, tipo: 'suma', valor: valor - Stats.valor(actor, stat) });
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function escuchar<T extends keyof EventosDeJuego>(tipo: T): EventosDeJuego[T][] {
	const eventos: EventosDeJuego[T][] = [];
	Eventos.suscribir(tipo, (datos) => eventos.push(datos));
	return eventos;
}

function conEscuela(actor: Actor, escuela: string, nivel: number): void {
	actor.skills[escuela] = experienciaParaNivel(nivel);
}

function leer(item: Item): boolean {
	EventManager.avanzar();
	return Actividades.empezar(jugador, 'leer', { item: item.idInstancia, recurso: item.id });
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 40000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

/** Sin hambre, sed ni cansancio: una actividad larga no se pausa porque empeora una necesidad. */
function sinNecesidades(actor: Actor): void {
	Object.keys(actor.carencias ?? {}).forEach((id) => {
		actor.carencias[id] = 0;
	});
}

function ponerSantuario(id: string, x: number, y: number): Tile {
	const lugar = tile(x, y);
	lugar.feature = EntidadFactory.obtenerDefinicion(id as IdEntidad);
	return lugar;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('aprender hechizos');
	Mapa.reiniciar();
	EventManager.reiniciar();
	// Estos tests miden las actividades de a un paso: los pasos grandes están en `pasosGrandes.test.ts`.
	EventManager.usarPasosGrandes(false);
	Eventos.reiniciar();
	Tiempo.reiniciar();
	excavarArea(0, 0, 14, 10);
	jugador = actorEn('player', 2, 5);
	jugador.inventarioComp.items.length = 0;
	conAtributo(jugador, 'INT', 10);
	conAtributo(jugador, 'WIS', 10);
	sinNecesidades(jugador);
	calcularFOV(jugador);
});

describe('conocer hechizos (CONH-2 a CONH-4)', () => {

	test('el aprendiz conoce luz y chispa; el vagabundo, ninguno', () => {
		const aprendiz = EntidadFactory.crearEntidad('player', { trasfondo: 'apprentice' });
		const vagabundo = EntidadFactory.crearEntidad('player', { trasfondo: 'wanderer' });

		expect(hechizosConocidos(aprendiz).map(({ id }) => id)).toEqual(['light', 'kindle']);
		expect(conoceHechizo(aprendiz, 'light')).toBe(true);
		expect(hechizosConocidos(vagabundo)).toEqual([]);
	});

	test('aprenderHechizos | lo enseña y avisa una vez; volver a enseñarlo no hace nada', () => {
		const eventos = escuchar('aprenderHechizos');

		expect(aprenderHechizos(jugador, ['light']).map(({ id }) => id)).toEqual(['light']);
		expect(aprenderHechizos(jugador, ['light'])).toEqual([]);

		expect(jugador.hechizosAprendidos).toEqual(['light']);
		expect(eventos).toHaveLength(1);
		expect(eventos[0].hechizos.map(({ id }) => id)).toEqual(['light']);
		expect(motivoParaAprenderHechizo(jugador, RegistroDeHechizos.obtener('light'))).toBe('You already know it.');
	});

	test('sin el nivel de la escuela | no se aprende y el motivo lo dice', () => {
		const bola = RegistroDeHechizos.obtener('fireball');

		expect(motivoParaAprenderHechizo(jugador, bola)).toBe('You need elements 2 to learn fireball.');
		expect(aprenderHechizos(jugador, ['fireball'])).toEqual([]);

		conEscuela(jugador, 'elements', 2);
		expect(motivoParaAprenderHechizo(jugador, bola)).toBeUndefined();
		expect(aprenderHechizos(jugador, ['fireball'])).toHaveLength(1);
	});

	test('un id que no existe | lanza un error que lo nombra', () => {
		expect(() => aprenderHechizos(jugador, ['luzz'])).toThrow('Hechizo desconocido: luzz');
	});

});

describe('lanzar de memoria (CONH-5 a CONH-7)', () => {

	test('un hechizo conocido | se lanza sin pergamino, sin saber leer y a oscuras', () => {
		const analfabeto = EntidadFactory.crearEntidad('player', { traits: ['illiterate'] });
		EventManager.quitar(analfabeto);
		tile(4, 5).actor = analfabeto;
		analfabeto.hechizosAprendidos = ['light'];
		aprenderHechizos(jugador, ['light']);
		usarLuzNatural(() => 0);

		expect(motivoParaLanzar(jugador, { hechizo: 'light' })).toBeUndefined();
		expect(motivoParaLanzar(analfabeto, { hechizo: 'light' })).toBeUndefined();
		expect(Acciones.lanzar(jugador, comoLanzar(jugador, 'light'), undefined, SALE_BIEN)).toBe(true);
	});

	test('uno desconocido sin pergamino | no se lanza', () => {
		expect(motivoParaLanzar(jugador, { hechizo: 'light' })).toBe('You don\'t know that spell.');
	});

	test('conocerlo y llevar el pergamino | lo lanza de memoria y el pergamino queda', () => {
		const pergamino = darle('scroll_of_light', 2);
		aprenderHechizos(jugador, ['light']);

		const como = comoLanzar(jugador, 'light');
		expect(como.pergamino).toBeUndefined();
		expect(Acciones.lanzar(jugador, como, undefined, SALE_BIEN)).toBe(true);
		expect(pergamino.cantidad).toBe(2);
	});

	test('sin conocerlo | comoLanzar usa la primera pila de sus pergaminos', () => {
		const pergamino = darle('scroll_of_light');

		expect(comoLanzar(jugador, 'light')).toEqual({ hechizo: 'light', pergamino });
	});

	test('hechizosDisponibles | los conocidos primero y después los pergaminos de los que no conoce', () => {
		darle('scroll_of_fire_dart', 3);
		const luz = darle('scroll_of_light', 2);
		aprenderHechizos(jugador, ['kindle', 'light']);

		const disponibles = hechizosDisponibles(jugador);

		expect(disponibles.map(({ hechizo, conocido, cantidad }) => [hechizo.id, conocido, cantidad])).toEqual([
			['kindle', true, 0],
			['light', true, 2],
			['fire_dart', false, 3],
		]);
		expect(disponibles[1].pergamino).toBeUndefined();
		expect(luz.cantidad).toBe(2);
	});

	test('con la escuela en 2 | el dardo de fuego con una tirada de 5 hace 6 de daño; curar heridas cura 10', () => {
		conEscuela(jugador, 'elements', 2);
		conEscuela(jugador, 'life', 2);
		aprenderHechizos(jugador, ['fire_dart', 'mend_wounds']);
		expect(potenciaDe(jugador, RegistroDeHechizos.obtener('fire_dart'))).toBeCloseTo(1.2);
		const goblin = actorEn('goblin', 4, 5);
		EventManager.quitar(goblin);
		conAtributo(goblin, 'CON', 40);
		goblin.statsComp.salud.actual = Stats.valor(goblin, 'saludMaxima');
		calcularFOV(jugador);
		const alcanzo = escuchar('hechizoAlcanzo');

		const tirada = jest.spyOn(RNG, 'getRandomEntre').mockReturnValue(5);
		try {
			expect(Acciones.lanzar(jugador, { hechizo: 'fire_dart' }, tile(4, 5), SALE_BIEN)).toBe(true);
		} finally {
			tirada.mockRestore();
		}
		jugador.statsComp.salud.actual = 1;
		Acciones.lanzar(jugador, { hechizo: 'mend_wounds' }, undefined, SALE_BIEN);

		expect(alcanzo.map(({ daño, curado }) => [daño, curado])).toEqual([[6, 0], [0, 10]]);
	});

});

describe('guardar y cargar (CONH-8)', () => {

	test('conserva los hechizos aprendidos', () => {
		aprenderHechizos(jugador, ['light', 'daze']);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.hechizosAprendidos).toEqual(['light', 'daze']);
		expect(conoceHechizo(copia, 'daze')).toBe(true);
	});

	test('sin hechizos aprendidos | no guarda el campo', () => {
		expect(serializar(jugador)).not.toHaveProperty('hechizosAprendidos');
	});

	test('un hechizo que ya no existe | un error que lo nombra', () => {
		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		datos.hechizosAprendidos = ['hechizo_viejo'];

		expect(() => deserializar(datos)).toThrow(/hechizo_viejo/);
	});

});

describe('leer grimorios y estudiar pergaminos (punto 2)', () => {

	// Calor interior, desde las barreras mágicas (BMC-3 de `specs/archivo/37-barreras-magicas.md`).
	test('el grimorio de los elementos | enseña luz, chispa, dardo de fuego y calor interior, no la ráfaga; queda; con elementos 1, la enseña', () => {
		const grimorio = darle('tome_of_the_elements');
		const eventos = escuchar('aprenderHechizos');

		expect(leer(grimorio)).toBe(true);
		avanzarMientrasHaga();

		expect(jugador.hechizosAprendidos).toEqual(['light', 'kindle', 'fire_dart', 'inner_warmth']);
		expect(eventos).toHaveLength(1);
		expect(eventos[0].libro).toBe(grimorio);
		expect(jugador.inventarioComp.items).toContain(grimorio);
		expect(motivoParaNoLeer(jugador, grimorio)).toBe('You need elements 1 to learn frost blast.');

		conEscuela(jugador, 'elements', 1);
		sinNecesidades(jugador);
		expect(leer(grimorio)).toBe(true);
		avanzarMientrasHaga();
		expect(conoceHechizo(jugador, 'frost_blast')).toBe(true);
		expect(motivoParaNoLeer(jugador, grimorio)).toBe('You already know everything in it.');
	});

	test('estudiar un pergamino de luz | 20 minutos con INT 10, lo enseña y gasta uno de la pila', () => {
		const pergamino = darle('scroll_of_light', 2);
		const eventos = escuchar('aprenderHechizos');

		expect(duracionDeLectura(jugador, pergamino)).toBe(20 * MINUTO);
		expect(leer(pergamino)).toBe(true);
		avanzarMientrasHaga();

		expect(conoceHechizo(jugador, 'light')).toBe(true);
		expect(pergamino.cantidad).toBe(1);
		expect(eventos[0].libro?.id).toBe('scroll_of_light');
		expect(motivoParaNoLeer(jugador, pergamino)).toBe('You already know everything in it.');
	});

	test('un pergamino más difícil | tarda un minuto más por punto de dificultad', () => {
		expect(duracionDeLectura(jugador, darle('scroll_of_tremor'))).toBe(50 * MINUTO);
	});

	test('a oscuras o sin saber leer | no se puede', () => {
		const pergamino = darle('scroll_of_light');
		usarLuzNatural(() => 0);
		expect(motivoParaNoLeer(jugador, pergamino)).toBe('It\'s too dark to read.');

		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		expect(motivoParaNoLeer(goblin, pergamino)).toBe('You can\'t read.');
	});

	test('guardar y cargar con el estudio a la mitad | retomarlo da lo mismo que no haber guardado', () => {
		const pergamino = darle('scroll_of_light', 2);
		leer(pergamino);
		for (let i = 0; i < 5; i++) EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toMatchObject({ id: 'leer', item: pergamino.idInstancia, transcurrido: jugador.actividad.transcurrido });
		EventManager.quitar(jugador);
		tile(2, 5).actor = null;
		tile(2, 5).actor = copia;
		EventManager.agregar(copia);
		jugador = copia as Actor;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(conoceHechizo(jugador, 'light')).toBe(true);
		expect(jugador.inventarioComp.items.find(({ id }) => id === 'scroll_of_light')?.cantidad).toBe(1);
	});

});

describe('maestros de hechizos (punto 3)', () => {

	let curandero: Actor;

	beforeEach(() => {
		curandero = actorEn('healer', 3, 5);
		EventManager.quitar(curandero);
	});

	test('el curandero enseña curar heridas a 40 monedas | la enseña, pasa las monedas y avisa con el maestro', () => {
		darle('coin', 50);
		const suyas = monedasDe(curandero);
		const eventos = escuchar('aprenderHechizos');

		expect(precioDeHechizo(RegistroDeHechizos.obtener('mend_wounds'))).toBe(40);
		expect(leccionDe(curandero, jugador, 'hechizo', 'mend_wounds')).toMatchObject({ precio: 40 });
		expect(leccionDe(curandero, jugador, 'hechizo', 'mend_wounds').motivo).toBeUndefined();
		expect(Acciones.aprenderHechizo(jugador, curandero, 'mend_wounds')).toBe(true);

		expect(conoceHechizo(jugador, 'mend_wounds')).toBe(true);
		expect(monedasDe(jugador)).toBe(10);
		expect(monedasDe(curandero)).toBe(suyas + 40);
		expect(eventos).toHaveLength(1);
		expect(eventos[0].maestro).toBe(curandero);
		expect(leccionDe(curandero, jugador, 'hechizo', 'mend_wounds').motivo).toBe('You already know it.');
		expect(Acciones.aprenderHechizo(jugador, curandero, 'mend_wounds')).toBe(false);
	});

	test('sin monedas suficientes | no se puede y dice por qué', () => {
		darle('coin', 10);

		expect(leccionDe(curandero, jugador, 'hechizo', 'mend_wounds').motivo).toMatch(/coins|afford/i);
		expect(Acciones.aprenderHechizo(jugador, curandero, 'mend_wounds')).toBe(false);
		expect(monedasDe(jugador)).toBe(10);
		expect(conoceHechizo(jugador, 'mend_wounds')).toBe(false);
	});

});

describe('santuarios (punto 4)', () => {

	test('junto al santuario de las llamas con elementos 2 | meditar dura una hora y enseña la bola de fuego', () => {
		const santuario = ponerSantuario('shrine_of_flame', 3, 5);
		conEscuela(jugador, 'elements', 2);
		const eventos = escuchar('aprenderHechizos');

		expect(motivoParaMeditar(jugador, santuario)).toBeUndefined();
		expect(duracionDeMeditar(jugador)).toBe(TIEMPO_EN_EL_SANTUARIO);
		expect(TIEMPO_EN_EL_SANTUARIO).toBe(60 * MINUTO);
		EventManager.avanzar();
		expect(Actividades.empezar(jugador, 'meditar', { origen: santuario.posicion, recurso: 'shrine_of_flame' })).toBe(true);
		expect(Actividades.nombres(jugador.actividad).gerundio).toBe('Meditating at the shrine of flame');
		avanzarMientrasHaga();

		expect(conoceHechizo(jugador, 'fireball')).toBe(true);
		expect(eventos.map(({ santuario: id }) => id)).toEqual(['shrine_of_flame']);
		expect(santuario.feature.id).toBe('shrine_of_flame');
		expect(motivoParaMeditar(jugador, santuario)).toBe('The shrine has nothing more to teach you.');
	});

	test('con elementos 1 | no se puede', () => {
		const santuario = ponerSantuario('shrine_of_flame', 3, 5);
		conEscuela(jugador, 'elements', 1);

		expect(motivoParaMeditar(jugador, santuario)).toBe('You need elements 2 to learn fireball.');
	});

	test('a dos tiles o sin santuario | no se puede', () => {
		const lejos = ponerSantuario('shrine_of_life', 4, 5);
		conEscuela(jugador, 'life', 1);

		expect(motivoParaMeditar(jugador, lejos)).toBe('You need to be next to the shrine.');
		expect(motivoParaMeditar(jugador, tile(3, 5))).toBe('There\'s no shrine there.');
	});

	test('a oscuras | se puede: no pide luz ni leer', () => {
		const santuario = ponerSantuario('shrine_of_life', 3, 5);
		conEscuela(jugador, 'life', 1);
		usarLuzNatural(() => 0);

		expect(motivoParaMeditar(jugador, santuario)).toBeUndefined();
	});

	test('si el santuario desaparece | se pausa', () => {
		const santuario = ponerSantuario('shrine_of_life', 3, 5);
		conEscuela(jugador, 'life', 1);
		EventManager.avanzar();
		Actividades.empezar(jugador, 'meditar', { origen: santuario.posicion, recurso: 'shrine_of_life' });
		EventManager.avanzar({ pasosDeActividad: 20 });
		santuario.feature = null;
		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe('The shrine is gone.');
	});

	test('accionesPosibles | ofrece meditar en el santuario de al lado y no es la acción por defecto', () => {
		const santuario = ponerSantuario('shrine_of_life', 3, 5);
		conEscuela(jugador, 'life', 1);

		const acciones = accionesPosibles(jugador, santuario);
		const meditar = acciones.find(({ id }) => id === 'meditar');

		expect(meditar).toEqual({ id: 'meditar', texto: 'Meditate at the shrine of life' });
		expect(accionPorDefecto(acciones)?.id).not.toBe('meditar');
	});

	test('guardar y cargar con la meditación a la mitad | retomarla la termina', () => {
		const santuario = ponerSantuario('shrine_of_life', 3, 5);
		conEscuela(jugador, 'life', 1);
		EventManager.avanzar();
		Actividades.empezar(jugador, 'meditar', { origen: santuario.posicion, recurso: 'shrine_of_life' });
		for (let i = 0; i < 5; i++) EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));
		EventManager.quitar(jugador);
		tile(2, 5).actor = null;
		tile(2, 5).actor = copia;
		EventManager.agregar(copia);
		jugador = copia as Actor;
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(conoceHechizo(jugador, 'renewal')).toBe(true);
	});

});
