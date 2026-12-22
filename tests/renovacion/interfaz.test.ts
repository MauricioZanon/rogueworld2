import Actor from '../../src/entidades/Actor';
import { mercanciasDe } from '../../src/entidades/comercio';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { completarRecoleccion } from '../../src/entidades/recoleccion';
import { DIAS_PARA_REPONER, prepararReposicion } from '../../src/entidades/reposicion';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { Opciones } from '../../src/utils/opciones/Opciones';
import RNG from '../../src/utils/RNG/RNG';
import { fechaDelJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import { abrirConversacion } from '../../src/vistas/gamescreen/controllers/conversacion';
import { Consejos, escucharConsejos } from '../../src/vistas/gamescreen/utils/consejos';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { entradaDeLaEnciclopedia } from '../../src/vistas/gamescreen/utils/entradaDeLaEnciclopedia';
import { escucharAldea } from '../../src/vistas/gamescreen/utils/mensajesDeAldea';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La interfaz del mundo que se renueva (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 5). En `z = 1`. */

const DIA = 24 * 3_600_000;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function irA(estacion: string, dia = 15): void {
	for (let i = 0; i < 400 && !(fechaDelJuego().estacion === estacion && fechaDelJuego().dia === dia); i++) Tiempo.avanzar(DIA);
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.texto()).reverse();
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('renovacion');
	localStorage.clear();
	Opciones.cargar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 12; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	tile(3, 3).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	Consejos.reiniciar();
	reiniciarTeclado();
});

describe('una planta cosechada (RNU-1)', () => {

	function arbustoCosechado(): Tile {
		const arbusto = tile(4, 3);
		arbusto.feature = Definiciones.obtener('berry_bush');
		completarRecoleccion(jugador, arbusto, 'feature');
		calcularFOV(jugador);
		return arbusto;
	}

	test('mirar un arbusto cosechado en primavera | dice cuándo vuelve a dar', () => {
		const arbusto = arbustoCosechado();

		expect(describirTile(arbusto, jugador.visionComp, jugador)).toContain('It should bear berries again in about 10 days.');
		Tiempo.avanzar(4 * DIA);
		expect(describirTile(arbusto, jugador.visionComp, jugador)).toContain('It should bear berries again in about 6 days.');
	});

	test('cosechado al final del verano | cuenta los días hasta la primavera siguiente', () => {
		irA('verano', 28);
		const arbusto = arbustoCosechado();

		// 2,5 días de verano y 7,5 de la primavera, con 60 de otoño e invierno en el medio.
		expect(describirTile(arbusto, jugador.visionComp, jugador)).toContain('It should bear berries again in about 70 days.');
	});

	test('fuera de estación | dice hasta cuándo no da', () => {
		irA('verano', 28);
		const arbusto = arbustoCosechado();

		irA('otono', 5);

		expect(describirTile(arbusto, jugador.visionComp, jugador)).toContain('It won\'t bear berries until spring.');
	});

	test('la enciclopedia | dice en qué estaciones da y en qué vuelve a crecer', () => {
		expect(entradaDeLaEnciclopedia('terrenos', 'berry_bush', jugador).lineas).toContain('In season: spring and summer.');
		expect(entradaDeLaEnciclopedia('terrenos', 'yarrow_plant', jugador).lineas).toContain('In season: spring, summer and autumn.');
		expect(entradaDeLaEnciclopedia('terrenos', 'picked_berry_bush', jugador).lineas)
			.toContain('Grows back into a berry bush in 10 days of spring and summer.');
		expect(entradaDeLaEnciclopedia('terrenos', 'picked_glowcaps', jugador).lineas).toContain('Grows back into a glowcap cluster in 14 days.');
	});

});

describe('el mercader que repuso (RNU-2)', () => {

	let soltar: () => void;

	beforeEach(() => {
		soltar = escucharAldea();
	});

	afterEach(() => soltar());

	function mercaderEn(x: number, y: number): Actor {
		const mercader = EntidadFactory.crearEntidad('merchant', { nombre: 'Aldric' });
		EventManager.quitar(mercader);
		tile(x, y).actor = mercader;
		agregarAlInventario(mercader, EntidadFactory.crearItem('coin', 40));
		prepararReposicion(mercader, 40);
		return mercader;
	}

	test('abrir la conversación después de una semana | repone y la consola dice Aldric has new stock.', () => {
		const mercader = mercaderEn(4, 3);
		mercanciasDe(mercader).filter((item) => item.id === 'bread').forEach((pan) => {
			mercader.inventarioComp.items.splice(mercader.inventarioComp.items.indexOf(pan), 1);
		});
		Tiempo.avanzar(DIAS_PARA_REPONER * DIA);

		abrirConversacion(mercader.posicion);

		expect(mensajes()).toContain('Aldric has new stock.');
		expect(mercanciasDe(mercader).some((item) => item.id === 'bread')).toBe(true);
		expect(useStore.getState().ventana?.tipo).toBe('conversacion');
	});

	test('antes de una semana | no dice nada', () => {
		const mercader = mercaderEn(4, 3);
		Tiempo.avanzar(DIA);

		abrirConversacion(mercader.posicion);

		expect(mensajes().filter((texto) => texto.includes('new stock'))).toEqual([]);
	});

	test('la aldea | prepara al mercader con lo de sus datos y las monedas de su nivel, sin el botín', () => {
		const mercader = mercaderEn(4, 3);

		expect(mercader.mercanciaInicial.coin).toBe(40);
		expect(mercader.repuestoEn).toBe(0);
	});

});

describe('el primer invierno (RNU-3)', () => {

	let soltar: () => void;

	beforeEach(() => {
		soltar = escucharConsejos();
	});

	afterEach(() => soltar());

	const TEXTO = 'Tip: Nothing grows in winter. Stock up on preserved food and firewood.';

	function enLaSuperficie(): void {
		tile(3, 3).actor = null;
		const arriba = Mapa.buscarTileLibreCercano(obtenerLocal({ x: 3, y: 3, z: 0 }));
		arriba.actor = jugador;
	}

	test('en primavera | no sale', () => {
		enLaSuperficie();

		Consejos.alEmpezarElTurno(jugador);

		expect(mensajes()).not.toContain(TEXTO);
	});

	test('en invierno, en la superficie | sale una sola vez', () => {
		enLaSuperficie();
		irA('invierno', 2);

		for (let i = 0; i < 3; i++) Consejos.alEmpezarElTurno(jugador);

		expect(mensajes().filter((texto) => texto === TEXTO)).toHaveLength(1);
	});

	test('en invierno, bajo tierra | no sale', () => {
		irA('invierno', 2);

		Consejos.alEmpezarElTurno(jugador);

		expect(mensajes()).not.toContain(TEXTO);
	});

});

test('los ids de las features cosechadas | existen', () => {
	['picked_berry_bush', 'picked_yarrow', 'picked_glowcaps', 'dug_bitterroot', 'picked_waterweed', 'picked_frostbloom', 'cut_reeds']
		.forEach((id) => expect(Definiciones.existe(id as IdEntidad)).toBe(true));
});
