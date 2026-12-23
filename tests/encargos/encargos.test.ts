import Acciones from '../../src/entidades/acciones/Acciones';
import type Actor from '../../src/entidades/Actor';
import { monedasDe, motivoParaNoVender } from '../../src/entidades/comercio';
import {
	abandonarEncargo, aldeaDe, diasQueQuedan, encargosQueOfrece, monedasDelEncargo, motivoParaAceptar, motivoParaCobrar, PERDIDA_POR_FALLAR, plazoDelEncargo, progresoDe
} from '../../src/entidades/encargos/encargos';
import * as generacion from '../../src/entidades/encargos/generacion';
import type Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { conoceLaLocacion } from '../../src/entidades/mapaDelMundo/conocimiento';
import { cambiarReputacion, reputacionCon } from '../../src/entidades/reputacion';
import { grupoDelChunk, poblar } from '../../src/mapa/fauna/Fauna';
import { construirRegion, Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, toString } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { MS_POR_DIA_DE_JUEGO } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { ALDEA_DEL_ESTE, alLadoDeUnVecino, conEncargo, elJugador, unEncargo } from './encargosDePrueba';

/** Tomar, cumplir, cobrar y fallar encargos (spec `specs/archivo/59-encargos.md`, puntos 2 a 4), en la aldea del este. */

const MS_POR_HORA = 3_600_000;

let jugador: Actor;
let vecino: Entidad;

beforeEach(() => {
	RNG.setSemilla('encargos');
	Eventos.reiniciar();
	comenzarNuevaPartida();
	jugador = elJugador();
	jugador.inventarioComp.items.length = 0;
	vecino = alLadoDeUnVecino();
});

afterAll(() => Tiempo.reiniciar());

function dar(id: Parameters<typeof EntidadFactory.crearItem>[0], cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((suma, { cantidad }) => suma + cantidad, 0);
}

function matar(actores: Entidad[]): void {
	actores.forEach((actor) => Acciones.morir(actor));
}

/** Otra aldea del mundo, la más cercana a la del este. */
function otraAldea(): Locacion {
	for (let radio = 1; radio < 30; radio++) {
		for (let rx = 1 - radio; rx <= 1 + radio; rx++) {
			for (let ry = -radio; ry <= radio; ry++) {
				const locacion = locacionDeLaRegion({ rx, ry });
				if (locacion?.tipo.id === 'village' && !(rx === 1 && ry === 0)) return locacion;
			}
		}
	}
	throw new Error('no hay otra aldea');
}

/** El chunk poblado con lobos más cercano al inicio, con los suyos. */
function manada(): { chunk: ChunkPos, lobos: Entidad[] } {
	for (let cx = 6; cx < 40; cx++) {
		for (let cy = -20; cy < 20; cy++) {
			const chunk = { cx, cy, cz: 0 };
			const grupo = grupoDelChunk(chunk);
			if (grupo?.id !== 'wolf' || grupo.cantidad < 2) continue;
			poblar([chunk]);
			const lobos = EventManager.obtenerActores().filter(({ origen }) => origen === toString(chunk));
			if (lobos.length === grupo.cantidad) return { chunk, lobos };
		}
	}
	throw new Error('no hay lobos');
}

describe('tomar un encargo (ENR-1 y ENR-2)', () => {

	test('la aldea de un vecino | la de su casa; la de un monstruo, ninguna', () => {
		expect(aldeaDe(vecino).region).toEqual(ALDEA_DEL_ESTE);
		expect(aldeaDe(EntidadFactory.crearEntidad('goblin'))).toBeNull();
	});

	test('aceptar | lo agrega con su plazo, avisa y no se ofrece de nuevo', () => {
		const avisos: unknown[] = [];
		Eventos.suscribir('encargoAceptado', ({ encargo }) => avisos.push(encargo));
		const ofrecidos = encargosQueOfrece(jugador, vecino);
		const [encargo] = ofrecidos;
		const dias = plazoDelEncargo(encargo);

		expect(Acciones.aceptarEncargo(jugador, vecino, encargo)).toBe(true);

		expect(jugador.encargos).toEqual([{ ...encargo, vence: Tiempo.obtenerTranscurrido() + (dias * MS_POR_DIA_DE_JUEGO), progreso: 0 }]);
		expect(diasQueQuedan(jugador.encargos[0])).toBe(dias);
		expect(avisos).toEqual(jugador.encargos);
		expect(encargosQueOfrece(jugador, vecino)).toEqual(ofrecidos.filter((otro) => otro !== encargo));
		expect(Acciones.aceptarEncargo(jugador, vecino, encargo)).toBe(false);
	});

	test('con 3 activos | no se puede', () => {
		for (let i = 0; i < 3; i++) conEncargo(jugador, unEncargo('traer', { id: `${ i }`, objetivo: { item: 'hide', cantidad: 5 } }));
		const [encargo] = encargosQueOfrece(jugador, vecino);

		expect(motivoParaAceptar(jugador, encargo)).toBe('You can\'t take on more work.');
		expect(Acciones.aceptarEncargo(jugador, vecino, encargo)).toBe(false);
		expect(jugador.encargos).toHaveLength(3);
	});

	test('con la aldea hostil | no se puede; con −29, sí', () => {
		const [encargo] = encargosQueOfrece(jugador, vecino);
		cambiarReputacion(jugador, 'villagers', -29 - reputacionCon(jugador, 'villagers'));
		expect(motivoParaAceptar(jugador, encargo)).toBeUndefined();

		cambiarReputacion(jugador, 'villagers', -1);
		expect(motivoParaAceptar(jugador, encargo)).toBe('The villagers won\'t give you work.');
	});

	test('llevar | da el paquete y anota la aldea de destino', () => {
		const destino = otraAldea();
		const encargo = unEncargo('llevar', { objetivo: { region: destino.region } });
		const espia = jest.spyOn(generacion, 'encargosDeLaAldea').mockReturnValue([encargo]);
		const avisos: (Locacion | undefined)[] = [];
		Eventos.suscribir('encargoAceptado', (datos) => avisos.push(datos.destino));

		expect(conoceLaLocacion(jugador, destino)).toBe(false);
		expect(Acciones.aceptarEncargo(jugador, vecino, encargo)).toBe(true);

		expect(cuantos('parcel')).toBe(1);
		expect(conoceLaLocacion(jugador, destino)).toBe(true);
		expect(avisos).toEqual([destino]);

		// Sin lugar para el paquete.
		dar('log', 100);
		expect(motivoParaAceptar(jugador, encargo)).toBe('You can\'t carry the parcel.');
		espia.mockRestore();
	});

	test('guardar y cargar | conserva los activos, su progreso y los tomados', () => {
		Acciones.aceptarEncargo(jugador, vecino, encargosQueOfrece(jugador, vecino)[0]);
		conEncargo(jugador, unEncargo('cazar', { objetivo: { chunk: { cx: 9, cy: 9, cz: 0 }, especie: 'wolf', cantidad: 3 } })).progreso = 2;
		const { encargos, encargosTomados } = jugador;

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));
		const cargado = EventManager.obtenerJugador();

		expect(cargado).not.toBe(jugador);
		expect(cargado.encargos).toEqual(encargos);
		expect(cargado.encargosTomados).toEqual(encargosTomados);
	});

});

describe('traer (ENX-1 y ENX-2)', () => {

	test('con 6 de 10 cueros | dice cuántos faltan y no se cobra', () => {
		const encargo = conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 10 } }));
		dar('hide', 6);

		expect(progresoDe(jugador, encargo)).toEqual({ hechos: 6, total: 10, hecho: false });
		expect(motivoParaCobrar(jugador, vecino, encargo)).toBe('You still need 4 more hides.');
		expect(Acciones.cobrarEncargo(jugador, vecino, encargo)).toBe(false);
		dar('hide', 3);
		expect(motivoParaCobrar(jugador, vecino, encargo)).toBe('You still need 1 more hide.');
	});

	test('con los 10 | los quita, paga y sube la reputación', () => {
		const encargo = conEncargo(jugador, unEncargo('traer', { nivel: 2, objetivo: { item: 'hide', cantidad: 10 } }));
		dar('hide', 12);
		const antes = reputacionCon(jugador, 'villagers');

		expect(Acciones.cobrarEncargo(jugador, vecino, encargo)).toBe(true);

		expect(cuantos('hide')).toBe(2);
		expect(monedasDelEncargo(encargo)).toBe(60);
		expect(monedasDe(jugador)).toBe(60);
		expect(reputacionCon(jugador, 'villagers')).toBe(antes + 10);
		expect(jugador.encargos).toEqual([]);
	});

	test('la carne podrida | no cuenta', () => {
		const encargo = conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'chunk_of_raw_meat', cantidad: 2 } }));
		dar('chunk_of_raw_meat', 2);
		expect(progresoDe(jugador, encargo).hecho).toBe(true);

		const [carne] = jugador.inventarioComp.items;
		carne.podredumbre = carne.perecedero;
		expect(progresoDe(jugador, encargo)).toMatchObject({ hechos: 0, hecho: false });
	});

	test('lejos del aldeano | no se cobra', () => {
		const encargo = conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 1 } }));
		dar('hide');
		const lejos = Mapa.buscarTileLibreCercano({ ...vecino.posicion, cx: vecino.posicion.cx + 2 }, 10);
		Mapa.obtenerTile(jugador.posicion).actor = null;
		lejos.actor = jugador;

		expect(motivoParaCobrar(jugador, vecino, encargo)).toBe('You have to be next to the merchant.');
	});

});

describe('cazar (ENX-1)', () => {

	test('matar a los lobos del grupo | lo marca como hecho, avisa una vez y cobrarlo paga', () => {
		const { chunk, lobos } = manada();
		const encargo = conEncargo(jugador, unEncargo('cazar', { objetivo: { chunk, especie: 'wolf', cantidad: lobos.length } }));
		const hechos: unknown[] = [];
		Eventos.suscribir('encargoHecho', (datos) => hechos.push(datos.encargo));

		expect(progresoDe(jugador, encargo)).toEqual({ hechos: 0, total: lobos.length, hecho: false });
		matar(lobos.slice(1));
		expect(progresoDe(jugador, encargo)).toEqual({ hechos: lobos.length - 1, total: lobos.length, hecho: false });
		expect(motivoParaCobrar(jugador, vecino, encargo)).toBe('There is still 1 wolf alive.');

		matar(lobos.slice(0, 1));
		expect(progresoDe(jugador, encargo).hecho).toBe(true);
		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		expect(hechos).toEqual([encargo]);

		expect(Acciones.cobrarEncargo(jugador, vecino, encargo)).toBe(true);
		expect(monedasDe(jugador)).toBe(40);
	});

	test('un chunk sin poblar | todavía están todos', () => {
		const encargo = conEncargo(jugador, unEncargo('cazar', { objetivo: { chunk: { cx: 60, cy: 60, cz: 0 }, especie: 'wolf', cantidad: 3 } }));

		expect(progresoDe(jugador, encargo)).toEqual({ hechos: 0, total: 3, hecho: false });
		expect(motivoParaCobrar(jugador, vecino, encargo)).toBe('There are still 3 wolves alive.');
	});

});

describe('despejar (ENX-1)', () => {

	/** Un campamento de bandidos cerca de la aldea, sin construir. */
	function campamento(): Locacion {
		for (let rx = -8; rx <= 10; rx++) {
			for (let ry = -8; ry <= 8; ry++) {
				const locacion = locacionDeLaRegion({ rx, ry });
				if (locacion?.tipo.id === 'bandit_camp') return locacion;
			}
		}
		throw new Error('no hay campamentos');
	}

	test('sin construir | no se sabe cuántos hay, y no está hecho', () => {
		const encargo = conEncargo(jugador, unEncargo('despejar', { objetivo: { region: campamento().region } }));

		expect(progresoDe(jugador, encargo)).toEqual({ hechos: 0, hecho: false });
		expect(motivoParaCobrar(jugador, vecino, encargo)).toBe('The bandit camp isn\'t clear yet.');
	});

	test('matar a todos los bandidos | lo marca, aunque haya un lobo cerca; paga con un item de la tabla', () => {
		const { region, centro } = campamento();
		construirRegion(region);
		const encargo = conEncargo(jugador, unEncargo('despejar', { nivel: 3, objetivo: { region } }));
		const lobo = EntidadFactory.crearEntidad('wolf');
		Mapa.buscarTileLibreCercano(centro, 10).actor = lobo;
		const bandidos = EventManager.obtenerActores().filter(({ faccion }) => faccion === 'bandits').filter(({ locacion }) => locacion?.rx === region.rx && locacion?.ry === region.ry);
		expect(bandidos.length).toBeGreaterThan(1);

		matar(bandidos.slice(1));
		expect(progresoDe(jugador, encargo)).toEqual({ hechos: bandidos.length - 1, total: bandidos.length, hecho: false });
		matar(bandidos.slice(0, 1));
		expect(progresoDe(jugador, encargo).hecho).toBe(true);
		expect(lobo.aiComp.estaActivo).toBe(true);

		const estado = RNG.obtenerEstado();
		const cobrados: { items: unknown[], enElSuelo: unknown[] }[] = [];
		Eventos.suscribir('encargoCobrado', (datos) => cobrados.push(datos));
		expect(Acciones.cobrarEncargo(jugador, vecino, encargo)).toBe(true);
		expect(RNG.obtenerEstado()).toEqual(estado);
		expect(monedasDe(jugador)).toBe(240);
		expect(cobrados).toHaveLength(1);
		expect(cobrados[0].items).toHaveLength(1);
	});

});

describe('llevar (ENX-2)', () => {

	test('se cobra en la aldea de destino, con el paquete', () => {
		const encargo = conEncargo(jugador, unEncargo('llevar', { aldea: otraAldea().region, objetivo: { region: ALDEA_DEL_ESTE } }));
		expect(motivoParaCobrar(jugador, vecino, encargo)).toBe('You don\'t have the parcel.');

		dar('parcel');
		expect(Acciones.cobrarEncargo(jugador, vecino, encargo)).toBe(true);
		expect(cuantos('parcel')).toBe(0);
		expect(monedasDe(jugador)).toBe(20);
	});

	test('en la aldea que lo dio | no', () => {
		const encargo = conEncargo(jugador, unEncargo('llevar', { objetivo: { region: otraAldea().region } }));
		dar('parcel');

		expect(motivoParaCobrar(jugador, vecino, encargo)).toBe('This isn\'t the village that pays for that.');
	});

	test('el paquete | no se vende mientras se debe; si falla, sí', () => {
		const encargo = conEncargo(jugador, unEncargo('llevar', { objetivo: { region: otraAldea().region } }));
		dar('parcel');
		const [paquete] = jugador.inventarioComp.items;

		expect(motivoParaNoVender(jugador, vecino, paquete)).toBe('The parcel isn\'t yours to sell.');
		abandonarEncargo(jugador, encargo.id);
		expect(jugador.inventarioComp.items).toContain(paquete);
		expect(motivoParaNoVender(jugador, vecino, paquete)).toBeUndefined();
	});

});

describe('fallar (ENX-3 y ENR-3)', () => {

	test('pasado el plazo | falla cuando el reloj cruza la hora, y la reputación baja 5', () => {
		conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 5 } }), 1);
		const fallados: string[] = [];
		Eventos.suscribir('encargoFallado', ({ motivo }) => fallados.push(motivo));
		const antes = reputacionCon(jugador, 'villagers');

		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		EventManager.avanzar();
		expect(jugador.encargos).toHaveLength(1);

		Tiempo.fijarTranscurrido(Tiempo.obtenerTranscurrido() + MS_POR_DIA_DE_JUEGO + MS_POR_HORA - (Tiempo.obtenerTranscurrido() % MS_POR_HORA) - 1);
		for (let i = 0; i < 5; i++) {
			EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
			EventManager.avanzar();
		}

		expect(jugador.encargos).toEqual([]);
		expect(fallados).toEqual(['plazo']);
		expect(reputacionCon(jugador, 'villagers')).toBe(antes - PERDIDA_POR_FALLAR);
	});

	test('abandonar | falla en el acto', () => {
		const encargo = conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 5 } }));
		const antes = reputacionCon(jugador, 'villagers');

		expect(abandonarEncargo(jugador, 'otro')).toBe(false);
		expect(abandonarEncargo(jugador, encargo.id)).toBe(true);
		expect(jugador.encargos).toEqual([]);
		expect(reputacionCon(jugador, 'villagers')).toBe(antes - 5);
	});

});

describe('la reputación (ENP-1)', () => {

	test('con −20, cumplir un encargo de 25 | deja +5', () => {
		cambiarReputacion(jugador, 'villagers', -20 - reputacionCon(jugador, 'villagers'));
		const encargo = conEncargo(jugador, unEncargo('despejar', { objetivo: { region: { rx: 0, ry: 1 } } }));
		encargo.hecho = true;

		expect(Acciones.cobrarEncargo(jugador, vecino, encargo)).toBe(true);
		expect(reputacionCon(jugador, 'villagers')).toBe(5);
	});

});
