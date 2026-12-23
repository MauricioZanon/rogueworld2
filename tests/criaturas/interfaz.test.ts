import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { regenerar } from '../../src/entidades/regeneracion';
import { TURNOS_PARA_LEVANTARSE } from '../../src/entidades/rasgos';
import { levantarCaidos } from '../../src/mapa/caidos';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { Opciones } from '../../src/utils/opciones/Opciones';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { Consejos, escucharConsejos } from '../../src/vistas/gamescreen/utils/consejos';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { entradaDeLaEnciclopedia } from '../../src/vistas/gamescreen/utils/entradaDeLaEnciclopedia';
import { escucharCombate } from '../../src/vistas/gamescreen/utils/mensajesDeCombate';
import { escucharEfectos } from '../../src/vistas/gamescreen/utils/mensajesDeEfectos';
import { escucharIA } from '../../src/vistas/gamescreen/utils/mensajesDeIA';
import { casiMuerto } from '../cuerpoDePrueba';
import { dadosFijos } from '../dadosFijos';
import { actorEn, conVida, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

/** Lo que el jugador ve y aprende de las criaturas (spec `specs/archivo/61-criaturas.md`, punto 8). */

conTodoIluminado();

let jugador: Actor;
let bajas: (() => void)[];

const textos = (): string[] => useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
const armar = (id: string): void => { ponerEquipo(jugador, EntidadFactory.crearItem(id as IdEntidad)); };
const enemigo = (id: string, x = 3): Actor => {
	const actor = actorEn(id as IdEntidad, x, 3);
	calcularFOV(jugador);
	return actor;
};
const lineas = (id: string): string[] => entradaDeLaEnciclopedia('criaturas', id, jugador).lineas;

beforeEach(() => {
	RNG.setSemilla('interfaz de las criaturas');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	excavarArea(0, 0, 12, 6);
	jugador = actorEn('player', 2, 3);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mensajesConsola: [] });
	bajas = [escucharCombate(), escucharEfectos(), escucharIA()];
});
afterEach(() => {
	bajas.forEach((baja) => baja());
	jest.restoreAllMocks();
});

describe('la consola (CRU-2) y la enciclopedia (CRU-1)', () => {

	test('un espadazo a un esqueleto | shrugs off the blow, y queda anotado que resiste los cortes; de un golpe contundente, nada', () => {
		enemigo('skeleton');
		armar('club');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 2 }));
		expect(textos().join()).not.toContain('shrugs off');
		expect(lineas('skeleton')).not.toContain('Shrugs off cutting blows.');

		armar('long_sword');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 4 }));

		expect(textos()[0]).toBe('You hit the skeleton in the torso: 1 damage. The skeleton shrugs off the blow.');
		expect(lineas('skeleton')).toContain('Shrugs off cutting blows.');
		expect(lineas('skeleton')).not.toContain('Shrugs off piercing blows.');
	});

	test('un golpe de otro, a la vista | también se aprende; fuera de la vista, no', () => {
		enemigo('skeleton', 6);
		const guardia = actorEn('guard', 7, 3);
		calcularFOV(jugador);
		Acciones.atacar(guardia, tile(6, 3), dadosFijos({ tirada: 4 }));
		expect(lineas('skeleton')).toContain('Shrugs off piercing blows.');

		jugador.rasgosDescubiertos = undefined;
		jugador.visionComp.tilesVisibles = new Set();
		Acciones.atacar(guardia, tile(6, 3), dadosFijos({ tirada: 4 }));
		expect(jugador.rasgosDescubiertos).toBeUndefined();
	});

	test('un espadazo a un espectro | Your long sword passes through the wraith!, y la enciclopedia da la pista', () => {
		enemigo('wraith');
		armar('long_sword');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 5 }));
		expect(textos()[0]).toContain('Your long sword passes through the wraith!');
		expect(lineas('wraith')).toContain('Your weapon passes through it. Silver or magic might work.');
	});

	test('el trol | sus heridas se cierran, y se levanta; los dos se anotan', () => {
		const trol = conVida(enemigo('bog_troll'), 10);
		regenerar(trol, 1000);
		regenerar(trol, 1000);
		expect(textos()).toEqual(['The bog troll\'s wounds close.']);
		expect(lineas('bog_troll')).toContain('Its wounds close on their own. Fire might stop that.');

		casiMuerto(trol);
		armar('long_sword');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 8 }));
		Tiempo.avanzar(TURNOS_PARA_LEVANTARSE, 'second');
		levantarCaidos();
		expect(textos()[0]).toBe('The bog troll rises again!');
		expect(lineas('bog_troll')).toContain('It rises again after it dies, unless its corpse is burned or butchered.');
	});

	test('quemar su cadáver | lo cuenta', () => {
		casiMuerto(enemigo('bog_troll'));
		armar('long_sword');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 8 }));
		jugador.inventarioComp.items.push(EntidadFactory.crearItem('tinderbox' as IdEntidad));
		Acciones.incendiar(jugador, tile(3, 3));
		expect(textos()[0]).toBe('The bog troll corpse burns. It won\'t rise again.');
	});

	test('asustarse | You are frightened!', () => {
		Efectos.aplicar(jugador, 'frightened');
		expect(textos()).toEqual(['You are frightened!']);
	});

	test('un jefe | se lo llama por su nombre, y al morir la consola y la enciclopedia lo dicen', () => {
		casiMuerto(enemigo('goblin_warchief'));
		expect(describirTile(tile(3, 3), jugador.visionComp, jugador).join(' ')).toContain('Skarra Bonegrinder, the goblin warchief');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 20 }));
		expect(textos().slice(0, 2)).toEqual(['Skarra Bonegrinder is dead.', 'You kill the goblin warchief!']);
		expect(lineas('goblin_warchief')).toContain('Skarra Bonegrinder is dead.');
	});

});

describe('el consejo (CRU-3)', () => {

	test('al primer golpe del jugador que resisten | una sola vez', () => {
		Opciones.olvidarConsejos();
		bajas.push(escucharConsejos());
		enemigo('skeleton');
		armar('club');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 1 }));
		expect(Consejos.enLaFila()).not.toContain('resistencia');
		armar('long_sword');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 1 }));
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 1 }));
		expect(Consejos.enLaFila().filter((id) => id === 'resistencia')).toHaveLength(1);
	});

});
