import { casiMuerto } from '../cuerpoDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';
import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { itemParaCurar, necesitaCura } from '../../src/entidades/AI-states/consumibles';
import { ataqueADistancia, ataqueArrojando, resolverAtaque } from '../../src/entidades/combate';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';

/** Las heridas en combate (spec `specs/archivo/19-heridas-y-enfermedades.md`, punto 2). */

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;
const HORA = 60 * MINUTO;

let jugador: Actor;
let goblin: Actor;
let tileDelGoblin: Tile;

function ids(actor: Actor): string[] {
	return Efectos.activos(actor).map(({ id }) => id);
}

function armar(actor: Actor, id: IdEntidad): void {
	const arma = EntidadFactory.crearItem(id);
	agregarAlInventario(actor, arma);
	Acciones.equipar(actor, arma);
}

beforeEach(() => {
	RNG.setSemilla('heridas');
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	goblin = yaLoDescubrio(EntidadFactory.crearEntidad('goblin'));
	new Tile({ cx: 0, cy: 0, cz: 1, tx: 1, ty: 1 }).actor = jugador;
	tileDelGoblin = new Tile({ cx: 0, cy: 0, cz: 1, tx: 2, ty: 1 });
	tileDelGoblin.actor = goblin;
	armar(jugador, 'rusty_dagger');
});

describe('un golpe que hiere (HERC-1 a HERC-3)', () => {

	test('con la daga y una tirada de herida que entra | el goblin sangra y tiene una herida, y el evento los lleva', () => {
		const ataques: EventosDeJuego['ataque'][] = [];
		Eventos.suscribir('ataque', (datos) => ataques.push(datos));

		Acciones.atacar(jugador, tileDelGoblin, dadosFijos({ tirada: 2, herida: 0 }));

		expect(ids(goblin)).toEqual(['bleeding', 'wounded']);
		expect(ataques[0].efectos).toEqual(['bleeding', 'wounded']);
	});

	test('con una tirada de herida que no entra | no hiere', () => {
		Acciones.atacar(jugador, tileDelGoblin, dadosFijos({ tirada: 2, herida: 0.99 }));

		expect(ids(goblin)).toEqual([]);
	});

	test('un crítico | hiere sin tirar', () => {
		const tiradas: number[] = [];
		const dados = { ...dadosFijos({ tirada: 1, critico: 0 }), herida: () => {
			tiradas.push(1);
			return 0.99;
		} };

		const resultado = resolverAtaque(jugador, goblin, dados);

		expect(resultado.efectos).toEqual(['bleeding', 'wounded']);
		expect(tiradas).toEqual([]);
	});

	test('un fallo, un golpe absorbido entero y un golpe con el garrote | no hieren ni consumen números del RNG', () => {
		const antes = RNG.obtenerEstado();
		const delRng = { acierto: () => 0.99, daño: () => 3, critico: () => 0.99, herida: () => RNG.getRandom() };

		expect(resolverAtaque(jugador, goblin, delRng).efectos).toEqual([]);
		Stats.agregarModificador(goblin, { fuente: 'test', nombre: 'test', stat: 'armadura', tipo: 'suma', valor: 20 });
		expect(resolverAtaque(jugador, goblin, { ...delRng, acierto: () => 0 }).efectos).toEqual([]);
		Stats.quitarModificadores(goblin, 'test');
		armar(jugador, 'club');
		expect(resolverAtaque(jugador, goblin, { ...delRng, acierto: () => 0 }).efectos).toEqual([]);
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('un golpe que mata | no aplica efectos', () => {
		casiMuerto(goblin);
		const ataques: EventosDeJuego['ataque'][] = [];
		Eventos.suscribir('ataque', (datos) => ataques.push(datos));

		Acciones.atacar(jugador, tileDelGoblin, dadosFijos({ tirada: 6, herida: 0 }));

		expect(ataques[0]).toMatchObject({ mata: true, efectos: [] });
	});

	test('la mordida de un zombi | contagia la fiebre de tumba', () => {
		const zombi = EntidadFactory.crearEntidad('zombie');
		tileDelGoblin.actor = null;
		tileDelGoblin.actor = zombi;
		const tileDelJugador = new Tile({ cx: 0, cy: 0, cz: 1, tx: 1, ty: 1 });
		tileDelJugador.actor = null;
		tileDelJugador.actor = jugador;

		Acciones.atacar(zombi, tileDelJugador, dadosFijos({ tirada: 2, herida: 0 }));

		expect(ids(jugador)).toEqual(['feverish']);
	});

	test('una flecha y una lanza arrojada | también hieren', () => {
		const arco = EntidadFactory.crearEntidad('goblin_archer');
		new Tile({ cx: 0, cy: 0, cz: 1, tx: 5, ty: 1 }).actor = arco;

		const disparo = { ataque: ataqueADistancia(arco), distancia: 4 };
		const lanza = EntidadFactory.crearItem('spear');

		expect(resolverAtaque(arco, jugador, dadosFijos({ tirada: 3, herida: 0 }), disparo).efectos).toEqual(['bleeding', 'wounded']);
		expect(ataqueArrojando(lanza).alGolpear).toEqual(lanza.arrojadizoComp.alGolpear);
		expect(ataqueArrojando(EntidadFactory.crearItem('stone')).alGolpear).toBeUndefined();
	});

});

describe('el sangrado y la herida con el tiempo (HERC-4)', () => {

	test('sangrar 3 minutos | quita 9 de vida y después termina', () => {
		Efectos.aplicar(jugador, 'bleeding');
		const vida = jugador.statsComp.salud.actual;

		Efectos.avanzar(jugador, 3 * MINUTO);

		expect(vida - jugador.statsComp.salud.actual).toBe(9);
		expect(ids(jugador)).toEqual([]);
	});

	test('una venda | corta el sangrado', () => {
		Efectos.aplicar(jugador, 'bleeding');

		expect(Acciones.usar(jugador, jugador.inventarioComp.items.find((item) => item.id === 'bandage'))).toBe(true);

		expect(ids(jugador)).toEqual([]);
	});

	test('una herida sin tratar 1 h | se vuelve una infección, con evoluciono y sin terminado; 40 h después, una septicemia', () => {
		const evoluciones: string[] = [];
		const terminados: string[] = [];
		Eventos.suscribir('efectoEvoluciono', ({ efecto, siguiente }) => evoluciones.push(`${ efecto.id }>${ siguiente.id }`));
		Eventos.suscribir('efectoTerminado', ({ efecto }) => terminados.push(efecto.id));
		Efectos.aplicar(jugador, 'wounded');
		const constitucion = Stats.valor(jugador, 'CON');

		Efectos.avanzar(jugador, HORA);

		expect(ids(jugador)).toEqual(['infected']);
		expect(Stats.valor(jugador, 'CON')).toBe(constitucion - 2);
		Efectos.avanzar(jugador, 40 * HORA);
		expect(ids(jugador)).toEqual(['septic']);
		expect(Stats.valor(jugador, 'CON')).toBe(constitucion - 4);
		expect(evoluciones).toEqual(['wounded>infected', 'infected>septic']);
		expect(terminados).toEqual([]);
	});

	test('la milenrama | quita la herida, que ya no evoluciona', () => {
		Efectos.aplicar(jugador, 'wounded');
		const milenrama = EntidadFactory.crearItem('sprig_of_yarrow');
		agregarAlInventario(jugador, milenrama);

		Acciones.usar(jugador, milenrama);
		Efectos.avanzar(jugador, 2 * HORA);

		expect(ids(jugador)).toEqual([]);
	});

	test('2 h de una vez (un actor que se pone al día) | pasa a la infección y la infección ya lleva 1 h', () => {
		Efectos.aplicar(goblin, 'wounded');

		Efectos.avanzar(goblin, 2 * HORA);

		expect(Efectos.activos(goblin)).toEqual([expect.objectContaining({ id: 'infected', restante: 39 * HORA })]);
	});

	test('la septicemia | mata con el tiempo, con su causa', () => {
		const muertes: EventosDeJuego['muerte'][] = [];
		Eventos.suscribir('muerte', (datos) => muertes.push(datos));
		Efectos.aplicar(goblin, 'septic');

		Efectos.avanzar(goblin, 10 * HORA);

		expect(muertes).toEqual([expect.objectContaining({ objetivo: goblin, causa: 'septic' })]);
	});

	test('guardar y cargar | conserva la herida con su tiempo, y vence a la misma hora', () => {
		Efectos.aplicar(jugador, 'wounded');
		Efectos.avanzar(jugador, 20 * MINUTO);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));
		Efectos.avanzar(copia, 40 * MINUTO - 1);
		expect(ids(copia)).toEqual(['wounded']);
		Efectos.avanzar(copia, 1);

		expect(ids(copia)).toEqual(['infected']);
	});

});

describe('no se descansa sangrando (HERC-5)', () => {

	test('sangrando | no se puede descansar ni dormir, con el motivo', () => {
		Efectos.aplicar(jugador, 'bleeding');
		jugador.statsComp.salud.actual = 10;
		jugador.carencias.fatigue = 1000;

		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toBe('You can\'t rest while you\'re bleeding.');
		expect(Actividades.motivoParaEmpezar(jugador, 'descansar', { duracion: MINUTO })).toBe('You can\'t rest while you\'re bleeding.');
		expect(Actividades.motivoParaEmpezar(jugador, 'dormir')).toBe('You can\'t rest while you\'re bleeding.');
	});

	test('con la herida pero sin sangrar | se puede descansar', () => {
		Efectos.aplicar(jugador, 'wounded');
		jugador.statsComp.salud.actual = 10;

		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toBeUndefined();
	});

	test('con septicemia, que quita vida de a poco | se puede descansar, esperar y dormir', () => {
		Efectos.aplicar(jugador, 'septic');
		jugador.statsComp.salud.actual = 10;
		jugador.carencias.fatigue = 1000;

		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toBeUndefined();
		expect(Actividades.motivoParaEmpezar(jugador, 'esperar', { objetivo: 'horas', duracion: 60 * MINUTO })).toBeUndefined();
		expect(Actividades.motivoParaEmpezar(jugador, 'dormir')).toBeUndefined();
	});

	test('descansando, empieza a sangrar y se pausa | no se puede retomar hasta vendarse', () => {
		jugador.statsComp.salud.actual = 10;
		Actividades.empezar(jugador, 'descansar');
		Efectos.aplicar(jugador, 'bleeding');
		Actividades.interrumpir(jugador, 'you are losing health');

		expect(Actividades.motivoParaRetomar(jugador)).toBe('You can\'t rest while you\'re bleeding.');
		Efectos.quitar(jugador, 'bleeding');
		expect(Actividades.motivoParaRetomar(jugador)).toBeUndefined();
	});

});

describe('la IA se cura las heridas (HERC-6)', () => {

	test('un goblin que sangra y lleva una venda | la elige para curarse', () => {
		Efectos.aplicar(goblin, 'bleeding');
		agregarAlInventario(goblin, EntidadFactory.crearItem('bandage'));

		expect(necesitaCura(goblin)).toBe(true);
		expect(itemParaCurar(goblin, goblin)?.id).toBe('bandage');
	});

});
