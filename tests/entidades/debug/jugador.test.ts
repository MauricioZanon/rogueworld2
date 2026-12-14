import { golpear } from '../../../src/entidades/acciones/golpear';
import Actor from '../../../src/entidades/Actor';
import type { ResultadoDeAtaque } from '../../../src/entidades/combate';
import { esInvulnerable, invulnerabilidadPrendida, usarInvulnerabilidad } from '../../../src/entidades/debug/interruptores';
import { alternarTrait, curarDelTodo, fijarAtributo, fijarMana, fijarSalud, revivir } from '../../../src/entidades/debug/jugador';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Mana } from '../../../src/entidades/magia/mana';
import { Necesidades } from '../../../src/entidades/necesidades/Necesidades';
import { experienciaParaNivel } from '../../../src/entidades/skills/niveles';
import { Skills } from '../../../src/entidades/skills/Skills';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { forzarTiempo, tiempoForzado } from '../../../src/mapa/meteorologia/meteorologia';
import { useStore } from '../../../src/store/store';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../../src/utils/partida/nuevaPartida';
import RNG from '../../../src/utils/RNG/RNG';

const HORA = 60 * 60 * 1000;

let jugador: Actor;

/** Un golpe de un goblin que hace ese daño. */
function golpe(daño: number): void {
	const goblin = EntidadFactory.crearEntidad('goblin');
	// Solo da el golpe: no está en el mapa, así que no puede quedar en la cola.
	EventManager.quitar(goblin);
	const resultado = { acerto: true, critico: false, daño, absorbido: 0, efectos: [] } as unknown as ResultadoDeAtaque;
	golpear(goblin, Mapa.obtenerTile(jugador.posicion), resultado, { tipo: 'cuerpoACuerpo', skill: 'desarmado' });
}

function guardarYCargar(): Actor {
	return restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));
}

beforeEach(() => {
	Eventos.reiniciar();
	RNG.setSemilla('debug del jugador');
	comenzarNuevaPartida();
	jugador = useStore.getState().player as Actor;
});

afterEach(() => {
	usarInvulnerabilidad(false);
});

describe('Full heal (DBGJ-1)', () => {

	test('deja la vida y el maná al máximo, sin carencias y sin efectos', () => {
		jugador.statsComp.salud.actual = 3;
		Necesidades.fijar(jugador, 'hambre', 400);
		Efectos.aplicar(jugador, 'sangrado');
		Mana.gastar(jugador, Mana.maximo(jugador) / 2);
		expect(Efectos.tiene(jugador, 'hambriento')).toBe(true);

		curarDelTodo(jugador);

		expect(jugador.statsComp.salud.actual).toBe(Stats.valor(jugador, 'saludMaxima'));
		expect(Mana.actual(jugador)).toBe(Mana.maximo(jugador));
		expect(Necesidades.carencia(jugador, 'hambre')).toBe(0);
		expect(Efectos.activos(jugador)).toHaveLength(0);
	});

});

describe('Revive (DBGJ-2)', () => {

	test('vuelve a poner al jugador en el mapa y en la cola, y la partida sigue', () => {
		golpe(9999);
		expect(EventManager.partidaTerminada()).toBe(true);
		expect(Mapa.obtenerTile(jugador.posicion).actor).toBeNull();

		expect(revivir(jugador)).toBe(true);

		expect(Mapa.obtenerTile(jugador.posicion).actor).toBe(jugador);
		expect(EventManager.obtenerCola()).toContain(jugador);
		expect(EventManager.partidaTerminada()).toBe(false);
		expect(jugador.statsComp.salud.actual).toBe(Stats.valor(jugador, 'saludMaxima'));
		EventManager.avanzar();
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

	test('con la partida en curso no hace nada', () => {
		expect(revivir(jugador)).toBe(false);
	});

});

describe('Invulnerable (DBGJ-3)', () => {

	test('un golpe que lo mataría lo deja en 1 de vida, sin emitir muerte', () => {
		const muertes = jest.fn();
		Eventos.suscribir('muerte', muertes);
		usarInvulnerabilidad(true);

		golpe(9999);

		expect(jugador.statsComp.salud.actual).toBe(1);
		expect(EventManager.partidaTerminada()).toBe(false);
		expect(muertes).not.toHaveBeenCalled();
	});

	test('apagada, el mismo golpe lo mata', () => {
		golpe(9999);
		expect(EventManager.partidaTerminada()).toBe(true);
	});

	test('sus carencias no crecen', () => {
		usarInvulnerabilidad(true);
		const antes = { ...jugador.carencias };
		Necesidades.avanzar(jugador, 10 * HORA);
		expect(jugador.carencias).toEqual(antes);
	});

	test('solo protege al jugador', () => {
		usarInvulnerabilidad(true);
		expect(esInvulnerable(jugador)).toBe(true);
		expect(esInvulnerable(EntidadFactory.crearEntidad('goblin'))).toBe(false);
	});

	test('empezar una partida nueva apaga la invulnerabilidad y el clima forzado (DBG-7)', () => {
		usarInvulnerabilidad(true);
		forzarTiempo('tormenta');
		comenzarNuevaPartida();
		expect(invulnerabilidadPrendida()).toBe(false);
		expect(tiempoForzado()).toBeNull();
	});

});

describe('Set health, attributes, mana (DBGJ-4, DBGJ-5, DBGJ-8)', () => {

	test('la vida queda entre 1 y la máxima', () => {
		fijarSalud(jugador, 5);
		expect(jugador.statsComp.salud.actual).toBe(5);
		fijarSalud(jugador, 0);
		expect(jugador.statsComp.salud.actual).toBe(1);
		fijarSalud(jugador, 9999);
		expect(jugador.statsComp.salud.actual).toBe(Stats.valor(jugador, 'saludMaxima'));
	});

	test('el atributo base es el elegido, y los modificadores se suman encima', () => {
		const sinModificadores = Stats.valor(jugador, 'STR') - Stats.baseDeLaDefinicion(jugador, 'STR') - (jugador.atributos.STR ?? 0);
		fijarAtributo(jugador, 'STR', 15);
		expect(Stats.valor(jugador, 'STR')).toBe(15 + sinModificadores);
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'STR', tipo: 'suma', valor: 2 });
		expect(Stats.valor(jugador, 'STR')).toBe(17 + sinModificadores);
	});

	test('bajar la CON baja la vida actual con la máxima', () => {
		fijarAtributo(jugador, 'CON', 2);
		expect(jugador.statsComp.salud.actual).toBeLessThanOrEqual(Stats.valor(jugador, 'saludMaxima'));
	});

	test('el maná se vacía, se llena o toma un valor', () => {
		fijarMana(jugador, 0);
		expect(Mana.actual(jugador)).toBe(0);
		fijarMana(jugador, 3);
		expect(Mana.actual(jugador)).toBe(Math.min(3, Mana.maximo(jugador)));
		fijarMana(jugador, 9999);
		expect(Mana.actual(jugador)).toBe(Mana.maximo(jugador));
	});

});

describe('Skills (DBGJ-6)', () => {

	test('la skill toma el nivel elegido, también para bajar', () => {
		const subidas = jest.fn();
		Eventos.suscribir('skillSubio', subidas);
		Skills.fijarNivel(jugador, 'armas_cortas', 3);
		expect(Skills.nivel(jugador, 'armas_cortas')).toBe(3);
		expect(subidas).toHaveBeenCalledTimes(1);

		Skills.fijarNivel(jugador, 'armas_cortas', 1);
		expect(Skills.nivel(jugador, 'armas_cortas')).toBe(1);
		expect(Skills.experiencia(jugador, 'armas_cortas')).toBe(experienciaParaNivel(1));
		expect(subidas).toHaveBeenCalledTimes(1);

		Skills.fijarNivel(jugador, 'armas_cortas', 0);
		expect(Skills.experiencia(jugador, 'armas_cortas')).toBe(0);
	});

});

describe('Needs (DBGJ-7)', () => {

	test('en el umbral, tiene su efecto y no el del anterior; en 0, ninguno', () => {
		Necesidades.fijar(jugador, 'sed', 720);
		expect(Efectos.tiene(jugador, 'muy_sediento')).toBe(true);
		expect(Efectos.tiene(jugador, 'sediento')).toBe(false);
		Necesidades.fijar(jugador, 'sed', 0);
		expect(Efectos.tiene(jugador, 'muy_sediento')).toBe(false);
		expect(Efectos.tiene(jugador, 'sediento')).toBe(false);
	});

});

describe('Traits (DBGJ-10)', () => {

	test('un trait que agrega un flag lo da, y quitarlo lo saca', () => {
		expect(jugador.flags.has('NADA')).toBe(false);
		expect(alternarTrait(jugador, 'nadador')).toBe(true);
		expect(jugador.flags.has('NADA')).toBe(true);
		expect(alternarTrait(jugador, 'nadador')).toBe(false);
		expect(jugador.flags.has('NADA')).toBe(false);
	});

});

describe('Guardar y cargar', () => {

	test('conserva lo que cambió el debug, pero no la invulnerabilidad', () => {
		fijarAtributo(jugador, 'DEX', 14);
		Skills.fijarNivel(jugador, 'arcos', 2);
		Necesidades.fijar(jugador, 'hambre', 400);
		fijarMana(jugador, 1);
		Efectos.aplicar(jugador, 'regeneracion');
		alternarTrait(jugador, 'nadador');
		fijarSalud(jugador, 4);
		usarInvulnerabilidad(true);

		const cargado = guardarYCargar();

		expect(Stats.valor(cargado, 'DEX')).toBe(Stats.valor(jugador, 'DEX'));
		expect(Skills.nivel(cargado, 'arcos')).toBe(2);
		expect(Necesidades.carencia(cargado, 'hambre')).toBe(400);
		expect(Mana.actual(cargado)).toBe(1);
		expect(Efectos.tiene(cargado, 'regeneracion')).toBe(true);
		expect(cargado.traits).toContain('nadador');
		expect(cargado.statsComp.salud.actual).toBe(4);
		expect(invulnerabilidadPrendida()).toBe(false);
	});

});
