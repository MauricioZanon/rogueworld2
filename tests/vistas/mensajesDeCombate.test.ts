import { casiMuerto } from '../cuerpoDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';
import Acciones from '../../src/entidades/acciones/Acciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Stats } from '../../src/entidades/stats/stats';
import { colorDeActor } from '../../src/vistas/gamescreen/utils/coloresDeConsola';
import { COLORES_CONSOLA } from '../../src/vistas/gamescreen/utils/MensajeConsola';
import { escucharCombate, textoDeAtaque } from '../../src/vistas/gamescreen/utils/mensajesDeCombate';
import { dadosFijos } from '../dadosFijos';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

let dejarDeEscuchar: () => void;

beforeEach(() => {
	Eventos.reiniciar();
	dejarDeEscuchar = escucharCombate();
});

describe('mensajes de muerte (B8)', () => {

	/** En `z = 1` todo es pared salvo lo que se excava: el jugador solo ve el área excavada. */
	function piso(tx: number, ty: number, cz = 1): Tile {
		const tile = Mapa.obtenerTile({ cx: 0, cy: 0, cz, tx, ty });
		tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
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
		casiMuerto(victima);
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
		jugador = EntidadFactory.crearEntidad('player');
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 2, ty: 2 }).actor = jugador;
		useStore.getState().usarComoPlayer(jugador);
		calcularFOV(jugador);
	});

	test('el jugador mata a un goblin | aparece el mensaje', () => {
		const tileGoblin = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 3, ty: 2 });
		const goblin = EntidadFactory.crearEntidad('goblin');
		tileGoblin.actor = goblin;
		casiMuerto(goblin);

		Acciones.atacar(jugador, tileGoblin, dadosFijos());

		expect(textoDelUltimoMensaje()).toBe('You kill the goblin!');
	});

	test('un goblin mata a otro a la vista del jugador | aparece el mensaje', () => {
		const objetivo = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 6, ty: 6 });
		const atacante = peleaDeGoblins(Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 6, ty: 5 }), objetivo);
		expect(jugador.visionComp.tilesVisibles.has(objetivo)).toBe(true);

		Acciones.atacar(atacante, objetivo, dadosFijos({ tirada: 6 }));

		expect(textoDelUltimoMensaje()).toBe('The goblin kills the goblin!');
	});

	test('un goblin mata a otro en un nivel que el jugador no ve | no aparece ningún mensaje', () => {
		const objetivo = piso(6, 6, 2);
		const atacante = peleaDeGoblins(piso(6, 5, 2), objetivo);

		Acciones.atacar(atacante, objetivo, dadosFijos({ tirada: 6 }));

		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

});

describe('mensajes de ataque (MSJ-1, MSJ-2, MSJ-3)', () => {

	let jugador: Entidad;

	function textos(): string[] {
		return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
	}

	/** Un piso en `z = 1`, con el actor `id` (si no, vacío). */
	/** Con un actor que ya descubrió al jugador: los golpes del jugador no son a traición (ver `specs/archivo/39-sigilo.md`). */
	function con(tx: number, ty: number, id?: 'goblin' | 'skeleton' | 'zombie' | 'villager'): Tile {
		const tile = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx, ty });
		tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		tile.actor = id ? yaLoDescubrio(EntidadFactory.crearEntidad(id)) : null;
		return tile;
	}

	beforeEach(() => {
		RNG.setSemilla('mensajes de ataque');
		Mapa.reiniciar();
		useStore.setState({ mensajesConsola: [] });
		for (let tx = 1; tx <= 8; tx++) {
			for (let ty = 1; ty <= 8; ty++) {
				con(tx, ty);
			}
		}
		jugador = EntidadFactory.crearEntidad('player');
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 2, ty: 2 }).actor = jugador;
		useStore.getState().usarComoPlayer(jugador);
		calcularFOV(jugador);
	});

	test('el jugador golpea | You hit the goblin in the torso: 3 damage.', () => {
		Acciones.atacar(jugador, con(3, 2, 'goblin'), dadosFijos());

		expect(textos()).toEqual(['You hit the goblin in the torso: 3 damage.']);
	});

	test('un goblin golpea al jugador | The goblin hits your torso: 2 damage.', () => {
		const goblin = con(3, 2, 'goblin').actor;

		Acciones.atacar(goblin, Mapa.obtenerTile(jugador.posicion), dadosFijos({ tirada: 4 }));

		expect(textos()).toEqual(['The goblin hits your torso: 2 damage.']);
	});

	test('un goblin golpea a un zombie a la vista | The goblin hits the zombie in the torso: 4 damage.', () => {
		const goblin = con(5, 5, 'goblin').actor;

		Acciones.atacar(goblin, con(6, 5, 'zombie'), dadosFijos({ tirada: 6 }));

		expect(textos()).toEqual(['The goblin hits the zombie in the torso: 4 damage.']);
	});

	test('los fallos | You miss the goblin. / The goblin misses you. / The goblin misses the zombie.', () => {
		const tileGoblin = con(3, 2, 'goblin');
		const falla = dadosFijos({ acierto: 0.99 });

		Acciones.atacar(jugador, tileGoblin, falla);
		Acciones.atacar(tileGoblin.actor, Mapa.obtenerTile(jugador.posicion), falla);
		Acciones.atacar(tileGoblin.actor, con(4, 2, 'zombie'), falla);

		expect(textos()).toEqual(['The goblin misses the zombie.', 'The goblin misses you.', 'You miss the goblin.']);
	});

	test('un crítico | el mensaje empieza con ¡Crítico!', () => {
		const goblin = con(3, 2, 'goblin').actor;
		goblin.statsComp.salud.actual = 100;

		Acciones.atacar(jugador, Mapa.obtenerTile(goblin.posicion), dadosFijos({ critico: 0 }));

		expect(textos()).toEqual(['Critical! You hit the goblin in the torso: 6 damage.']);
	});

	test('la armadura absorbe todo el golpe | pero no le haces daño', () => {
		const tileZombi = con(3, 2, 'zombie');
		Stats.agregarModificador(tileZombi.actor, { fuente: 'test', nombre: 'test', stat: 'armadura', tipo: 'suma', valor: 10 });

		Acciones.atacar(jugador, tileZombi, dadosFijos({ tirada: 1 }));
		Acciones.atacar(con(4, 3, 'goblin').actor, tileZombi, dadosFijos({ tirada: 3 }));

		expect(textos()).toEqual([
			'The goblin hits the zombie in the torso, but does no damage.',
			'You hit the zombie in the torso, but you do no damage.',
		]);
	});

	test('el jugador no recibe daño | The goblin hits your torso, but does no damage.', () => {
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'armadura', tipo: 'suma', valor: 10 });

		Acciones.atacar(con(3, 2, 'goblin').actor, Mapa.obtenerTile(jugador.posicion), dadosFijos());

		expect(textos()).toEqual(['The goblin hits your torso, but does no damage.']);
	});

	test('un golpe que mata | solo el mensaje de la muerte', () => {
		const tileGoblin = con(3, 2, 'goblin');
		casiMuerto(tileGoblin.actor);

		Acciones.atacar(jugador, tileGoblin, dadosFijos());

		expect(textos()).toEqual(['You kill the goblin!']);
	});

	test('dos goblins pelean donde el jugador no ve | no deja mensaje; a la vista, sí', () => {
		const lejos = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 2, tx: 6, ty: 6 });
		lejos.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		lejos.actor = EntidadFactory.crearEntidad('goblin');
		const otro = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 2, tx: 6, ty: 5 });
		otro.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		otro.actor = EntidadFactory.crearEntidad('goblin');

		Acciones.atacar(otro.actor, lejos, dadosFijos());
		expect(textos()).toEqual([]);

		Acciones.atacar(con(5, 5, 'goblin').actor, con(5, 6, 'goblin'), dadosFijos({ tirada: 6 }));
		expect(textos()).toEqual(['The goblin hits the goblin in the torso: 4 damage.']);
	});

	test('lo que le pasa al jugador | se distingue por el texto, en segunda persona, y además por el color', () => {
		const goblin = con(3, 2, 'goblin').actor;

		Acciones.atacar(jugador, Mapa.obtenerTile(goblin.posicion), dadosFijos());
		Acciones.atacar(goblin, Mapa.obtenerTile(jugador.posicion), dadosFijos({ tirada: 4 }));

		const [recibido, hecho] = useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje()[0].estilos.color);
		expect(recibido).not.toBe(hecho);
	});

	/** El color de la parte con ese texto en el último mensaje. */
	function colorDe(texto: string): string | undefined {
		return useStore.getState().mensajesConsola[0].getMensaje().find((parte) => parte.texto === texto)?.estilos.color;
	}

	test('colores (COLC-2) | el enemigo en su color y el daño que hace el jugador en el del daño hecho', () => {
		Acciones.atacar(jugador, con(3, 2, 'goblin'), dadosFijos());

		expect(textos()).toEqual(['You hit the goblin in the torso: 3 damage.']);
		expect(colorDe('goblin')).toBe(COLORES_CONSOLA.enemigo);
		expect(colorDe('3 damage')).toBe(COLORES_CONSOLA.dañoHecho);
	});

	test('colores (COLC-2) | el daño que recibe el jugador, en el del daño recibido', () => {
		const goblin = con(3, 2, 'goblin').actor;

		Acciones.atacar(goblin, Mapa.obtenerTile(jugador.posicion), dadosFijos({ tirada: 4 }));

		expect(textos()).toEqual(['The goblin hits your torso: 2 damage.']);
		expect(colorDe('2 damage')).toBe(COLORES_CONSOLA.dañoRecibido);
	});

	test('colores (COLC-2) | un neutral, en el color de neutral', () => {
		const aldeano = con(3, 2, 'villager').actor;

		expect(colorDeActor(aldeano, jugador)).toBe(COLORES_CONSOLA.neutral);
		expect(colorDeActor(con(4, 2, 'goblin').actor, jugador)).toBe(COLORES_CONSOLA.enemigo);
	});

	test('colores (COLC-2) | la muerte del jugador, en el color de la muerte', () => {
		const goblin = con(3, 2, 'goblin').actor;
		casiMuerto(jugador);

		Acciones.atacar(goblin, Mapa.obtenerTile(jugador.posicion), dadosFijos({ tirada: 6 }));

		expect(textos()).toContain('The goblin kills you!');
		const muerte = useStore.getState().mensajesConsola[0].getMensaje();
		expect(muerte[0].estilos.color).toBe(COLORES_CONSOLA.muerte);
		expect(colorDe('goblin')).toBe(COLORES_CONSOLA.enemigo);
	});

});

describe('la emboscada (IAE-3 de `specs/archivo/51-ia-tactica.md`)', () => {

	test('el golpe de un emboscador oculto | Ambush!, en lugar de Critical!', () => {
		const atacante = EntidadFactory.crearEntidad('giant_spider');
		const objetivo = EntidadFactory.crearEntidad('player');
		const datos = { atacante, objetivo, acerto: true, critico: true, daño: 4, tipo: 'cuerpoACuerpo' as const, aTraicion: true as const };

		expect(textoDeAtaque(datos, objetivo)).toMatch(/^Ambush! The giant spider \w+ you: 4 damage\.$/);
	});

});

describe('sin la pantalla de juego', () => {

	test('después de dejar de escuchar | una muerte no escribe en la consola', () => {
		RNG.setSemilla('sin pantalla');
		Mapa.reiniciar();
		useStore.setState({ mensajesConsola: [] });
		const jugador = EntidadFactory.crearEntidad('player');
		new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).actor = jugador;
		useStore.getState().usarComoPlayer(jugador);
		const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 2, ty: 1 });
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile.actor = goblin;
		casiMuerto(goblin);

		dejarDeEscuchar();
		Acciones.atacar(jugador, tile, dadosFijos());

		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

});
