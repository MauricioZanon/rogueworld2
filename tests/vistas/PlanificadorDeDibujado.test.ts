import { actualizarVision } from '../../src/utils/FOV/FOV';
import Acciones from '../../src/entidades/acciones/Acciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { crearMundoInicial } from '../../src/mapa/builder/WorldBuilder';
import Mapa from '../../src/mapa/Mapa';
import { modificarTx, modificarTy, PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { EstadoPantalla } from '../../src/vistas/gamescreen/utils/DetectorDeCambios';
import PlanificadorDeDibujado, { Celda } from '../../src/vistas/gamescreen/utils/PlanificadorDeDibujado';

const ANCHO = 4;
const ALTO = 3;

/** Una grilla de ANCHO × ALTO tiles reales del mapa, con `grilla[i][j]` en la columna i y la fila j. */
function crearGrilla(): Tile[][] {
	return Mapa.obtenerAreaCuadrada({ cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 }, ALTO, ANCHO);
}

function estadoBase(): EstadoPantalla {
	return { tilesVisibles: new Set<Tile>(), posicion: { cx: 0, cy: 0, cz: 1, tx: 6, ty: 6 } };
}

function posiciones(celdas: Celda[]): string[] {
	return celdas.map(({ i, j }) => `${ i },${ j }`).sort();
}

beforeEach(() => {
	RNG.setSemilla('planificador');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Tile.tomarCambios();
});

describe('PlanificadorDeDibujado', () => {

	test('primer llamado | todas las celdas, con su tile', () => {
		const grilla = crearGrilla();

		const celdas = new PlanificadorDeDibujado().planificar(estadoBase(), () => grilla);

		expect(celdas).toHaveLength(ANCHO * ALTO);
		celdas.forEach(({ i, j, tile }) => expect(tile).toBe(grilla[i][j]));
	});

	test('mismo estado y ningún tile modificado | ninguna celda', () => {
		const planificador = new PlanificadorDeDibujado();
		const estado = estadoBase();
		planificador.planificar(estado, crearGrilla);

		expect(planificador.planificar(estado, crearGrilla)).toEqual([]);
	});

	test('mismo estado y se modifican dos tiles de la pantalla | solo esas dos celdas', () => {
		const planificador = new PlanificadorDeDibujado();
		const estado = estadoBase();
		const grilla = crearGrilla();
		planificador.planificar(estado, () => grilla);

		grilla[1][2].terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		grilla[3][0].terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		const celdas = planificador.planificar(estado, () => grilla);

		expect(posiciones(celdas)).toEqual(['1,2', '3,0']);
	});

	test('mismo estado y se modifica un tile fuera de la pantalla | ninguna celda', () => {
		const planificador = new PlanificadorDeDibujado();
		const estado = estadoBase();
		planificador.planificar(estado, crearGrilla);

		Mapa.obtenerTile({ cx: 3, cy: 3, cz: 1, tx: 0, ty: 0 }).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');

		expect(planificador.planificar(estado, crearGrilla)).toEqual([]);
	});

	test.each([
		['se recalculó el FOV', (e: EstadoPantalla): EstadoPantalla => ({ ...e, tilesVisibles: new Set<Tile>() })],
		['el jugador se movió', (e: EstadoPantalla): EstadoPantalla => ({ ...e, posicion: { ...e.posicion, tx: 7 } })],

	])('%s | todas las celdas, con la grilla nueva', (_descripcion, cambiar) => {
		const planificador = new PlanificadorDeDibujado();
		const estado = estadoBase();
		planificador.planificar(estado, crearGrilla);
		const obtenerGrilla = jest.fn(crearGrilla);

		const celdas = planificador.planificar(cambiar(estado), obtenerGrilla);

		expect(celdas).toHaveLength(ANCHO * ALTO);
		expect(obtenerGrilla).toHaveBeenCalledTimes(1);
	});

	test('demasiados tiles modificados | todas las celdas', () => {
		const planificador = new PlanificadorDeDibujado();
		const estado = estadoBase();
		planificador.planificar(estado, crearGrilla);

		for (let i = 0; i <= Tile.MAX_MODIFICADOS_REGISTRADOS; i++) {
			new Tile({ cx: 50, cy: 50, cz: 1, tx: 0, ty: 0 }).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		}
		const celdas = planificador.planificar(estado, crearGrilla);

		expect(celdas).toHaveLength(ANCHO * ALTO);
	});

	test('la grilla genera chunks nuevos al pedirla | en el frame siguiente no se redibujan sus tiles', () => {
		const planificador = new PlanificadorDeDibujado();
		const estado = estadoBase();
		// La primera vez que se pide la grilla se genera el chunk: 625 tiles modificados.
		planificador.planificar(estado, crearGrilla);

		expect(planificador.planificar(estado, crearGrilla)).toEqual([]);
	});

	test('sin cambios | no pide la grilla al mapa', () => {
		const planificador = new PlanificadorDeDibujado();
		const estado = estadoBase();
		planificador.planificar(estado, crearGrilla);
		const obtenerGrilla = jest.fn(crearGrilla);

		planificador.planificar(estado, obtenerGrilla);

		expect(obtenerGrilla).not.toHaveBeenCalled();
	});

});

describe('jugador quieto y goblins moviéndose', () => {

	/** La grilla de la pantalla centrada en el jugador, como la arma `GameScreenVC`. */
	function grillaAlrededor(posicion: PosicionLocal, ancho: number, alto: number): Tile[][] {
		const esquina = { ...posicion };
		modificarTx(esquina, -Math.floor(ancho / 2));
		modificarTy(esquina, -Math.floor(alto / 2));
		return Mapa.obtenerAreaCuadrada(esquina, alto, ancho);
	}

	/** Saca a los animales de la superficie (spec `specs/archivo/18-fauna-y-caza.md`): deambulan y se redibujarían. */
	function sinFauna(): void {
		EventManager.usarPoblador(null);
		EventManager.obtenerActores().filter((actor) => actor.flags.has('ANIMAL')).forEach((animal) => {
			EventManager.quitar(animal);
			Mapa.obtenerTile(animal.posicion).actor = null;
		});
		// Sacar a un animal dormido vuelve a generar su chunk, si estaba descargado (spec 52), y con él su luz: el FOV se
		// recalcularía en el primer turno.
		const jugador = EventManager.obtenerJugador();
		if (jugador) actualizarVision(jugador);
	}

	test('100 turnos en la superficie sin fauna, con los goblins en la cueva | ningún redibujado después del primero', () => {
		const jugador = EntidadFactory.crearEntidad('player');
		useStore.getState().usarComoPlayer(jugador);
		crearMundoInicial(jugador);
		sinFauna();
		const planificador = new PlanificadorDeDibujado();
		const estado = (): EstadoPantalla => ({ tilesVisibles: jugador.visionComp.tilesVisibles, posicion: jugador.posicion });
		const grilla = (): Tile[][] => grillaAlrededor(jugador.posicion, 45, 34);
		planificador.planificar(estado(), grilla);

		let celdasRedibujadas = 0;
		for (let turno = 0; turno < 100; turno++) {
			EventManager.accionDelJugador(Acciones.esperar);
			EventManager.avanzar();
			celdasRedibujadas += planificador.planificar(estado(), grilla).length;
		}

		expect(celdasRedibujadas).toBe(0);
	});

	test('en la cueva, un goblin a la vista da un paso | solo se redibujan sus dos celdas', () => {
		const jugador = EntidadFactory.crearEntidad('player');
		const piso = (tx: number, ty: number): Tile => {
			const tile = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx, ty });
			tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			return tile;
		};
		for (let tx = 2; tx <= 10; tx++) piso(tx, 5);
		piso(6, 5).actor = jugador;
		const goblin = EntidadFactory.crearEntidad('goblin');
		piso(8, 5).actor = goblin;
		const planificador = new PlanificadorDeDibujado();
		const estado: EstadoPantalla = { tilesVisibles: jugador.visionComp.tilesVisibles, posicion: jugador.posicion };
		const grilla = grillaAlrededor(jugador.posicion, 9, 5);
		planificador.planificar(estado, () => grilla);

		Acciones.avanzar(goblin, piso(8, 5), Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 9, ty: 5 }));
		const celdas = planificador.planificar(estado, () => grilla);

		expect(celdas.map(({ tile }) => tile.posicion.tx).sort()).toEqual([8, 9]);
	});

});
