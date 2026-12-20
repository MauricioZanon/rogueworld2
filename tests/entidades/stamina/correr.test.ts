import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import { SIN_ALIENTO, cambiarCorrer, corre, motivoParaNoCorrer } from '../../../src/entidades/correr';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { andaSigiloso, cambiarSigilo } from '../../../src/entidades/sigilo';
import { fijarStamina, staminaDe } from '../../../src/entidades/stamina';
import Mapa from '../../../src/mapa/Mapa';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { EventosDeJuego, Eventos } from '../../../src/utils/eventos/Eventos';
import { actualizarVision, calcularFOV } from '../../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../../src/utils/FOV/luz';
import RNG from '../../../src/utils/RNG/RNG';
import { actorEn, distancia, dondeEsta, excavarArea, local, tile, turno } from '../AI-states/mapaDePrueba';

/** Correr (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, punto 5) y alejarse de cada especie (punto 1). */

let jugador: Actor;
let avisos: EventosDeJuego['correr'][];

/** Un paso del jugador hacia el este. */
function paso(): boolean {
	const { x } = dondeEsta(jugador);
	return Acciones.avanzar(jugador, tile(x, 4), tile(x + 1, 4));
}

beforeEach(() => {
	RNG.setSemilla('correr');
	Mapa.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	usarLuzNatural(() => 1);
	excavarArea(0, 3, 160, 5);
	jugador = actorEn('player', 4, 4);
	jugador.inventarioComp.items = [];
	jugador.inventarioComp.equipo = {};
	avisos = [];
	Eventos.suscribir('correr', (datos) => avisos.push(datos));
});

afterEach(() => {
	usarLuzNatural(null);
});

describe('el modo correr (CORR-1 y CORR-3)', () => {

	test('prenderlo apaga andar sigiloso, y al revés', () => {
		cambiarSigilo(jugador, true);

		cambiarCorrer(jugador, true);
		expect([corre(jugador), andaSigiloso(jugador)]).toEqual([true, false]);

		cambiarSigilo(jugador, true);
		expect([corre(jugador), andaSigiloso(jugador)]).toEqual([false, true]);
	});

	test('montado | no se puede, y montar lo apaga', () => {
		const caballo = actorEn('horse' as IdEntidad, 5, 4);
		caballo.dueño = jugador.idInstancia;
		cambiarCorrer(jugador, true);

		expect(Acciones.montar(jugador, tile(5, 4))).toBe(true);

		expect(corre(jugador)).toBe(false);
		expect(motivoParaNoCorrer(jugador)).toBe('You can\'t run while riding.');
	});

	test('con un carro | no se puede', () => {
		tile(5, 4).feature = EntidadFactory.obtenerDefinicion('wooden_cart' as IdEntidad);
		expect(Acciones.engancharCarro(jugador, tile(5, 4))).toBe(true);

		expect(motivoParaNoCorrer(jugador)).toBe('You can\'t run with a cart.');
	});

	test('con 50 kg de 30 | no se puede; con 45, sí', () => {
		const piedras = agregarAlInventario(jugador, EntidadFactory.crearItem('stone', 90));
		expect(motivoParaNoCorrer(jugador)).toBeUndefined();

		piedras.juntar(EntidadFactory.crearItem('stone', 10));

		expect(motivoParaNoCorrer(jugador)).toBe('You\'re carrying too much to run.');
	});

	test('a oscuras | no se puede, salvo que se vea a 2 tiles o más', () => {
		usarLuzNatural(() => 0);
		expect(motivoParaNoCorrer(jugador)).toBe('It\'s too dark to run.');

		const elfo = EntidadFactory.crearEntidad('player', { raza: 'elf' });
		tile(8, 4).actor = elfo;
		expect(motivoParaNoCorrer(elfo)).toBeUndefined();
	});

	test('sin stamina | no se puede', () => {
		fijarStamina(jugador, 0);

		expect(motivoParaNoCorrer(jugador)).toBe('You\'re out of breath.');
	});

	test('guardar y cargar | sigue corriendo', () => {
		cambiarCorrer(jugador, true);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(corre(copia)).toBe(true);
		cambiarCorrer(jugador, false);
		expect(serializar(jugador).corriendo).toBeUndefined();
	});

});

describe('dar un paso corriendo (CORR-2)', () => {

	test('cuesta la mitad, gasta 3 y se oye a 6 tiles; caminando, 1, 0,5 y 2 tiles', () => {
		const radios: number[] = [];
		Eventos.suscribir('ruido', ({ radio }) => radios.push(radio));

		expect(paso()).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
		expect(staminaDe(jugador)).toBe(49.5);

		cambiarCorrer(jugador, true);
		expect(paso()).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(0.5);
		expect(staminaDe(jugador)).toBe(46.5);

		expect(radios).toEqual([2, 6]);
	});

	test('al llegar a 0 | deja de correr, avisa por qué y deja el camino del clic', () => {
		fijarStamina(jugador, 5);
		cambiarCorrer(jugador, true);
		jugador.movimientoComp.path = [tile(7, 4), tile(8, 4)];

		paso();
		expect(corre(jugador)).toBe(true);
		paso();

		expect(corre(jugador)).toBe(false);
		expect(avisos[avisos.length - 1]).toEqual({ actor: jugador, corre: false, motivo: 'stamina' });
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('si se apaga la luz | deja de correr y da el paso caminando', () => {
		cambiarCorrer(jugador, true);
		usarLuzNatural(() => 0);

		expect(paso()).toBe(true);

		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
		expect(avisos[avisos.length - 1]).toEqual({ actor: jugador, corre: false, motivo: 'oscuridad' });
	});

});

describe('viajar corriendo (CORR-5)', () => {

	test('gasta stamina y se detiene solo, sin correr, al agotarse', () => {
		calcularFOV(jugador);
		cambiarCorrer(jugador, true);
		jugador.actividad = { id: 'viajar', transcurrido: 0, origen: local(150, 4), camino: Array.from({ length: 146 }, (_, i) => local(5 + i, 4)) };
		const motivos: string[] = [];
		Eventos.suscribir('actividadInterrumpida', ({ motivo }) => motivos.push(motivo));

		let pasos = 0;
		while (Actividades.enCurso(jugador) && pasos < 60) {
			EventManager.avanzar({ pasosDeActividad: 1 });
			pasos++;
		}

		expect(motivos).toEqual([SIN_ALIENTO]);
		expect(corre(jugador)).toBe(false);
		expect(staminaDe(jugador)).toBeLessThan(5);
		expect(distancia(jugador, { posicion: local(4, 4) } as Actor)).toBe(17);
	});

});

describe('la IA que huye (CORR-4)', () => {

	test('corre hasta estar agitada, sin avisar; después camina', () => {
		const ciervo = actorEn('deer', 6, 4);
		calcularFOV(ciervo);
		ciervo.aiComp.sospecha = 100;
		ciervo.aiComp.estadoActual = 'flee';

		turno(ciervo);
		expect(ciervo.aiComp.multiplicadorDeCosto).toBe(0.5);
		expect(ciervo.corriendo).toBeUndefined();

		fijarStamina(ciervo, 2);
		ciervo.aiComp.multiplicadorDeCosto = 1;
		calcularFOV(ciervo);
		turno(ciervo);
		expect(ciervo.aiComp.multiplicadorDeCosto).toBe(1);
		expect(avisos).toEqual([]);
	});

});

describe('alejarse (los criterios de los puntos 1 y 5)', () => {

	/** El jugador huye hacia el este por el pasillo, de alguien que lo persigue desde 3 tiles; devuelve la distancia en cada turno. */
	function huir(id: IdEntidad, turnos: number, corriendo: boolean): number[] {
		const perseguidor = actorEn(id, 2, 4);
		tile(4, 4).actor = null;
		tile(5, 4).actor = jugador;
		perseguidor.aiComp.sospecha = 100;
		// No muere: solo importa la distancia.
		jugador.statsComp.salud.actual = 1e6;
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		EventManager.agregar(perseguidor);
		if (corriendo) cambiarCorrer(jugador, true);
		const distancias: number[] = [];
		for (let i = 0; i < turnos; i++) {
			EventManager.avanzar();
			EventManager.accionDelJugador(() => paso());
			actualizarVision(jugador);
			distancias.push(distancia(jugador, perseguidor));
		}
		return distancias;
	}

	test('de un zombi | caminando, se separa', () => {
		const distancias = huir('zombie', 60, false);

		expect(distancias[59]).toBeGreaterThan(12);
	});

	test('de un lobo | ni corriendo hasta quedarse sin aliento', () => {
		const distancias = huir('wolf', 60, true);

		expect(corre(jugador)).toBe(false);
		expect(Math.min(...distancias.slice(20))).toBeLessThanOrEqual(2);
		expect(distancias[59]).toBeLessThanOrEqual(3);
	});

	test('de un goblin | corriendo, se separa hasta quedarse sin aliento; después, no más (mientras no lo pierda de vista)', () => {
		const distancias = huir('goblin', 26, true);
		const sinAliento = 16;

		expect(distancias[sinAliento]).toBeGreaterThanOrEqual(distancias[0] + 6);
		expect(corre(jugador)).toBe(false);
		expect(distancias[25]).toBeLessThanOrEqual(distancias[sinAliento] + 1);
	});

});
