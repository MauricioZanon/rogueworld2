import { PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import DetectorDeCambios, { EstadoPantalla } from '../../src/vistas/gamescreen/utils/DetectorDeCambios';

function estadoBase(): EstadoPantalla {
	return {
		tilesVisibles: new Set<Tile>(),
		posicion: { cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 },
		luz: 1,
	};
}

// Los tiles modificados no pasan por acá: los maneja `PlanificadorDeDibujado` con `Tile.tomarCambios()`.
describe('DetectorDeCambios (REND-4)', () => {

	test('primer llamado | hay cambios', () => {
		expect(new DetectorDeCambios().huboCambios(estadoBase())).toBe(true);
	});

	test('mismo estado dos veces | la segunda no hay cambios', () => {
		const detector = new DetectorDeCambios();
		const estado = estadoBase();
		detector.huboCambios(estado);

		expect(detector.huboCambios({ ...estado, posicion: { ...estado.posicion } })).toBe(false);
	});

	const cambios: [string, (estado: EstadoPantalla) => EstadoPantalla][] = [
		['se recalculó el FOV', (e) => ({ ...e, tilesVisibles: new Set<Tile>() })],
		['el jugador se movió', (e) => ({ ...e, posicion: { ...e.posicion, tx: 6 } })],
		['el jugador cambió de nivel', (e) => ({ ...e, posicion: { ...e.posicion, cz: 1 } as PosicionLocal })],
		['cambió la luz', (e) => ({ ...e, luz: 0.5 })],
	];

	test.each(cambios)('%s | hay cambios', (_descripcion, cambiar) => {
		const detector = new DetectorDeCambios();
		const estado = estadoBase();
		detector.huboCambios(estado);

		expect(detector.huboCambios(cambiar(estado))).toBe(true);
	});

	test('el estado guardado es una copia | modificar la posición original después no afecta', () => {
		const detector = new DetectorDeCambios();
		const estado = estadoBase();
		detector.huboCambios(estado);

		estado.posicion.tx = 9;

		expect(detector.huboCambios(estado)).toBe(true);
	});

});
