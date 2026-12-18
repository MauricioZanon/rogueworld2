import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';

/** Los datos de la transitabilidad por actor (spec `specs/archivo/36-transitabilidad-por-actor.md`, TRA-1 a TRA-3 y PELT-1). */

const MOJADO = { id: 'wet', nombre: 'wet', descripcion: 'Mojado.', perjudicial: true, duracion: 1800 };

function terreno(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'deep_water',
		tipo: 'TERRENO',
		nombreComp: { nombre: 'deep water' },
		renderComp: { simbolo: '~', colorSimbolo: '#ffffff' },
		flags: ['INTRANSITABLE', 'AGUA'],
		...extra,
	};
}

function pez(movimientoComp: unknown): Record<string, unknown> {
	return { id: 'fish', tipo: 'ACTOR', nombreComp: { nombre: 'fish' }, renderComp: { simbolo: 'f', colorSimbolo: '#ffffff' }, movimientoComp };
}

function cargar({ terrenos = [] as unknown[], actores = [] as unknown[] } = {}) {
	return cargarDefiniciones([
		{ ruta: 'efectos.json', datos: [MOJADO] },
		{ ruta: 'terrenos.json', datos: terrenos },
		{ ruta: 'actores.json', datos: actores },
	]);
}

function errorAlCargar(opciones: Parameters<typeof cargar>[0]): string {
	try {
		cargar(opciones);
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('se esperaba un error al cargar');
}

describe('paso, peligro y soloPor', () => {

	test('un terreno con paso y peligro válidos | carga', () => {
		const { definiciones } = cargar({
			terrenos: [terreno({
				paso: { con: [{ flag: 'NADA' }, { efecto: 'wet' }], motivo: 'You can\'t swim.' },
				peligro: { efecto: 'wet', salvo: [{ flag: 'NADA' }], aviso: 'You\'ll get soaked.' },
			})],
		});

		expect(definiciones[0]).toMatchObject({ paso: { motivo: 'You can\'t swim.' }, peligro: { efecto: 'wet' } });
	});

	test.each([
		['paso sin INTRANSITABLE', { flags: ['AGUA'], paso: { con: [{ flag: 'NADA' }], motivo: 'No.' } }, 'paso: solo un terreno INTRANSITABLE puede tener paso'],
		['paso sin condiciones', { paso: { con: [], motivo: 'No.' } }, 'paso.con'],
		['una condición con un efecto que no existe', { paso: { con: [{ efecto: 'peste' }], motivo: 'No.' } }, 'paso.con.0.efecto: no existe el efecto: peste'],
		['una condición con un flag que no existe', { paso: { con: [{ flag: 'VUELA_ALTO' }], motivo: 'No.' } }, 'paso.con.0'],
		['un peligro con un efecto que no existe', { peligro: { efecto: 'peste', aviso: 'No.' } }, 'peligro.efecto: no existe el efecto: peste'],
		['un salvo con un efecto que no existe', { peligro: { efecto: 'wet', salvo: [{ efecto: 'peste' }], aviso: 'No.' } }, 'peligro.salvo.0.efecto: no existe el efecto: peste'],
		['una lista de peligros vacía', { peligro: [] }, 'peligro'],
		['una lista con un efecto que no existe', { peligro: [{ efecto: 'wet', aviso: 'No.' }, { efecto: 'peste', aviso: 'No.' }] }, 'peligro.1.efecto: no existe el efecto: peste'],
		['una lista con un salvo que no existe', { peligro: [{ efecto: 'wet', salvo: [{ efecto: 'peste' }], aviso: 'No.' }] }, 'peligro.0.salvo.0.efecto: no existe el efecto: peste'],
	])('un terreno con %s | no carga, y el error nombra archivo, id y campo', (_, extra, mensaje) => {
		expect(errorAlCargar({ terrenos: [terreno(extra)] })).toContain(`terrenos.json: deep_water: ${ mensaje }`);
	});

	test('soloPor | carga con flags, y no vacío ni con un flag que no existe', () => {
		expect(cargar({ actores: [pez({ tipoMovimiento: 'walk', soloPor: ['AGUA'] })] }).definiciones[0]).toMatchObject({ movimientoComp: { soloPor: ['AGUA'] } });
		expect(errorAlCargar({ actores: [pez({ tipoMovimiento: 'walk', soloPor: [] })] })).toContain('actores.json: fish: movimientoComp.soloPor');
		expect(errorAlCargar({ actores: [pez({ tipoMovimiento: 'walk', soloPor: ['LAVA'] })] })).toContain('actores.json: fish: movimientoComp.soloPor.0');
	});

});
