import Acciones from '../../src/entidades/acciones/Acciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { escucharCombate } from '../../src/vistas/gamescreen/utils/mensajesDeCombate';

let dejarDeEscuchar: () => void;

beforeEach(() => {
	Eventos.reiniciar();
	dejarDeEscuchar = escucharCombate();
});

describe('mensajes de muerte (B8)', () => {

	/** En `z = 1` todo es pared salvo lo que se excava: el jugador solo ve el área excavada. */
	function piso(tx: number, ty: number, cz = 1): Tile {
		const tile = Mapa.obtenerTile({ cx: 0, cy: 0, cz, tx, ty });
		tile.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		tile.actor = null;
		return tile;
	}

	function textoDelUltimoMensaje(): string {
		return useStore.getState().mensajesConsola[0].getMensaje().map((parte) => parte.texto).join('');
	}

	/** Un goblin a punto de morir en `objetivo` y otro que lo ataca desde `desde`. */
	function peleaDeGoblins(desde: Tile, objetivo: Tile): Entidad {
		const atacante = EntidadFactory.crearEntidad('goblin');
		const victima = EntidadFactory.crearEntidad('goblin');
		desde.actor = atacante;
		objetivo.actor = victima;
		victima.statsComp.salud.actual = 1;
		return atacante;
	}

	let jugador: Entidad;

	beforeEach(() => {
		RNG.setSemilla('mensajes');
		Mapa.reiniciar();
		useStore.setState({ mensajesConsola: [] });
		for (let tx = 1; tx <= 8; tx++) {
			for (let ty = 1; ty <= 8; ty++) {
				piso(tx, ty);
			}
		}
		jugador = EntidadFactory.crearEntidad('jugador');
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 2, ty: 2 }).actor = jugador;
		useStore.getState().usarComoPlayer(jugador);
		calcularFOV(jugador);
	});

	test('el jugador mata a un goblin | aparece el mensaje', () => {
		const tileGoblin = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 3, ty: 2 });
		const goblin = EntidadFactory.crearEntidad('goblin');
		tileGoblin.actor = goblin;
		goblin.statsComp.salud.actual = 1;

		Acciones.atacar(jugador, tileGoblin);

		expect(textoDelUltimoMensaje()).toBe('player ha matado al goblin!');
	});

	test('un goblin mata a otro a la vista del jugador | aparece el mensaje', () => {
		const objetivo = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 6, ty: 6 });
		const atacante = peleaDeGoblins(Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 6, ty: 5 }), objetivo);
		expect(jugador.visionComp.tilesVisibles.has(objetivo)).toBe(true);

		Acciones.atacar(atacante, objetivo);

		expect(textoDelUltimoMensaje()).toBe('goblin ha matado al goblin!');
	});

	test('un goblin mata a otro en un nivel que el jugador no ve | no aparece ningún mensaje', () => {
		const objetivo = piso(6, 6, 2);
		const atacante = peleaDeGoblins(piso(6, 5, 2), objetivo);

		Acciones.atacar(atacante, objetivo);

		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

});

describe('sin la pantalla de juego', () => {

	test('después de dejar de escuchar | una muerte no escribe en la consola', () => {
		RNG.setSemilla('sin pantalla');
		Mapa.reiniciar();
		useStore.setState({ mensajesConsola: [] });
		const jugador = EntidadFactory.crearEntidad('jugador');
		new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).actor = jugador;
		useStore.getState().usarComoPlayer(jugador);
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 2, ty: 1 });
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile.actor = goblin;
		goblin.statsComp.salud.actual = 1;

		dejarDeEscuchar();
		Acciones.atacar(jugador, tile);

		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

});
