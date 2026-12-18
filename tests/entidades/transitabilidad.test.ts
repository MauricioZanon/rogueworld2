import Acciones from '../../src/entidades/acciones/Acciones';
import { buscarAccion, caminoConocido } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import { siguientePaso } from '../../src/entidades/AI-states/MeleeCombatAI';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { sufrirPeligro } from '../../src/entidades/peligros';
import { Tipo } from '../../src/entidades/Tipos';
import { RegistroDeTraits } from '../../src/entidades/traits/RegistroDeTraits';
import { razaLoPermite } from '../../src/entidades/traits/reglas';
import { esPeligroso, peligroPara, puedePisar } from '../../src/entidades/transitabilidad';
import { grupoDelChunk, poblar } from '../../src/mapa/fauna/Fauna';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, obtenerGlobal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { aStar } from '../../src/utils/path-finding/AStar';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile, turno } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** La transitabilidad por actor (spec `specs/archivo/36-transitabilidad-por-actor.md`). En `z = 1`, todo pared salvo lo excavado. */

function poner(x: number, y: number, id: string): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(id);
	return elTile;
}

/** Un terreno armado a mano, para las condiciones de efecto y los peligros que dañan (no hay ninguno en los datos). */
function terrenoDePrueba(campos: Partial<Entidad>, flags: string[] = []): Entidad {
	const terreno = new Entidad('terreno_de_prueba', Tipo.TERRENO);
	terreno.nombreComp = { nombre: 'test ground' };
	terreno.renderComp = { simbolo: '~', colorSimbolo: '#ffffff' };
	terreno.flags = new Set(flags as never[]);
	Object.assign(terreno, campos);
	return terreno;
}

function nadador(x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad('player', { traits: ['swimmer'] });
	tile(x, y).actor = actor;
	return actor;
}

/** Una fila de tiles en `y`, de `x0` a `x1`, con ese terreno. */
function fila(x0: number, x1: number, y: number, id: string): void {
	for (let x = x0; x <= x1; x++) poner(x, y, id);
}

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	RNG.setSemilla('transitabilidad');
});

describe('la regla (TRA-1 a TRA-7)', () => {

	test('sin NADA no pisa el agua profunda; con el flag de su definición, sí; el jugador, siempre (AGU-1)', () => {
		const agua = Definiciones.obtener('deep_water');
		excavarArea(0, 0, 4, 4);
		const comun = actorEn('player', 1, 1);
		const conTrait = nadador(2, 1);
		const ciervo = actorEn('deer', 3, 1);
		const conejo = actorEn('rabbit', 1, 2);
		const goblin = actorEn('goblin', 2, 2);

		expect(puedePisar(goblin, agua)).toBe(false);
		expect(puedePisar(comun, agua)).toBe(true);
		expect(puedePisar(conTrait, agua)).toBe(true);
		expect(puedePisar(ciervo, agua)).toBe(true);
		expect(puedePisar(conejo, agua)).toBe(false);
		expect(puedePisar(comun, Definiciones.obtener('dirt_floor'))).toBe(true);
		expect(puedePisar(conTrait, Definiciones.obtener('dirt_wall'))).toBe(false);
	});

	test('una condición de efecto | solo mientras lo tiene', () => {
		excavarArea(0, 0, 4, 4);
		const jugador = actorEn('player', 1, 1);
		const terreno = terrenoDePrueba({ paso: { con: [{ efecto: 'regenerating' }], motivo: 'No.' } }, ['INTRANSITABLE']);

		expect(puedePisar(jugador, terreno)).toBe(false);
		Efectos.aplicar(jugador, 'regenerating');
		expect(puedePisar(jugador, terreno)).toBe(true);
		Efectos.quitar(jugador, 'regenerating');
		expect(puedePisar(jugador, terreno)).toBe(false);
	});

	test('soloPor: el pez pisa el agua y no la tierra', () => {
		excavarArea(0, 0, 4, 4);
		const pez = EntidadFactory.crearEntidad('fish' as IdEntidad);
		poner(1, 1, 'shallow_water').actor = pez;

		expect(puedePisar(pez, Definiciones.obtener('shallow_water'))).toBe(true);
		expect(puedePisar(pez, Definiciones.obtener('deep_water'))).toBe(true);
		expect(puedePisar(pez, Definiciones.obtener('dirt_floor'))).toBe(false);
		expect(Acciones.avanzar(pez, tile(1, 1), tile(2, 1))).toBe(false);
	});

	test('estaLibre sin actor | el agua profunda no está libre; para un nadador, sí; para quien no nada y no es el jugador, no', () => {
		excavarArea(0, 0, 4, 4);
		const agua = poner(2, 2, 'deep_water');
		const conTrait = nadador(1, 1);
		const comun = actorEn('goblin', 3, 3);

		expect(agua.estaLibre()).toBe(false);
		expect(agua.estaLibre(conTrait)).toBe(true);
		expect(agua.estaLibre(comun)).toBe(false);
	});

	test('el A* con un nadador | cruza el agua profunda; sin el actor, no hay camino', () => {
		excavarArea(0, 0, 10, 2);
		fila(0, 10, 1, 'deep_water');
		const conTrait = nadador(5, 0);
		const origen = obtenerGlobal(tile(5, 0).posicion);
		const destino = obtenerGlobal(tile(5, 2).posicion);
		fila(0, 10, 0, 'dirt_floor');
		fila(0, 10, 2, 'dirt_floor');

		expect(aStar(origen, destino)).toBeNull();
		expect(aStar(origen, destino, { actor: conTrait })).toHaveLength(2);
	});

});

describe('los peligros (PELT-1 a PELT-4)', () => {

	test('entrar al agua moja; terminar el turno ahí lo renueva', () => {
		excavarArea(0, 0, 4, 4);
		poner(2, 1, 'shallow_water');
		const jugador = actorEn('player', 1, 1);
		EventManager.agregar(jugador);

		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => Acciones.bump(actor, { x: 1, y: 0 } as never));
		expect(Efectos.tiene(jugador, 'wet')).toBe(true);

		Efectos.quitar(jugador, 'wet');
		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		expect(Efectos.tiene(jugador, 'wet')).toBe(true);
	});

	test('quien cumple salvo | no sufre el peligro', () => {
		excavarArea(0, 0, 4, 4);
		const terreno = terrenoDePrueba({ peligro: { efecto: 'wet', salvo: [{ flag: 'NADA' }], aviso: 'Wet.' } });
		tile(1, 1).terreno = terreno;
		tile(2, 1).terreno = terreno;
		const comun = actorEn('player', 1, 1);
		const conTrait = nadador(2, 1);

		expect(peligroPara(comun, tile(1, 1))).toBeDefined();
		expect(peligroPara(conTrait, tile(2, 1))).toBeUndefined();
		sufrirPeligro(comun);
		sufrirPeligro(conTrait);
		expect(Efectos.tiene(comun, 'wet')).toBe(true);
		expect(Efectos.tiene(conTrait, 'wet')).toBe(false);
	});

	test('un NPC no entra a un peligro dañino; sí al agua que moja; el jugador entra a los dos', () => {
		excavarArea(0, 0, 6, 4);
		const veneno = terrenoDePrueba({ peligro: { efecto: 'poisoned', aviso: 'Poison.' } });
		tile(2, 1).terreno = veneno;
		poner(2, 3, 'shallow_water');
		const goblin = actorEn('goblin', 1, 1);
		const otro = actorEn('goblin', 1, 3);
		const jugador = actorEn('player', 4, 1);

		expect(esPeligroso(goblin, tile(2, 1))).toBe(true);
		expect(esPeligroso(goblin, tile(2, 3))).toBe(false);
		expect(Acciones.avanzar(goblin, tile(1, 1), tile(2, 1))).toBe(false);
		expect(Acciones.avanzar(otro, tile(1, 3), tile(2, 3))).toBe(true);
		expect(Efectos.tiene(otro, 'wet')).toBe(true);
		poner(3, 1, 'dirt_floor');
		expect(Acciones.avanzar(jugador, tile(4, 1), tile(3, 1))).toBe(true);
		expect(Acciones.avanzar(jugador, tile(3, 1), tile(2, 1))).toBe(true);
		expect(Efectos.tiene(jugador, 'poisoned')).toBe(true);
	});

});

describe('la IA, los caminos y la fauna (TRAI-1 a TRAI-4)', () => {

	test('un lobo persigue a un nadador por el agua profunda; un goblin, no', () => {
		excavarArea(0, 0, 12, 0);
		fila(3, 8, 0, 'deep_water');
		const lobo = actorEn('wolf', 1, 0);
		const goblin = actorEn('goblin', 0, 0);
		const presa = nadador(10, 0);

		expect(siguientePaso(lobo, presa.posicion)).toBe(tile(2, 0));
		Mapa.obtenerTile(lobo.posicion).actor = null;
		tile(2, 0).actor = lobo;
		expect(siguientePaso(lobo, presa.posicion)).toBe(tile(3, 0));
		expect(siguientePaso(goblin, presa.posicion)).toBeNull();
	});

	test.each([
		['deer', true],
		['rabbit', false],
	] as const)('un %s que huye, con el agua profunda como única salida | se mete: %s', (id, seMete) => {
		excavarArea(0, 0, 3, 0);
		poner(3, 0, 'deep_water');
		const jugador = actorEn('player', 1, 0);
		const presa = actorEn(id, 2, 0);
		presa.aiComp.estadoActual = 'flee';
		presa.aiComp.agresores = [jugador.idInstancia];

		turno(presa);

		expect(tile(3, 0).actor === presa).toBe(seMete);
	});

	test('el camino del clic de un nadador cruza el agua profunda; sin el trait, solo llega hasta ella', () => {
		excavarArea(0, 0, 8, 2);
		fila(0, 8, 1, 'deep_water');
		const conTrait = nadador(4, 0);
		calcularFOV(conTrait);
		expect(caminoConocido(conTrait, tile(4, 2))).toHaveLength(2);

		tile(4, 0).actor = null;
		const comun = actorEn('player', 4, 0);
		calcularFOV(comun);
		expect(caminoConocido(comun, tile(4, 2))).toBeNull();
		expect(buscarAccion(comun, tile(4, 2), 'caminar').motivo).toBe('You don\'t know a way there.');
		expect(buscarAccion(comun, tile(4, 1), 'caminar').motivo).toBeUndefined();
		expect(buscarAccion(conTrait, tile(4, 1), 'caminar').motivo).toBeUndefined();
	});

	test('los peces de un chunk de lago | quedan en el agua', () => {
		RNG.setSemilla('peces');
		let chunk: ChunkPos | null = null;
		for (let r = 1; r < 40 && !chunk; r++) {
			for (let cx = -r; cx <= r && !chunk; cx++) {
				for (const cy of [-r, r]) {
					if (grupoDelChunk({ cx, cy, cz: 0 })?.id === ('fish' as IdEntidad)) {
						chunk = { cx, cy, cz: 0 };
						break;
					}
				}
			}
		}
		expect(chunk).not.toBeNull();

		poblar([chunk]);

		const peces = EventManager.obtenerActores().filter((actor) => actor.id === 'fish');
		expect(peces.length).toBeGreaterThan(0);
		peces.forEach((pez) => expect(Mapa.obtenerTile(pez.posicion).terreno.flags.has('AGUA')).toBe(true));
	});

});

describe('el contenido (TRAC-1 a TRAC-4)', () => {

	test('el nadador cruza el agua profunda: cada paso cuesta el triple y sale mojado', () => {
		excavarArea(0, 0, 4, 0);
		poner(2, 0, 'deep_water');
		const conTrait = nadador(1, 0);

		expect(Acciones.bump(conTrait, { x: 1, y: 0 } as never)).toBe(true);
		expect(tile(2, 0).actor).toBe(conTrait);
		expect(conTrait.aiComp.multiplicadorDeCosto).toBe(3);
		expect(Efectos.tiene(conTrait, 'wet')).toBe(true);
	});

	test('un enano no puede elegir el trait nadador', () => {
		const trait = RegistroDeTraits.obtener('swimmer');

		expect(razaLoPermite(trait, 'dwarf')).toBe(false);
		expect(razaLoPermite(trait, 'human')).toBe(true);
	});

	test('guardar y cargar conserva al nadador en el agua profunda, mojado, y al pez en el agua', () => {
		excavarArea(0, 0, 4, 4);
		poner(2, 2, 'deep_water');
		poner(3, 3, 'shallow_water');
		const conTrait = nadador(2, 2);
		sufrirPeligro(conTrait);
		const pez = EntidadFactory.crearEntidad('fish' as IdEntidad);
		tile(3, 3).actor = pez;

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(tile(2, 2).actor).toBe(cargado);
		expect(cargado.traits).toEqual(['swimmer']);
		expect(Efectos.tiene(cargado, 'wet')).toBe(true);
		expect(tile(3, 3).actor?.id).toBe('fish');
	});

});
