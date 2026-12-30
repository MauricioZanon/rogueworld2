import type { TipoDeDaño } from '../../src/datos/esquemas/componentes';
import Acciones from '../../src/entidades/acciones/Acciones';
import { accionesPosibles } from '../../src/entidades/acciones/accionesPosibles';
import { golpear } from '../../src/entidades/acciones/golpear';
import { motivoParaNoUsar } from '../../src/entidades/acciones/Usar';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { ataqueDe, dañoEsperado, resolverAtaque } from '../../src/entidades/combate';
import { motivoParaNoCorrer } from '../../src/entidades/correr';
import {
	armaduraEn, curarPartes, dañoEnParte, dañoParaMatar, estadoDeParte, impide, motivoParaNoPonerse, partesDe, partesQueTrata, resistenciaDeParte, seArrastra, tiempoParaCurarse
} from '../../src/entidades/cuerpo';
import { usarInvulnerabilidad } from '../../src/entidades/debug/interruptores';
import { bajarDolor, dolerle, dolorDe, dolorQueSiente, loParalizaElDolor, nivelDeDolor } from '../../src/entidades/dolor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { motivoParaNoLeer } from '../../src/entidades/lectura';
import { regenerar } from '../../src/entidades/regeneracion';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { dadosFijos } from '../dadosFijos';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

conTodoIluminado();

/** Las partes del cuerpo, las fracturas, el dolor y la curación lenta (spec `specs/archivo/50-partes-del-cuerpo.md`, puntos 2 a 7). */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

let jugador: Actor;
let goblin: Actor;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Los ids de los datos nuevos no están en `IDS_ENTIDADES`: el código no los usa directamente. */
function crear(id: string): Actor {
	return EntidadFactory.crearEntidad(id as IdEntidad) as Actor;
}

function darle(actor: Actor, id: string, cantidad = 1): Item {
	return agregarAlInventario(actor, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function ponerle(actor: Actor, id: string): Item {
	const item = darle(actor, id);
	expect(Acciones.equipar(actor, item)).toBe(true);
	return item;
}

/** Un golpe ya resuelto del goblin (o de `atacante`) al actor del tile, con ese daño en esa parte. */
function darUnGolpe(objetivo: Actor, parte: string, daño: number, { critico = false, tipoDeDaño = 'corte', efectos = [], atacante = goblin }: {
	critico?: boolean, tipoDeDaño?: TipoDeDaño, efectos?: string[], atacante?: Actor,
} = {}): void {
	golpear(atacante, Mapa.obtenerTile(objetivo.posicion), { acerto: true, critico, tirada: daño, daño, absorbido: 0, efectos, parte }, { tipo: 'cuerpoACuerpo', skill: 'unarmed', tipoDeDaño });
}

/** Deja la parte con esa fracción de su resistencia de daño. */
function lastimar(actor: Actor, parte: string, fraccion: number): void {
	actor.partes = { ...actor.partes, [parte]: fraccion * resistenciaDeParte(actor, parte) };
}

beforeEach(() => {
	RNG.setSemilla('partes del cuerpo');
	Mapa.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	goblin = EntidadFactory.crearEntidad('goblin');
	tile(1, 1).actor = jugador;
	tile(2, 1).actor = goblin;
	calcularFOV(jugador);
	yaLoDescubrio(goblin);
});

describe('dónde pega un golpe (PCG-1 a PCG-4)', () => {

	test('un golpe de 5 en la pierna izquierda | deja 5 de daño ahí y baja 5 la vida', () => {
		const vida = jugador.statsComp.salud.actual;

		darUnGolpe(jugador, 'left_leg', 5);

		expect(jugador.partes).toEqual({ left_leg: 5 });
		expect(dañoEnParte(jugador, 'right_leg')).toBe(0);
		expect(jugador.statsComp.salud.actual).toBe(vida - 5);
	});

	test('atacar con la parte fijada | el daño va a esa parte y el evento la dice', () => {
		const partes: string[] = [];
		Eventos.suscribir('ataque', ({ parte }) => partes.push(parte));

		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ tirada: 2, parte: 'right_arm' }));
		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ tirada: 2 }));

		expect(partes).toEqual(['right_arm', 'torso']);
		expect(goblin.partes).toEqual({ right_arm: 2, torso: 2 });
	});

	test('en 10 000 golpes | la cabeza recibe cerca del 8 %, y el torso, del 36 %', () => {
		const cuantos: Record<string, number> = {};
		for (let i = 0; i < 10_000; i++) {
			const { parte, acerto } = resolverAtaque(jugador, goblin);
			if (acerto) cuantos[parte] = (cuantos[parte] ?? 0) + 1;
		}
		const total = Object.values(cuantos).reduce((suma, uno) => suma + uno, 0);

		expect(cuantos.head / total).toBeGreaterThan(0.065);
		expect(cuantos.head / total).toBeLessThan(0.095);
		expect(cuantos.torso / total).toBeGreaterThan(0.33);
		expect(cuantos.torso / total).toBeLessThan(0.39);
	});

	test('los estados | por el daño sobre la resistencia', () => {
		const estados = [0, 0.24, 0.25, 0.49, 0.5, 0.99, 1].map((fraccion) => {
			lastimar(jugador, 'left_leg', fraccion);
			return estadoDeParte(jugador, 'left_leg');
		});

		expect(estados).toEqual(['sana', 'sana', 'herida', 'herida', 'malherida', 'malherida', 'inutilizada']);
	});

	test('más daño que la resistencia | la parte queda en su resistencia', () => {
		darUnGolpe(jugador, 'left_arm', 30);

		expect(dañoEnParte(jugador, 'left_arm')).toBe(resistenciaDeParte(jugador, 'left_arm'));
	});

	test.each([
		['la cabeza', 'head', [18], 'a crushed skull'],
		['el torso, de a golpes que suman el 80 %', 'torso', [20, 20], 'a caved-in chest'],
	])('destruir %s | mata aunque quede vida, con su causa', (_, parte, golpes, causa) => {
		const muertes: string[] = [];
		Eventos.suscribir('muerte', ({ causa: porque }) => muertes.push(porque));
		expect(golpes.reduce((suma, uno) => suma + uno, 0)).toBeLessThan(jugador.statsComp.salud.actual);

		golpes.forEach((daño) => darUnGolpe(jugador, parte, daño));

		expect(muertes).toEqual([causa]);
		expect(EventManager.partidaTerminada()).toBe(true);
		expect(tile(1, 1).actor).toBeNull();
	});

	test('golpes que no destruyen la cabeza ni el torso | no matan: queda con 1 de vida y puede seguir', () => {
		const muertes: string[] = [];
		Eventos.suscribir('muerte', ({ causa }) => muertes.push(causa));
		const vida = jugador.statsComp.salud.actual;

		for (let i = 0; i < 10; i++) darUnGolpe(jugador, 'left_leg', 15);
		darUnGolpe(jugador, 'torso', 10);

		expect(vida).toBeLessThan(150);
		expect(muertes).toEqual([]);
		expect(jugador.statsComp.salud.actual).toBe(1);
		expect(tile(1, 1).actor).toBe(jugador);
	});

	test('lo que no pega en una parte | mata al llegar a 0 de vida', () => {
		Efectos.aplicar(goblin, 'bleeding', { parte: 'left_leg' });
		goblin.statsComp.salud.actual = 1;

		Efectos.avanzar(goblin, 60_000);

		expect(tile(2, 1).actor).toBeNull();
	});

	test('el daño que hace falta para matarlo a golpes | más que la vida, y menos con el torso dañado; sin partes, la vida', () => {
		const vida = jugador.statsComp.salud.actual;
		const entero = dañoParaMatar(jugador);
		lastimar(jugador, 'torso', 0.9);

		expect(entero).toBeGreaterThan(vida);
		expect(dañoParaMatar(jugador)).toBeLessThan(vida);
		const murcielago = crear('giant_bat');
		expect(dañoParaMatar(murcielago)).toBe(murcielago.statsComp.salud.actual);
	});

	test.each(['head', 'torso'])('un lobo | muere igual por %s', (parte) => {
		const lobo = crear('wolf');
		tile(3, 1).actor = lobo;

		darUnGolpe(lobo, parte, Math.ceil(resistenciaDeParte(lobo, parte)), { atacante: jugador });

		expect(tile(3, 1).actor).toBeNull();
	});

	test('un murciélago | sin partes: el golpe solo baja la vida', () => {
		const murcielago = crear('giant_bat');
		tile(3, 1).actor = murcielago;

		Acciones.atacar(jugador, tile(3, 1), dadosFijos());

		expect(partesDe(murcielago)).toEqual([]);
		expect(murcielago.partes).toBeUndefined();
	});

	test('el jugador invulnerable | la cabeza queda en 1 menos que su resistencia', () => {
		usarInvulnerabilidad(true);
		try {
			darUnGolpe(jugador, 'head', 40);

			expect(dañoEnParte(jugador, 'head')).toBe(resistenciaDeParte(jugador, 'head') - 1);
			expect(tile(1, 1).actor).toBe(jugador);
		} finally {
			usarInvulnerabilidad(false);
		}
	});

});

describe('la armadura por parte (PCA-1 y PCA-2)', () => {

	test('con la armadura de cuero | un golpe en el torso resta 1; en la pierna, 0', () => {
		ponerle(jugador, 'leather_armor');
		const daño = (parte: string): number => resolverAtaque(goblin, jugador, dadosFijos({ tirada: 6, parte })).absorbido;

		expect([daño('torso'), daño('left_arm'), daño('left_leg')]).toEqual([1, 1, 0]);
		expect(Stats.valor(jugador, 'armadura')).toBe(0);
	});

	test('con un gorro y piel de piedra | la cabeza suma los dos; el torso, solo el hechizo', () => {
		ponerle(jugador, 'leather_cap');
		Efectos.aplicar(jugador, 'stoneskin');
		const hechizo = Stats.valor(jugador, 'armadura');

		expect(hechizo).toBeGreaterThan(0);
		expect(armaduraEn(jugador, 'head')).toBe(hechizo + 1);
		expect(armaduraEn(jugador, 'torso')).toBe(hechizo);
	});

	test('el daño esperado | baja con la armadura, pero menos que si cubriera todo el cuerpo', () => {
		const sinNada = dañoEsperado(goblin, jugador);
		ponerle(jugador, 'leather_cap');
		const conGorro = dañoEsperado(goblin, jugador);
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'armadura', tipo: 'suma', valor: 1 });

		expect(conGorro).toBeLessThan(sinNada);
		expect(dañoEsperado(goblin, jugador)).toBeLessThan(conGorro);
	});

	test('una partida de antes, con la armadura como modificador | no cuenta dos veces; la del anillo, sí queda', () => {
		const cota = ponerle(jugador, 'chain_mail');
		ponerle(jugador, 'ring_of_protection');
		const datos = serializar(jugador);
		datos.modificadores.push({ fuente: `equipo:${ cota.idInstancia }`, nombre: 'chain mail', stat: 'armadura', tipo: 'suma', valor: 2 });

		const copia = deserializar(datos);

		expect(Stats.valor(copia, 'armadura')).toBe(1);
		expect(armaduraEn(copia, 'torso')).toBe(3);
	});

});

describe('las consecuencias (PCC-1 a PCC-4)', () => {

	test('una pierna malherida | -25 de velocidad y no corre; sana, vuelve', () => {
		const velocidad = Stats.valor(jugador, 'velocidad');
		lastimar(jugador, 'left_leg', 0.5);

		expect(Stats.valor(jugador, 'velocidad')).toBe(velocidad - 25);
		expect(motivoParaNoCorrer(jugador)).toBe('Your leg is too hurt to run.');

		delete jugador.partes;
		expect(Stats.valor(jugador, 'velocidad')).toBe(velocidad);
		expect(motivoParaNoCorrer(jugador)).toBeUndefined();
	});

	test('las dos piernas inutilizadas | la velocidad baja al mínimo', () => {
		lastimar(jugador, 'left_leg', 1);
		expect(seArrastra(jugador)).toBe(false);
		lastimar(jugador, 'right_leg', 1);

		expect(seArrastra(jugador)).toBe(true);
		expect(Stats.explicar(jugador, 'velocidad').partes).toContainEqual(expect.objectContaining({ tipo: 'minimo' }));
	});

	test('la cabeza, los brazos y el torso | percepción y visión, puntería y stamina', () => {
		const antes = { percepcion: Stats.valor(jugador, 'percepcion'), vision: Stats.valor(jugador, 'rangoVision'), punteria: Stats.valor(jugador, 'punteria'), stamina: Stats.valor(jugador, 'staminaMaxima') };
		lastimar(jugador, 'head', 0.5);
		lastimar(jugador, 'torso', 0.5);
		lastimar(jugador, 'left_arm', 0.25);
		lastimar(jugador, 'right_arm', 0.5);

		expect(Stats.valor(jugador, 'percepcion')).toBe(antes.percepcion - 4);
		expect(Stats.valor(jugador, 'rangoVision')).toBe(antes.vision - 2);
		expect(Stats.valor(jugador, 'punteria')).toBe(antes.punteria - 4);
		expect(Stats.valor(jugador, 'staminaMaxima')).toBe(Math.floor(antes.stamina * 0.75));
	});

	test('con el brazo derecho inutilizado y una lanza | no puede atacar y el motivo lo dice; tampoco se la puede volver a poner', () => {
		const lanza = ponerle(jugador, 'spear');
		lastimar(jugador, 'right_arm', 1);
		const motivo = 'You can\'t wield the spear with your arm like this.';
		const vida = goblin.statsComp.salud.actual;

		expect(Acciones.atacar(jugador, tile(2, 1), dadosFijos())).toBe(false);
		expect(goblin.statsComp.salud.actual).toBe(vida);
		expect(accionesPosibles(jugador, tile(2, 1)).find(({ id }) => id === 'atacar').motivo).toBe(motivo);
		expect(Acciones.desequipar(jugador, 'manoPrincipal')).toBe(true);
		expect(motivoParaNoPonerse(jugador, lanza)).toBe(motivo);
		expect(Acciones.equipar(jugador, lanza)).toBe(false);
	});

	test('con el brazo izquierdo inutilizado | el escudo no da esquiva; con el derecho, sí', () => {
		const sinEscudo = Stats.valor(jugador, 'esquiva');
		ponerle(jugador, 'wooden_shield');
		const conEscudo = Stats.valor(jugador, 'esquiva');
		expect(conEscudo).toBeGreaterThan(sinEscudo);

		lastimar(jugador, 'right_arm', 1);
		expect(Stats.valor(jugador, 'esquiva')).toBe(conEscudo);
		lastimar(jugador, 'left_arm', 1);
		expect(impide(jugador, 'escudo')).toBe(true);
		// El escudo sigue estorbando.
		expect(Stats.valor(jugador, 'esquiva')).toBe(sinEscudo - Stats.valor(jugador, 'estorbo'));
	});

	test('un goblin con la lanza y un brazo inutilizado | pelea con el ataque natural, sin soltarla', () => {
		const lanza = ponerle(goblin, 'spear');
		lastimar(goblin, 'left_arm', 1);

		expect(ataqueDe(goblin).arma).toBeUndefined();
		expect(goblin.inventarioComp.equipo.manoPrincipal).toBe(lanza);
		expect(Acciones.atacar(goblin, tile(1, 1), dadosFijos())).toBe(true);
	});

	test('un lobo con las patas traseras inutilizadas | es más lento', () => {
		const lobo = crear('wolf');
		const velocidad = Stats.valor(lobo, 'velocidad');
		lastimar(lobo, 'hind_legs', 1);

		expect(Stats.valor(lobo, 'velocidad')).toBe(velocidad - 50);
	});

});

describe('los efectos de una parte (PCE-1 y PCE-2)', () => {

	const HERIDAS = { efectos: ['bleeding', 'wounded'] };

	test('dos golpes que hieren en dos partes | dos sangrados; la venda en la pierna quita solo ese', () => {
		darUnGolpe(jugador, 'left_arm', 2, HERIDAS);
		darUnGolpe(jugador, 'left_leg', 2, HERIDAS);
		const sangrados = (): string[] => Efectos.activos(jugador).filter(({ id }) => id === 'bleeding').map(({ parte }) => parte);
		expect(sangrados()).toEqual(['left_arm', 'left_leg']);

		expect(Acciones.usar(jugador, darle(jugador, 'bandage'), jugador, { parte: 'left_leg' })).toBe(true);

		expect(sangrados()).toEqual(['left_arm']);
		expect(Efectos.tiene(jugador, 'tended', { parte: 'left_leg' })).toBe(true);
		expect(Efectos.tiene(jugador, 'tended', { parte: 'left_arm' })).toBe(false);
	});

	test('sin decir la parte | trata la primera en el orden del cuerpo', () => {
		darUnGolpe(jugador, 'left_leg', 2, HERIDAS);
		darUnGolpe(jugador, 'left_arm', 2, HERIDAS);

		Acciones.usar(jugador, darle(jugador, 'bandage'));

		expect(Efectos.tiene(jugador, 'bleeding', { parte: 'left_arm' })).toBe(false);
		expect(Efectos.tiene(jugador, 'bleeding', { parte: 'left_leg' })).toBe(true);
	});

	test('un sangrado en otra parte | no renueva el primero', () => {
		Efectos.aplicar(jugador, 'bleeding', { parte: 'left_arm' });
		Efectos.avanzar(jugador, MINUTO);
		const queda = Efectos.activos(jugador)[0].restante;
		Efectos.aplicar(jugador, 'bleeding', { parte: 'torso' });

		expect(Efectos.activos(jugador)[0].restante).toBe(queda);
		expect(Efectos.activos(jugador)[1].restante).toBeGreaterThan(queda);
	});

	test('una venda sana | no hace nada; con una parte lastimada sin tratar, sí; ya tratada, no', () => {
		const venda = darle(jugador, 'bandage', 3);
		expect(motivoParaNoUsar(jugador, venda)).toBeDefined();
		jugador.partes = { torso: 5 };
		expect(partesQueTrata(venda, jugador).map(({ id }) => id)).toEqual(['torso']);
		expect(motivoParaNoUsar(jugador, venda, jugador, { parte: 'left_leg' })).toBe('It wouldn\'t do anything for your left leg.');

		expect(Acciones.usar(jugador, venda)).toBe(true);

		expect(motivoParaNoUsar(jugador, venda)).toBeDefined();
	});

	test('un sangrado de antes de las partes, sin parte | la venda lo quita', () => {
		Efectos.aplicar(jugador, 'bleeding');

		expect(Acciones.usar(jugador, darle(jugador, 'bandage'))).toBe(true);

		expect(Efectos.activos(jugador)).toEqual([]);
	});

	test('una infección | evoluciona en su parte', () => {
		Efectos.aplicar(jugador, 'wounded', { parte: 'left_arm' });

		Efectos.avanzar(jugador, HORA);

		expect(Efectos.activos(jugador)).toEqual([expect.objectContaining({ id: 'infected', parte: 'left_arm' })]);
	});

});

describe('las fracturas (PCE-3 a PCE-5)', () => {

	const GARROTE = { tipoDeDaño: 'contundente' as const };

	test('un garrotazo que deja la pierna malherida | la fractura: inutilizada aunque el daño se cure, hasta entablillarla y pasar 10 días', () => {
		const fracturas: string[] = [];
		Eventos.suscribir('fractura', ({ parte }) => fracturas.push(parte));
		darUnGolpe(jugador, 'left_leg', 15, GARROTE);
		expect(fracturas).toEqual(['left_leg']);
		expect(Efectos.tiene(jugador, 'fractured', { parte: 'left_leg' })).toBe(true);
		delete jugador.partes;
		expect(estadoDeParte(jugador, 'left_leg')).toBe('inutilizada');
		Efectos.avanzar(jugador, 20 * DIA);
		expect(estadoDeParte(jugador, 'left_leg')).toBe('inutilizada');

		expect(Acciones.usar(jugador, darle(jugador, 'splint'))).toBe(true);

		expect(Efectos.activos(jugador)).toEqual([expect.objectContaining({ id: 'splinted', parte: 'left_leg', restante: 10 * DIA })]);
		Efectos.avanzar(jugador, (10 * DIA) - 1);
		expect(estadoDeParte(jugador, 'left_leg')).toBe('inutilizada');
		Efectos.avanzar(jugador, 1);
		expect(estadoDeParte(jugador, 'left_leg')).toBe('sana');
	});

	test('con filo, un golpe leve o en el torso | no fracturan; un crítico contundente leve, sí', () => {
		darUnGolpe(jugador, 'left_leg', 15);
		darUnGolpe(jugador, 'right_leg', 5, GARROTE);
		darUnGolpe(jugador, 'torso', 21, { ...GARROTE, critico: true });
		expect(Efectos.tiene(jugador, 'fractured')).toBe(false);

		darUnGolpe(jugador, 'right_arm', 2, { ...GARROTE, critico: true });

		expect(Efectos.tiene(jugador, 'fractured', { parte: 'right_arm' })).toBe(true);
	});

	test('un garrotazo en una pierna entablillada | la vuelve a romper', () => {
		Efectos.aplicar(jugador, 'splinted', { parte: 'left_leg' });

		darUnGolpe(jugador, 'left_leg', 16, GARROTE);

		expect(Efectos.activos(jugador).map(({ id }) => id)).toEqual(['fractured']);
	});

	test('el ataque de verdad con un garrote | fractura por la skill del arma', () => {
		ponerle(goblin, 'club');

		Acciones.atacar(goblin, tile(1, 1), dadosFijos({ tirada: 4, critico: 0, parte: 'left_arm' }));

		expect(Efectos.tiene(jugador, 'fractured', { parte: 'left_arm' })).toBe(true);
	});

	test('guardar y cargar con una pierna entablillada | conserva el efecto, su parte, lo que falta, el daño y el dolor', () => {
		Efectos.aplicar(jugador, 'splinted', { parte: 'left_leg' });
		Efectos.avanzar(jugador, 4 * DIA);
		jugador.partes = { left_leg: 12.5 };
		jugador.dolor = 37;

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.efectos).toEqual([expect.objectContaining({ id: 'splinted', parte: 'left_leg', restante: 6 * DIA })]);
		expect(copia.partes).toEqual({ left_leg: 12.5 });
		expect(copia.dolor).toBe(37);
	});

	test('una parte que su cuerpo ya no tiene | se olvida al cargar', () => {
		const datos = serializar(jugador);
		datos.partes = { tail: 4 };

		expect(deserializar(datos).partes).toBeUndefined();
	});

});

describe('el dolor (DLR-1 a DLR-5)', () => {

	test('un golpe de 20 | 20 de dolor (leve: -1 a los atributos y la percepción); en la cabeza, 30', () => {
		const fuerza = Stats.valor(jugador, 'STR');
		darUnGolpe(jugador, 'torso', 20);
		expect(jugador.dolor).toBe(20);
		expect(nivelDeDolor(jugador)).toBe('leve');
		expect(Stats.valor(jugador, 'STR')).toBe(fuerza - 1);
		expect(Stats.valor(jugador, 'WIS')).toBe(jugador.statsComp.base.WIS);

		delete jugador.dolor;
		darUnGolpe(jugador, 'head', 20);
		expect(jugador.dolor).toBe(30);
	});

	test.each([[19, null], [20, 'leve'], [40, 'fuerte'], [60, 'muyFuerte'], [80, 'insoportable']])('dolor %d | %s', (dolor, nivel) => {
		jugador.dolor = dolor;

		expect(nivelDeDolor(jugador)).toBe(nivel);
	});

	test('el reloj | lo baja 1 por minuto; con una fractura, no baja de 30 aunque pase el día', () => {
		jugador.dolor = 50;
		bajarDolor(jugador, 10 * MINUTO);
		expect(jugador.dolor).toBe(40);

		Efectos.aplicar(jugador, 'fractured', { parte: 'left_leg' });
		bajarDolor(jugador, DIA);
		expect(dolorDe(jugador)).toBe(30);

		Efectos.quitar(jugador, 'fractured');
		bajarDolor(jugador, DIA);
		expect(jugador.dolor).toBeUndefined();
	});

	test('con dolor 45 | no se descansa; con el té de sauce, sí', () => {
		jugador.statsComp.salud.actual = 20;
		jugador.dolor = 45;
		tile(2, 1).actor = null;
		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toBe('You\'re in too much pain to rest.');

		Efectos.aplicar(jugador, 'eased');

		expect(dolorQueSiente(jugador)).toBe(20);
		expect(jugador.dolor).toBe(45);
		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toBeUndefined();
	});

	test('muy fuerte | no duerme ni lee', () => {
		tile(2, 1).actor = null;
		const libro = darle(jugador, 'herbal');
		jugador.dolor = 60;
		jugador.carencias = { ...jugador.carencias, fatigue: 960 };

		expect(Actividades.motivoParaEmpezar(jugador, 'dormir')).toBe('You\'re in too much pain to sleep.');
		expect(motivoParaNoLeer(jugador, libro)).toBe('You\'re in too much pain to read.');
	});

	test('insoportable | con el dado fijo, pierde el turno y lo avisa; sin tanto dolor, no tira', () => {
		jugador.dolor = 80;
		expect(loParalizaElDolor(jugador, { dolor: () => 0.19 })).toBe(true);
		expect(loParalizaElDolor(jugador, { dolor: () => 0.2 })).toBe(false);
		jugador.dolor = 79;
		const dado = jest.fn(() => 0);
		expect(loParalizaElDolor(jugador, { dolor: dado })).toBe(false);
		expect(dado).not.toHaveBeenCalled();

		jugador.dolor = 80;
		const avisos: unknown[] = [];
		Eventos.suscribir('paralizado', ({ actor }) => avisos.push(actor));
		EventManager.agregar(jugador);
		const turno = jugador.aiComp.proximoTurno;
		const accion = jest.fn(() => true);
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0);
		try {
			expect(EventManager.accionDelJugador(accion)).toBe(true);
		} finally {
			jest.restoreAllMocks();
		}

		expect(accion).not.toHaveBeenCalled();
		expect(avisos).toEqual([jugador]);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
	});

	test.each([
		['willow_bark', 'soothed', 20], ['willow_tea', 'eased', 25], ['poppy_tincture', 'drowsy', 50], ['flask_of_beer', 'tipsy', 15], ['bottle_of_wine', 'tipsy', 15],
	])('%s | %s: calma %d', (id, efecto, calma) => {
		jugador.dolor = 70;

		expect(EntidadFactory.crearItem(id as IdEntidad).usoComp.efectos).toEqual([efecto]);
		Efectos.aplicar(jugador, efecto);

		expect(dolorQueSiente(jugador)).toBe(70 - calma);
	});

	test('más golpes | no pasa de 100', () => {
		jugador.dolor = 95;

		dolerle(jugador, 10);

		expect(jugador.dolor).toBe(100);
	});

});

describe('la curación lenta (CUR-1 a CUR-3)', () => {

	test('una pierna malherida (60 %) | vuelve a herida en 1 día despierto y a sana en 3; durmiendo, antes', () => {
		lastimar(jugador, 'left_leg', 0.6);
		curarPartes(jugador, DIA, false);
		expect(estadoDeParte(jugador, 'left_leg')).toBe('herida');
		curarPartes(jugador, 2 * DIA, false);
		expect(estadoDeParte(jugador, 'left_leg')).toBe('sana');

		lastimar(jugador, 'left_leg', 0.6);
		curarPartes(jugador, 1.5 * DIA, true);
		expect(estadoDeParte(jugador, 'left_leg')).toBe('sana');
	});

	test('tratada | se cura una vez y media más rápido mientras dura la venda, y el tiempo que falta lo cuenta', () => {
		lastimar(jugador, 'left_leg', 0.6);
		const sinVenda = tiempoParaCurarse(jugador, 'left_leg');
		expect(sinVenda).toBeCloseTo(4.8 * DIA, -1);
		Efectos.aplicar(jugador, 'tended', { parte: 'left_leg' });
		expect(tiempoParaCurarse(jugador, 'left_leg')).toBeCloseTo(4.3 * DIA, -1);

		curarPartes(jugador, DIA, false);

		expect(dañoEnParte(jugador, 'left_leg') / resistenciaDeParte(jugador, 'left_leg')).toBeCloseTo(0.4125);
	});

	test('fracturada | no se cura hasta entablillarla', () => {
		lastimar(jugador, 'left_leg', 0.6);
		Efectos.aplicar(jugador, 'fractured', { parte: 'left_leg' });
		const daño = dañoEnParte(jugador, 'left_leg');
		curarPartes(jugador, 5 * DIA, false);
		expect(dañoEnParte(jugador, 'left_leg')).toBe(daño);
		expect(tiempoParaCurarse(jugador, 'left_leg')).toBeNull();

		Efectos.convertir(jugador, 'fractured', 'splinted', { parte: 'left_leg' });
		curarPartes(jugador, 5 * DIA, false);

		expect(jugador.partes).toBeUndefined();
	});

	// Con 0,05 por minuto son 13 h 20 min despierto: el criterio de la spec dice "más de un día", que con ese número no se cumple.
	test('la vida del jugador, de 10 a 50 | más de 13 horas despierto, y un tercio durmiendo', () => {
		jugador.statsComp.salud.actual = 10;
		regenerar(jugador, 13 * HORA);
		expect(jugador.statsComp.salud.actual).toBeCloseTo(49);

		jugador.statsComp.salud.actual = 10;
		jugador.actividad = { id: 'dormir', transcurrido: 0 };
		regenerar(jugador, 5 * HORA);
		expect(jugador.statsComp.salud.actual).toBe(50);
	});

});
