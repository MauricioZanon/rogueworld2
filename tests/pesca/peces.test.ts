import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { especiesEn, peces, poblacionEntera, sacarPez } from '../../src/mapa/pesca/pesca';
import { RegistroDePesca } from '../../src/mapa/pesca/registroDePesca';
import { ChunkPos } from '../../src/mapa/Posicion';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { chunkCon, DIA, irA, jugadorEn, pintarLago, reiniciar, tileDe } from './aguaDePrueba';

/** Los peces de cada agua (spec `specs/archivo/67-pesca-y-botes.md`, punto 1). */

let lago: ChunkPos;

beforeEach(() => {
	reiniciar();
	lago = chunkCon('lake');
	pintarLago(lago);
});

afterEach(() => usarTiempo(null));

function ids(chunk: ChunkPos, x = 15): string[] {
	return especiesEn(tileDe(chunk, x, 12)).map(({ id }) => id);
}

describe('la población (PEZ-2, PEZ-3)', () => {

	test('la misma semilla | los mismos peces, también al descargar el chunk y volver', () => {
		const entera = poblacionEntera(lago);
		const { min, max } = RegistroDeBiomas.obtener('lake').pesca.poblacion;
		expect(entera).toBeGreaterThan(0);
		// Un quinto del chunk es tierra.
		expect(entera).toBeGreaterThanOrEqual(Math.round(min * 0.8));
		expect(entera).toBeLessThanOrEqual(Math.round(max * 0.8));
		sacarPez(lago);

		for (let i = 0; i < 20 && Mapa.descargarLejanos({ cx: lago.cx + 50, cy: lago.cy, cz: 0 }) > 0; i++);

		expect(poblacionEntera(lago)).toBe(entera);
		expect(peces(lago)).toBe(entera - 1);
	});

	test.each(['verano', 'invierno'])('pescar 5 en %s | faltan 5, y a los 5 días está entera y sin entrada', (estacion) => {
		irA(estacion);
		const entera = poblacionEntera(lago);
		for (let i = 0; i < 5; i++) expect(sacarPez(lago)).toBe(true);
		expect(peces(lago)).toBe(entera - 5);

		Tiempo.avanzar(4 * DIA);
		expect(peces(lago)).toBe(entera - 1);
		expect(RegistroDePesca.obtener(lago)).toBeDefined();

		Tiempo.avanzar(DIA);
		expect(peces(lago)).toBe(entera);
		expect(RegistroDePesca.obtener(lago)).toBeUndefined();
	});

	test('un charco de 3 tiles | no tiene peces', () => {
		for (let x = 0; x < 25; x++) {
			for (let y = 0; y < 25; y++) tileDe(lago, x, y).terreno = Definiciones.obtener(y === 0 && x < 3 ? 'shallow_water' : 'dirt_floor');
		}

		expect(poblacionEntera(lago)).toBe(0);
		expect(sacarPez(lago)).toBe(false);
	});

	test('sin peces | no se saca ninguno', () => {
		while (sacarPez(lago));

		expect(peces(lago)).toBe(0);
	});

	test('guardar y cargar | conserva lo pescado', () => {
		EventManager.reiniciar();
		jugadorEn(tileDe(lago, 2, 12));
		sacarPez(lago);
		sacarPez(lago);
		const quedan = peces(lago);

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(peces(lago)).toBe(quedan);
		expect(RegistroDePesca.obtener(lago)).toBeDefined();
	});

});

describe('las especies (PEZ-4, PEZ-5, PEZ-6)', () => {

	test('el lago | la trucha de día, la anguila de noche, y el lucio en lo profundo con frío', () => {
		irA('verano', 10, 12);
		expect(ids(lago)).toEqual(['trout', 'dead_fish']);
		irA('verano', 10, 23);
		expect(ids(lago)).toEqual(['eel', 'dead_fish']);
		irA('otono', 10, 12);
		expect(ids(lago)).toEqual(['trout', 'pike', 'dead_fish']);
		expect(ids(lago, 5)).toEqual(['trout', 'dead_fish']);
	});

	test.each(['shore', 'swamp'])('%s en invierno | ninguna; en verano, sí', (bioma) => {
		const { especies } = RegistroDeBiomas.obtener(bioma).pesca;
		expect(especies.length).toBeGreaterThan(0);
		expect(especies.every(({ estaciones }) => estaciones && !estaciones.includes('invierno'))).toBe(true);
	});

	test('en invierno | el lago tiene, y los lagos subterráneos no miran la estación', () => {
		irA('invierno');

		expect(ids(lago)).toEqual(['trout', 'pike', 'dead_fish']);
		expect(RegistroDeBiomas.obtener('underground_lake').pesca.especies.every(({ estaciones }) => !estaciones)).toBe(true);
	});

	test('fuera del lago, en la superficie | en invierno no se pesca en ningún bioma', () => {
		RegistroDeBiomas.todos().filter(({ id, pesca, profundidad }) => pesca && id !== 'lake' && !profundidad).forEach(({ pesca }) => {
			pesca.especies.forEach(({ estaciones }) => expect(estaciones).not.toContain('invierno'));
		});
	});

	test('una pieza de invierno en lo profundo | no da menos carne que en otra estación', () => {
		const carne = (id: string): number => {
			const dato = [Definiciones.obtener(id).recoleccion].flat().flatMap(({ da }) => da).find((lo) => lo.id === 'chunk_of_raw_fish');
			return dato.cantidad as number;
		};
		const media = (): number => {
			const especies = especiesEn(tileDe(lago, 15, 12));
			const pesos = especies.reduce((suma, { peso }) => suma + peso, 0);
			return especies.reduce((suma, { id, peso }) => suma + (peso * carne(id)), 0) / pesos;
		};
		[12, 23].forEach((hora) => {
			irA('invierno', 15, hora);
			const enInvierno = media();
			['primavera', 'verano', 'otono'].forEach((estacion) => {
				irA(estacion, 15, hora);
				expect(enInvierno).toBeGreaterThanOrEqual(media() - 1e-9);
			});
		});
	});

});
