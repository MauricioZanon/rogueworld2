import Acciones from '../../src/entidades/acciones/Acciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { Modificador, Stats } from '../../src/entidades/stats/stats';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { dadosFijos } from '../dadosFijos';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Entidad;

beforeEach(() => {
	RNG.setSemilla('sidebar');
	Mapa.reiniciar();
	EventManager.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ centroPantalla: { cx: 0, cy: 0, cz: 0, tx: 0, ty: 0 } });
});

describe('posición del sidebar', () => {

	test('al empezar | muestra la posición del jugador', () => {
		sincronizarSidebar();

		expect(useStore.getState().centroPantalla).toEqual(jugador.posicion);
	});

	test('se mueve un goblin después del jugador | sigue mostrando la posición del jugador', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(5, 5).actor = goblin;

		Acciones.bump(jugador, ESTE);
		Acciones.bump(goblin, ESTE);
		sincronizarSidebar();

		expect(useStore.getState().centroPantalla).toEqual(tile(2, 1).posicion);
	});

	test('mover a un goblin no cambia el estado del store', () => {
		sincronizarSidebar();
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(5, 5).actor = goblin;
		const centro = useStore.getState().centroPantalla;

		Acciones.bump(goblin, ESTE);

		expect(useStore.getState().centroPantalla).toBe(centro);
	});

	test('el jugador no se movió | no notifica a los suscriptores (no re-renderiza el sidebar)', () => {
		sincronizarSidebar();
		const suscriptor = jest.fn();
		const desuscribir = useStore.subscribe(suscriptor);

		sincronizarSidebar();

		expect(suscriptor).not.toHaveBeenCalled();
		desuscribir();
	});

	test('guarda una copia: mover al jugador después no cambia el centro hasta volver a sincronizar', () => {
		sincronizarSidebar();

		Acciones.bump(jugador, ESTE);

		expect(useStore.getState().centroPantalla).toEqual(tile(1, 1).posicion);
		sincronizarSidebar();
		expect(useStore.getState().centroPantalla).toEqual(tile(2, 1).posicion);
	});

});

describe('vida del sidebar (B7)', () => {

	test('al empezar | muestra la vida del jugador', () => {
		sincronizarSidebar();

		expect(useStore.getState().saludJugador).toEqual({ actual: 50, max: 50, explicacion: 'Max health 50: 5 × CON 10' });
	});

	test('un goblin ataca al jugador quieto | el store tiene la vida nueva y avisa al sidebar', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(2, 1).actor = goblin;
		sincronizarSidebar();
		const suscriptor = jest.fn();
		const desuscribir = useStore.subscribe(suscriptor);

		// Tirada 6 con STR 6 (−2): 4 de daño.
		Acciones.atacar(goblin, tile(1, 1), dadosFijos({ tirada: 6 }));
		sincronizarSidebar();

		expect(useStore.getState().saludJugador).toEqual({ actual: 46, max: 50, explicacion: 'Max health 50: 5 × CON 10' });
		expect(suscriptor).toHaveBeenCalled();
		desuscribir();
	});

});

describe('muerte del jugador en el sidebar (B3)', () => {

	test('el jugador muere | el store indica que la partida terminó', () => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		sincronizarSidebar();
		expect(useStore.getState().partidaTerminada).toBe(false);

		Acciones.morir(jugador);
		sincronizarSidebar();

		expect(useStore.getState().partidaTerminada).toBe(true);
	});

});

describe('hora del sidebar', () => {

	test('el jugador pasa el turno y avanza el reloj | el store tiene la hora nueva', () => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		EventManager.avanzar();
		sincronizarSidebar();
		const horaAnterior = useStore.getState().hora;

		// Un turno dura entre 0,9 y 1,1 s: puede no cambiar el segundo que se muestra. Tres turnos seguro lo cambian.
		for (let i = 0; i < 3; i++) {
			EventManager.accionDelJugador(Acciones.esperar);
			EventManager.avanzar();
		}
		sincronizarSidebar();

		expect(useStore.getState().hora).toBe(Tiempo.obtenerHora());
		expect(useStore.getState().hora).not.toBe(horaAnterior);
	});

	test('el reloj avanza sin que el jugador se mueva | notifica a los suscriptores (re-renderiza el sidebar)', () => {
		sincronizarSidebar();
		const suscriptor = jest.fn();
		const desuscribir = useStore.subscribe(suscriptor);

		Tiempo.avanzar(1, 'second');
		sincronizarSidebar();

		expect(suscriptor).toHaveBeenCalled();
		desuscribir();
	});

});

describe('mirar (look) en el sidebar', () => {

	test('algo cambia en el tile que se está mirando | actualiza la descripción', () => {
		calcularFOV(jugador);
		useStore.setState({ mirada: { posicion: tile(3, 1).posicion, descripcion: ['Dirt floor'] } });
		const goblin = EntidadFactory.crearEntidad('goblin');

		tile(3, 1).actor = goblin;
		calcularFOV(jugador);
		sincronizarSidebar();

		expect(useStore.getState().mirada.descripcion).toEqual(['Goblin', 'Carries: rusty dagger', 'Looks weaker than you', 'Dirt floor']);
	});

	test('nada cambió en el tile que se está mirando | no notifica a los suscriptores', () => {
		calcularFOV(jugador);
		useStore.setState({ mirada: { posicion: tile(3, 1).posicion, descripcion: [] } });
		sincronizarSidebar();
		const suscriptor = jest.fn();
		const desuscribir = useStore.subscribe(suscriptor);

		sincronizarSidebar();

		expect(suscriptor).not.toHaveBeenCalled();
		desuscribir();
	});

	test('el jugador muere mirando | sale del modo mirar', () => {
		EventManager.agregar(jugador);
		useStore.setState({ mirada: { posicion: tile(3, 1).posicion, descripcion: [] } });

		Acciones.morir(jugador);
		sincronizarSidebar();

		expect(useStore.getState().mirada).toBeNull();
	});

});

describe('items en el tile del jugador (ITEM-9)', () => {

	test('el jugador está sobre items | el sidebar los nombra, el de arriba primero', () => {
		tile(1, 1).agregarItem(EntidadFactory.crearItem('pan'));
		tile(1, 1).agregarItem(EntidadFactory.crearItem('daga_oxidada'));

		sincronizarSidebar();

		expect(useStore.getState().itemsAqui).toEqual(['rusty dagger', 'bread']);
	});

	test('sin items | la lista queda vacía, y no se reemplaza si no cambió', () => {
		sincronizarSidebar();
		const antes = useStore.getState().itemsAqui;

		sincronizarSidebar();

		expect(useStore.getState().itemsAqui).toEqual([]);
		expect(useStore.getState().itemsAqui).toBe(antes);
	});

});

describe('vida con decimales (regeneración)', () => {

	test('el jugador tiene 43,2 de vida | el sidebar muestra 44', () => {
		jugador.statsComp.salud.actual = 43.2;

		sincronizarSidebar();

		expect(useStore.getState().saludJugador).toEqual({ actual: 44, max: 50, explicacion: 'Max health 50: 5 × CON 10' });
	});

});

describe('stats del sidebar (EXP-3, EXP-5)', () => {

	const FUERZA: Modificador = { fuente: 'efecto:gigante', nombre: 'giant strength', stat: 'STR', tipo: 'suma', valor: 2 };

	test('al empezar | copia los seis atributos del jugador', () => {
		sincronizarSidebar();

		const stats = useStore.getState().statsJugador;
		expect(stats.map((stat) => `${ stat.stat } ${ stat.valor }`)).toEqual(['STR 10', 'DEX 10', 'INT 10', 'CUN 10', 'WIS 10', 'CON 10']);
		expect(stats[0].explicacion).toBe('Strength 10: base 10');
	});

	test('dos veces sin cambios | no vuelve a escribir los stats', () => {
		sincronizarSidebar();
		const antes = useStore.getState().statsJugador;

		sincronizarSidebar();

		expect(useStore.getState().statsJugador).toBe(antes);
	});

	test('después de agregar un modificador | copia el valor y la explicación nuevos', () => {
		sincronizarSidebar();

		Stats.agregarModificador(jugador, FUERZA);
		sincronizarSidebar();

		expect(useStore.getState().statsJugador[0]).toEqual({
			stat: 'STR', valor: 12, base: 10, explicacion: 'Strength 12: base 10, +2 (giant strength)',
		});
	});

	test('un modificador de CON | cambia la vida máxima y su explicación', () => {
		Stats.agregarModificador(jugador, { ...FUERZA, stat: 'CON' });

		sincronizarSidebar();

		expect(useStore.getState().saludJugador).toEqual({
			actual: 50, max: 60, explicacion: 'Max health 60: 5 × CON 12',
		});
	});

});
