import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import { SIN_PAGAR_LA_CAMA } from '../../src/entidades/actividades/dormir';
import Actor from '../../src/entidades/Actor';
import { monedasDe } from '../../src/entidades/comercio';
import { duracionDeCrafteo, lugaresParaConstruir, motivoParaNoCraftear, tieneCerca } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { leccionesDe } from '../../src/entidades/maestros';
import { CON_ESA_CARGA, motivoParaNoLlevar } from '../../src/entidades/monturas';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { motivoParaNoAlquilar } from '../../src/entidades/posada';
import { cambiarReputacion, reputacionCon } from '../../src/entidades/reputacion';
import { motivoParaNoAbrirSello } from '../../src/entidades/sellos';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import { biomaDeLaZona } from '../../src/mapa/biomas/biomas';
import { ESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { tiempoDelCieloEn } from '../../src/mapa/meteorologia/meteorologia';
import { obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';
import { actorEn, distancia, excavarArea, levantarPared, local, tile, turno } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** Las reglas que traen las locaciones de los niveles (spec `specs/archivo/62-locaciones-por-nivel.md`): la posada, los porteros, el hechicero y sus gólems, los pasos angostos y los talleres. */

const HORA = 3_600_000;
/** La partida empieza a mediodía: con esto, son las 22. */
const DE_NOCHE = 10 * HORA;

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('reglas de las locaciones');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	excavarArea(0, 0, 24, 12);
	jugador = actorEn('player', 5, 5);
	jugador.inventarioComp.items.splice(0);
});

afterAll(() => Tiempo.reiniciar());

function darle(id: string, cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function enPartidaNueva(): Actor {
	comenzarNuevaPartida();
	return EventManager.obtenerJugador() as Actor;
}

/** Un NPC fuera de la cola (actúa con `turno`), con su lugar de trabajo donde está. */
function npcEn(id: IdEntidad, x: number, y: number): Actor {
	const npc = actorEn(id, x, y);
	EventManager.quitar(npc);
	npc.aiComp.trabajo = local(x, y);
	return npc;
}

function poner(x: number, y: number, { terreno, feature }: { terreno?: string, feature?: string }): void {
	if (terreno) tile(x, y).terreno = EntidadFactory.obtenerDefinicion(terreno as IdEntidad);
	if (feature) tile(x, y).feature = EntidadFactory.obtenerDefinicion(feature as IdEntidad);
}

describe('La posada (LPB-4)', () => {

	test('alquilar una cama | cuesta 5 monedas, una vez por noche', () => {
		const posadero = npcEn('innkeeper', 6, 5);
		expect(motivoParaNoAlquilar(jugador, posadero)).toBe('You need 5 coins; you have 0.');
		expect(Acciones.alquilarCama(jugador, posadero)).toBe(false);
		darle('coin', 12);

		expect(Acciones.alquilarCama(jugador, posadero)).toBe(true);
		expect(monedasDe(jugador)).toBe(7);
		expect(Efectos.tiene(jugador, 'lodged')).toBe(true);
		expect(motivoParaNoAlquilar(jugador, posadero)).toBe('You already paid for a bed.');
		expect(motivoParaNoAlquilar(jugador, npcEn('merchant', 4, 5))).toBe('The merchant doesn\'t rent beds.');
	});

	test('dormir en su cama | solo habiéndola pagado, y sin la penalidad de la intemperie', () => {
		poner(5, 5, { feature: 'inn_bed' });
		Necesidades.fijar(jugador, 'fatigue', 900);
		expect(Actividades.motivoParaEmpezar(jugador, 'dormir')).toBe(SIN_PAGAR_LA_CAMA);

		Efectos.aplicar(jugador, 'lodged');

		expect(Actividades.motivoParaEmpezar(jugador, 'dormir')).toBeUndefined();
		expect(Necesidades.eficaciaDelDescanso(jugador)).toBeGreaterThanOrEqual(1);
	});

	test('dormir en la posada de un pueblo, en la superficie | descansa más que afuera', () => {
		jugador = enPartidaNueva();
		const { cx, cy } = jugador.posicion;
		const cama = Mapa.obtenerTile({ cx, cy, cz: 0, tx: 1, ty: 1 });
		const afuera = Mapa.obtenerTile({ cx, cy, cz: 0, tx: 3, ty: 1 });
		[cama, afuera].forEach((lugar) => {
			lugar.actor = null;
			lugar.feature = null;
		});
		cama.terreno = EntidadFactory.obtenerDefinicion('wooden_floor');
		cama.feature = EntidadFactory.obtenerDefinicion('inn_bed');
		afuera.terreno = EntidadFactory.obtenerDefinicion('grass_floor');
		afuera.actor = jugador;
		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(0.75);
		afuera.actor = null;
		cama.actor = jugador;
		expect(Necesidades.eficaciaDelDescanso(jugador)).toBeGreaterThanOrEqual(1);
	});

	test('el posadero | de noche sigue en su puesto, despierto', () => {
		const posadero = npcEn('innkeeper', 6, 5);
		darle('coin', 5);
		Tiempo.fijarTranscurrido(DE_NOCHE);
		for (let i = 0; i < 20; i++) turno(posadero);

		expect(distancia(posadero, jugador)).toBe(1);
		expect(motivoParaNoAlquilar(jugador, posadero)).toBeUndefined();
	});

});

describe('Los porteros (LPB-4)', () => {

	/** Una muralla en la fila 9 con un portón en (12, 9), con la tranca al norte, donde está el portero. El jugador queda adentro, lejos. */
	function portonAlSur(terreno: string): Actor {
		for (let x = 0; x <= 24; x++) levantarPared(x, 9, 9);
		poner(12, 9, { terreno });
		return npcEn('gatekeeper', 12, 8);
	}

	test('al caer la noche | cierra el portón, que queda trabado, y a la mañana lo abre', () => {
		const portero = portonAlSur('open_gate_north');
		turno(portero);
		expect(tile(12, 9).terreno.id).toBe('open_gate_north');

		Tiempo.fijarTranscurrido(DE_NOCHE);
		turno(portero);
		expect(tile(12, 9).terreno.id).toBe('barred_gate_north');

		Tiempo.fijarTranscurrido(24 * HORA);
		turno(portero);
		expect(tile(12, 9).terreno.flags.has('INTRANSITABLE')).toBe(false);
	});

	test('de noche | le abre al que se acerca, si no es hostil; afuera, el portón no se destraba', () => {
		const portero = portonAlSur('barred_gate_north');
		Tiempo.fijarTranscurrido(DE_NOCHE);
		turno(portero);
		expect(tile(12, 9).terreno.id).toBe('barred_gate_north');

		tile(5, 5).actor = null;
		tile(12, 10).actor = jugador;
		expect(Acciones.destrabar(jugador, tile(12, 9))).toBe(false);
		turno(portero);
		expect(tile(12, 9).terreno.id).not.toBe('barred_gate_north');
		turno(portero);
		expect(tile(12, 9).terreno.flags.has('INTRANSITABLE')).toBe(false);

		// Cuando se aleja, lo vuelve a trabar.
		tile(12, 10).actor = null;
		tile(2, 11).actor = jugador;
		for (let i = 0; i < 3; i++) turno(portero);
		expect(tile(12, 9).terreno.id).toBe('barred_gate_north');
	});

	test('un enemigo del pueblo en la puerta | no le abre', () => {
		const portero = portonAlSur('barred_gate_north');
		Tiempo.fijarTranscurrido(DE_NOCHE);
		const bandido = actorEn('bandit', 12, 10);

		for (let i = 0; i < 5; i++) turno(portero);

		expect(bandido.posicion).toBeTruthy();
		expect(tile(12, 9).terreno.id).toBe('barred_gate_north');
	});

	test('sin un portón al lado | espera', () => {
		const portero = npcEn('gatekeeper', 14, 6);
		turno(portero);
		expect(portero.posicion).toMatchObject(local(14, 6));
	});

});

describe('El hechicero y sus gólems (LPC-3)', () => {

	test('no ataca si no lo atacan; atacado, sí', () => {
		const hechicero = npcEn('sorcerer', 8, 5);
		for (let i = 0; i < 20; i++) turno(hechicero);
		expect(hechicero.aiComp.estadoActual).toBe('idle');

		hechicero.aiComp.agresores = [jugador.idInstancia];
		yaLoDescubrio(hechicero, jugador);
		turno(hechicero);
		expect(hechicero.aiComp.estadoActual).toBe('combat');
	});

	test('aprender de él | cobra y da su confianza; con 25, abre el sello', () => {
		poner(12, 5, { terreno: 'sealed_door' });
		const hechicero = npcEn('sorcerer', 6, 5);
		darle('coin', 2000);
		const hechizos = leccionesDe(hechicero, jugador).filter((leccion) => leccion.tipo === 'hechizo');
		expect(hechizos.length).toBeGreaterThan(3);
		expect(leccionesDe(hechicero, jugador).filter((leccion) => leccion.tipo === 'skill')).toHaveLength(2);
		expect(motivoParaNoAbrirSello(jugador, hechicero)).toBe('The sorcerer doesn\'t trust you enough yet. Learn from them first.');
		expect(Acciones.abrirSello(jugador, hechicero)).toBe(false);

		const aprendibles = hechizos.filter(({ motivo }) => !motivo);
		aprendibles.slice(0, 3).forEach((leccion) => {
			if (leccion.tipo === 'hechizo') expect(Acciones.aprenderHechizo(jugador, hechicero, leccion.hechizo.id)).toBe(true);
		});
		expect(reputacionCon(jugador, 'sorcerers')).toBe(10 * Math.min(3, aprendibles.length));

		cambiarReputacion(jugador, 'sorcerers', 25);
		expect(motivoParaNoAbrirSello(jugador, hechicero)).toBeUndefined();
		expect(Acciones.abrirSello(jugador, hechicero)).toBe(true);
		expect(tile(12, 5).terreno.id).toBe('closed_door');
		expect(motivoParaNoAbrirSello(jugador, hechicero)).toBe('Nothing is sealed here any more.');
	});

	test('el gólem | ataca a quien entra en lo que cuida, salvo a quien el hechicero deja pasar', () => {
		const golem = npcEn('tower_golem', 10, 5);
		for (let i = 0; i < 5; i++) turno(golem);
		expect(golem.aiComp.estadoActual).toBe('idle');

		tile(5, 5).actor = null;
		tile(8, 5).actor = jugador;
		cambiarReputacion(jugador, 'sorcerers', 25);
		turno(golem);
		expect(golem.aiComp.estadoActual).toBe('idle');

		cambiarReputacion(jugador, 'sorcerers', -10);
		turno(golem);
		expect(golem.aiComp.estadoActual).toBe('combat');
	});

});

describe('El respiradero (LPD-1)', () => {

	test('con más del 75 % de la carga | no se cruza; con menos, sí', () => {
		poner(6, 5, { terreno: 'narrow_vent' });
		expect(motivoParaNoLlevar(jugador, tile(6, 5))).toBeUndefined();
		const maximo = Stats.valor(jugador, 'pesoMaximo');
		const piedra = EntidadFactory.crearItem('stone', 1);
		agregarAlInventario(jugador, EntidadFactory.crearItem('stone', Math.ceil((0.8 * maximo) / piedra.peso)));

		expect(motivoParaNoLlevar(jugador, tile(6, 5))).toBe(CON_ESA_CARGA);
		expect(CON_ESA_CARGA).toBe('You can\'t squeeze through with that load.');
		expect(Acciones.bump(jugador, ESTE)).toBe(false);
		expect(jugador.posicion).toMatchObject(local(5, 5));

		jugador.inventarioComp.items.splice(0);
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(jugador.posicion).toMatchObject(local(6, 5));
	});

});

describe('Los talleres (LPA-2, LPB-2, LPD-1)', () => {

	test('la muela del molino | sirve de molinillo y muele cuatro veces más rápido', () => {
		const harina = RegistroDeRecetas.obtener('flour');
		expect(tieneCerca(jugador, harina)).toBe(false);
		poner(6, 5, { feature: 'quern' });
		const conMolinillo = duracionDeCrafteo(jugador, harina);
		poner(6, 5, { feature: 'millstone' });

		expect(tieneCerca(jugador, harina)).toBe(true);
		expect(duracionDeCrafteo(jugador, harina)).toBe(Math.round(conMolinillo / 4));
	});

	test('la forja enana | sirve de forja y trabaja más rápido', () => {
		const acero = RegistroDeRecetas.obtener('steel_longsword');
		poner(6, 5, { feature: 'forge' });
		const conForja = duracionDeCrafteo(jugador, acero);
		poner(6, 5, { feature: 'dwarven_forge' });
		expect(duracionDeCrafteo(jugador, acero)).toBeCloseTo(conForja / 1.5, -1);
	});

	test('la forja a medio hacer | se termina con cuatro lingotes, solo donde está', () => {
		const terminar = RegistroDeRecetas.obtener('finish_forge');
		jugador.recetasAprendidas = ['finish_forge'];
		darle('iron_ingot', 4);
		darle('stone_hammer');
		expect(lugaresParaConstruir(jugador, terminar)).toEqual([]);
		expect(motivoParaNoCraftear(jugador, terminar)).toBe('You need to stand next to an unfinished forge.');
		poner(6, 6, { feature: 'unfinished_forge' });
		expect(lugaresParaConstruir(jugador, terminar)).toEqual([tile(6, 6)]);

		EventManager.avanzar();
		expect(Actividades.empezar(jugador, 'craftear', { receta: 'finish_forge', origen: tile(6, 6).posicion })).toBe(true);
		for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) EventManager.avanzar({ pasosDeActividad: 20 });

		expect(tile(6, 6).feature.id).toBe('forge');
		expect(jugador.inventarioComp.items.some(({ id }) => id === 'iron_ingot')).toBe(false);
	});

});

describe('La cumbre (LPD-2)', () => {

	test('donde nieva | la nevada es una ventisca, y en el resto, no', () => {
		RNG.setSemilla('ventisca');
		const lugar = lugarFrio();
		const cumbre = Mapa.obtenerTile(lugar);
		const nevadas: number[] = [];
		for (let hora = 6; hora < 24 * 60 && nevadas.length < 3; hora++) {
			if (tiempoDelCieloEn(lugar, hora * HORA) === 'nieve') nevadas.push(hora * HORA);
		}
		expect(nevadas.length).toBeGreaterThan(0);

		cumbre.terreno = EntidadFactory.obtenerDefinicion('windswept_snow');

		nevadas.forEach((cuando) => expect(tiempoDelCieloEn(lugar, cuando)).toBe('ventisca'));
	});

	function lugarFrio(): PosicionLocal {
		for (let x = 0; x < 6000; x += 100) {
			const lugar = obtenerLocal({ x, y: 1500, z: 0 });
			if (['tundra', 'mountains'].includes(biomaDeLaZona(lugar).id)) return lugar;
		}
		throw new Error('No hay tundra ni montaña');
	}

});

describe('Guardar y cargar', () => {

	test('el portero, el gólem con su enemigo y la cama pagada', () => {
		const portero = npcEn('gatekeeper', 8, 5);
		const golem = npcEn('tower_golem', 10, 5);
		golem.aiComp.agresores = [jugador.idInstancia];
		Efectos.aplicar(jugador, 'lodged');
		cambiarReputacion(jugador, 'sorcerers', 30);

		const [elPortero, elGolem, elJugador] = [portero, golem, jugador].map((actor) => deserializar(JSON.parse(JSON.stringify(serializar(actor)))));

		expect(elPortero.aiComp.idle).toBe('puesto');
		expect(elPortero.aiComp.trabajo).toEqual(portero.aiComp.trabajo);
		expect(elGolem.aiComp.idle).toBe('guardian');
		expect(elGolem.aiComp.agresores).toEqual([jugador.idInstancia]);
		expect(elGolem.guarda).toEqual({ reputacion: 25, radio: 2 });
		expect(Efectos.tiene(elJugador, 'lodged')).toBe(true);
		expect(reputacionCon(elJugador, 'sorcerers')).toBe(30);
	});

	test('los tiles nuevos y el jugador en la partida | iguales', () => {
		const lugar = Mapa.buscarTileLibreCercano(enPartidaNueva().posicion, 8);
		lugar.terreno = EntidadFactory.obtenerDefinicion('dirt_road');
		lugar.feature = EntidadFactory.obtenerDefinicion('unfinished_forge');

		const datos = JSON.parse(JSON.stringify(capturarPartida()));
		restaurarPartida(datos);

		const elLugar = Mapa.obtenerTile(lugar.posicion);
		expect(elLugar).not.toBe(lugar);
		expect([elLugar.terreno.id, elLugar.feature.id]).toEqual(['dirt_road', 'unfinished_forge']);
	});

});
