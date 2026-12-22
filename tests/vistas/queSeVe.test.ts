import { VisionComp } from '../../src/entidades/componentes/VisionComp';
import Tile from '../../src/mapa/Tile';
import { queSeVe } from '../../src/vistas/gamescreen/utils/queSeVe';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

function nuevoTile(tx: number): Tile {
	return new Tile({ cx: 0, cy: 0, cz: 0, tx, ty: 0 });
}

describe('queSeVe', () => {

	const visible = nuevoTile(1);
	const recordado = nuevoTile(2);
	const desconocido = nuevoTile(3);
	const vision: VisionComp = { rango: 9 };
	vision.tilesVisibles = new Set([visible]);
	vision.memoria = new MemoriaDeTiles([[visible, '.'], [recordado, '#']]);

	test('tile visible | se dibuja como es', () => {
		expect(queSeVe(visible, vision)).toEqual({ tipo: 'visible' });
	});

	test('tile que se vio antes y ahora no | se dibuja el símbolo recordado', () => {
		expect(queSeVe(recordado, vision)).toEqual({ tipo: 'recordado', simbolo: '#' });
	});

	test('tile que nunca se vio | no se dibuja', () => {
		expect(queSeVe(desconocido, vision)).toEqual({ tipo: 'desconocido' });
	});

	test('sin FOV calculado todavía | no se dibuja nada', () => {
		// Las entidades del JSON traen el visionComp sin tilesVisibles ni memoria.
		const sinCalcular = { rango: 9 } as VisionComp;

		expect(queSeVe(visible, sinCalcular)).toEqual({ tipo: 'desconocido' });
	});

});
