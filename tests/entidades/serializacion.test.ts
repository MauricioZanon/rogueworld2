import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ContadorDeInstancias } from '../../src/entidades/contadorDeInstancias';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { crearMundoInicial } from '../../src/mapa/builder/WorldBuilder';
import Mapa from '../../src/mapa/Mapa';
import { aplicarDireccion } from '../../src/mapa/Posicion';
import { ESTE } from '../../src/mapa/Direcciones';
import Actor from '../../src/entidades/Actor';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';

describe('serialización con el mapa', () => {

	beforeEach(() => {
		RNG.setSemilla('serializar');
		Mapa.reiniciar();
		EventManager.reiniciar();
	});

	test('el jugador con camino y memoria del FOV | se reconstruye igual, con los mismos tiles', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');
		crearMundoInicial(jugador);
		const este = Mapa.obtenerTile(aplicarDireccion(jugador.posicion, ESTE));
		const esteEste = Mapa.obtenerTile(aplicarDireccion(este.posicion, ESTE));
		jugador.movimientoComp.path = [este, esteEste];

		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		const copia = deserializar(datos);

		expect(copia.posicion).toEqual(jugador.posicion);
		expect(copia.movimientoComp.path).toEqual([este, esteEste]);
		expect(copia.movimientoComp.path[0]).toBe(este);
		expect(copia.visionComp.memoria.size).toBe(jugador.visionComp.memoria.size);
		jugador.visionComp.memoria.forEach((simbolo, tile) => expect(copia.visionComp.memoria.get(tile)).toBe(simbolo));
		expect(copia.flags.has('JUGADOR')).toBe(true);
	});

	test('serializar el jugador | sin datos de la definición', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');
		crearMundoInicial(jugador);

		const texto = JSON.stringify(serializar(jugador));

		['renderComp', 'nombreComp', 'statsComp', 'flags', 'JUGADOR', 'rango', 'playerIdle'].forEach((dato) => {
			expect(texto).not.toContain(dato);
		});
	});

});

describe('ids de instancia', () => {

	test('una partida nueva | los ids vuelven a empezar', () => {
		EntidadFactory.crearEntidad('goblin');
		ContadorDeInstancias.reservar(1000);

		comenzarNuevaPartida();

		expect(EventManager.obtenerActores().length).toBeGreaterThan(1);
		expect(EventManager.obtenerActores().every((actor) => (actor as Actor).idInstancia < 1000)).toBe(true);
	});

});
