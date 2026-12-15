import { yaLoDescubrio } from '../sigiloDePrueba';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { IdEntidad } from '../../src/types/types';
import RNG from '../../src/utils/RNG/RNG';
import { escucharIA } from '../../src/vistas/gamescreen/utils/mensajesDeIA';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { actorEn, conVida, excavarArea, levantarPared, turno } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Lo que la consola cuenta de la IA (spec `specs/archivo/ia-ampliada.md`, punto 5). */

function texto(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

let jugador: Actor;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	RNG.setSemilla('mensajes de la IA');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 30, 6);
	jugador = actorEn('jugador', 2, 3);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mensajesConsola: [] });
	const dejarIA = escucharIA();
	const dejarItems = escucharItems();
	dejarDeEscuchar = () => {
		dejarIA();
		dejarItems();
	};
});

afterEach(() => dejarDeEscuchar());

function verDesdeElJugador(): void {
	calcularFOV(jugador);
}

describe('lo que usan los demás (IAI-1)', () => {

	test('un goblin visible bebe una poción | The goblin drinks a healing potion.', () => {
		const goblin = conVida(actorEn('goblin', 6, 3), 3);
		const pocion = agregarAlInventario(goblin, EntidadFactory.crearItem('pocion_curacion'));
		verDesdeElJugador();

		Acciones.usar(goblin, pocion);

		expect(texto()).toEqual(['The goblin drinks a healing potion.']);
	});

	test('un goblin visible come una baya | The goblin eats a berry.', () => {
		const goblin = conVida(actorEn('goblin', 6, 3), 3);
		const baya = agregarAlInventario(goblin, EntidadFactory.crearItem('baya' as IdEntidad, 2));
		verDesdeElJugador();

		Acciones.usar(goblin, baya);

		expect(texto()).toEqual(['The goblin eats a berry.']);
	});

	test('el chamán cura a un goblin | The goblin shaman uses a healing herb on the goblin.', () => {
		const chaman = actorEn('goblin_chaman', 6, 3);
		const goblin = conVida(actorEn('goblin', 7, 3), 3);
		const hierba = chaman.inventarioComp.items.find((item) => item.idDefinicion === 'hierba_curativa');
		verDesdeElJugador();

		Acciones.usar(chaman, hierba, goblin);

		expect(texto()).toEqual(['The goblin shaman uses a healing herb on the goblin.']);
	});

	test('un goblin que el jugador no ve | nada', () => {
		levantarPared(4, 0, 6);
		const goblin = conVida(actorEn('goblin', 6, 3), 3);
		const pocion = agregarAlInventario(goblin, EntidadFactory.crearItem('pocion_curacion'));
		verDesdeElJugador();

		Acciones.usar(goblin, pocion);

		expect(texto()).toEqual([]);
	});

});

describe('huir y avisar (IAI-2)', () => {

	test('un goblin visible empieza a huir | The goblin flees!', () => {
		const goblin = conVida(actorEn('goblin', 4, 3), 3);
		goblin.aiComp.estadoActual = 'combat';
		verDesdeElJugador();

		turno(goblin);

		expect(texto()).toEqual(['The goblin flees!']);
	});

	test('un goblin visible ve al jugador | The goblin shouts for help!', () => {
		const goblin = yaLoDescubrio(actorEn('goblin', 8, 3));
		verDesdeElJugador();

		turno(goblin);

		expect(texto()).toEqual(['The goblin shouts for help!']);
	});

	test('un goblin que no ve grita a 8 tiles o menos del jugador | You hear a shout.', () => {
		levantarPared(4, 0, 6);
		const goblin = yaLoDescubrio(actorEn('goblin', 9, 3));
		actorEn('zombi', 11, 3);
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(texto()).toEqual(['You hear a shout.']);
	});

	test('un grito lejos del jugador y que no ve | nada', () => {
		levantarPared(4, 0, 6);
		const goblin = yaLoDescubrio(actorEn('goblin', 20, 3));
		actorEn('zombi', 22, 3);
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(texto()).toEqual([]);
	});

});
