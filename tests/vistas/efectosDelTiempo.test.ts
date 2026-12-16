import { IdTiempo } from '../../src/mapa/meteorologia/meteorologia';
import RNG from '../../src/utils/RNG/RNG';
import {
	ALFA_DEL_RELAMPAGO, COLOR_DEL_RELAMPAGO, CeldaDelTiempo, DibujoDelTiempo, PARTICULAS_DEL_TIEMPO, SEGUNDOS_ENTRE_RELAMPAGOS,
	VELOS_DEL_TIEMPO, destelloDeRelampago, efectosDelTiempo, ruidoVisual
} from '../../src/vistas/gamescreen/utils/efectosDelTiempo';

const AREA = { ancho: 20, alto: 14 };
const ORIGEN = { x: 100, y: -40 };

/** Todas las celdas visibles, con ese tiempo y a plena luz. */
function todas(tiempo: IdTiempo | null, brillo = 1): (i: number, j: number) => CeldaDelTiempo {
	return () => ({ tiempo, brillo });
}

function dibujar(celda: (i: number, j: number) => CeldaDelTiempo, segundos = 12.3, origen = ORIGEN): DibujoDelTiempo {
	return efectosDelTiempo(celda, AREA, origen, segundos);
}

/** La celda en que cae un punto (de una gota, su punta). */
function celdaDe(x: number, y: number): { i: number; j: number } {
	return { i: Math.floor(x), j: Math.floor(y) };
}

/** Un momento sin relámpago y uno con, buscando en los primeros tramos. */
function momentoConRelampago(): number {
	for (let t = 0; t < 200; t += 0.05) {
		if (destelloDeRelampago(t) === 1) return t;
	}
	throw new Error('No cayó ningún rayo en 200 segundos');
}

beforeEach(() => RNG.setSemilla('efectos del tiempo'));

describe('los efectos del tiempo en el mapa', () => {

	test('despejado | no dibuja nada', () => {
		expect(dibujar(todas('despejado'))).toEqual({ velos: [], gotas: [], copos: [] });
	});

	test('bajo tierra (sin tiempo) o sin ver nada | no dibuja nada', () => {
		expect(dibujar(todas(null))).toEqual({ velos: [], gotas: [], copos: [] });
		expect(dibujar(() => null)).toEqual({ velos: [], gotas: [], copos: [] });
	});

	test('lluvia | gotas que caen dentro del mapa y una penumbra pareja en cada celda', () => {
		const { velos, gotas, copos } = dibujar(todas('lluvia'));

		expect(gotas.length).toBeGreaterThan(AREA.ancho * AREA.alto * PARTICULAS_DEL_TIEMPO.lluvia.densidad * 0.8);
		expect(copos).toEqual([]);
		for (const gota of gotas) {
			// Caen hacia abajo: la punta está más abajo que la cola.
			expect(gota.y2).toBeGreaterThan(gota.y1);
			for (const valor of [gota.x1, gota.x2]) expect(valor).toBeGreaterThanOrEqual(0);
			for (const valor of [gota.x1, gota.x2]) expect(valor).toBeLessThanOrEqual(AREA.ancho);
			for (const valor of [gota.y1, gota.y2]) expect(valor).toBeGreaterThanOrEqual(0);
			for (const valor of [gota.y1, gota.y2]) expect(valor).toBeLessThanOrEqual(AREA.alto);
		}
		expect(velos).toHaveLength(AREA.ancho * AREA.alto);
		expect(new Set(velos.map((velo) => velo.alfa)).size).toBe(1);
	});

	test('nieve | copos y no gotas', () => {
		const { gotas, copos } = dibujar(todas('nieve'));

		expect(copos.length).toBeGreaterThan(0);
		expect(gotas).toEqual([]);
	});

	test('una tormenta | más gotas que la lluvia', () => {
		expect(dibujar(todas('tormenta')).gotas.length).toBeGreaterThan(dibujar(todas('lluvia')).gotas.length);
	});

	test('una ventisca | más copos que la nieve', () => {
		expect(dibujar(todas('ventisca')).copos.length).toBeGreaterThan(dibujar(todas('nieve')).copos.length);
	});

	test('solo sobre lo que se ve | ninguna partícula ni velo en las celdas que no se ven', () => {
		// Se ve solo la mitad izquierda.
		const celda = (i: number): CeldaDelTiempo => (i < AREA.ancho / 2 ? { tiempo: 'tormenta', brillo: 1 } : null);
		const { velos, gotas } = dibujar(celda);

		expect(gotas.length).toBeGreaterThan(0);
		for (const gota of gotas) expect(celdaDe(gota.x2, gota.y2).i).toBeLessThan(AREA.ancho / 2);
		for (const velo of velos) expect(velo.i).toBeLessThan(AREA.ancho / 2);
	});

	test('dos tiempos en la pantalla | cada uno solo en sus celdas', () => {
		// Arriba nieva y abajo llueve.
		const celda = (_i: number, j: number): CeldaDelTiempo => ({ tiempo: j < AREA.alto / 2 ? 'nieve' : 'lluvia', brillo: 1 });
		const { gotas, copos } = dibujar(celda);

		expect(gotas.length).toBeGreaterThan(0);
		expect(copos.length).toBeGreaterThan(0);
		for (const gota of gotas) expect(celdaDe(gota.x2, gota.y2).j).toBeGreaterThanOrEqual(AREA.alto / 2);
		for (const copo of copos) expect(celdaDe(copo.x, copo.y).j).toBeLessThan(AREA.alto / 2);
	});

	test('de noche | lo mismo, pero menos visible', () => {
		const deDia = dibujar(todas('lluvia', 1));
		const deNoche = dibujar(todas('lluvia', 0));

		expect(deNoche.gotas).toHaveLength(deDia.gotas.length);
		expect(deNoche.gotas[0].alfa).toBeLessThan(deDia.gotas[0].alfa);
		expect(deNoche.gotas[0].alfa).toBeGreaterThan(0);
		expect(deNoche.velos[0].alfa).toBeLessThan(deDia.velos[0].alfa);
	});

	test('animado | las gotas se mueven con el tiempo real', () => {
		const antes = dibujar(todas('lluvia'), 10);
		const despues = dibujar(todas('lluvia'), 10.1);

		expect(despues.gotas).not.toEqual(antes.gotas);
	});

	test('determinista | el mismo momento dibuja lo mismo, y no consume el RNG', () => {
		const estado = RNG.obtenerEstado();

		expect(dibujar(todas('ventisca'))).toEqual(dibujar(todas('ventisca')));
		expect(RNG.obtenerEstado()).toEqual(estado);
	});

	test('quieto en el mundo | si el jugador camina un tile, la nieve se corre una celda', () => {
		const aqui = dibujar(todas('nieve'), 5, ORIGEN);
		const unoAlEste = dibujar(todas('nieve'), 5, { x: ORIGEN.x + 1, y: ORIGEN.y });
		const corridos = new Set(unoAlEste.copos.map((copo) => `${ (copo.x + 1).toFixed(6) },${ copo.y.toFixed(6) }`));

		const enAmbos = aqui.copos.filter((copo) => copo.x < AREA.ancho - 1)
			.filter((copo) => corridos.has(`${ copo.x.toFixed(6) },${ copo.y.toFixed(6) }`));
		expect(enAmbos.length).toBeGreaterThan(aqui.copos.length * 0.8);
	});

	test('niebla | un velo en cada celda, más espeso en unas que en otras, que se mueve', () => {
		const { velos } = dibujar(todas('niebla'));
		const { minimo, maximo } = VELOS_DEL_TIEMPO.niebla;

		expect(velos).toHaveLength(AREA.ancho * AREA.alto);
		for (const velo of velos) {
			expect(velo.alfa).toBeGreaterThanOrEqual(minimo - 1e-9);
			expect(velo.alfa).toBeLessThanOrEqual(maximo + 1e-9);
		}
		expect(new Set(velos.map((velo) => velo.alfa.toFixed(3))).size).toBeGreaterThan(10);
		expect(dibujar(todas('niebla'), 20).velos).not.toEqual(velos);
	});

	test('nublado | la sombra de las nubes, sin partículas', () => {
		const { velos, gotas, copos } = dibujar(todas('nublado'));

		expect(velos.length).toBeGreaterThan(0);
		expect(gotas).toEqual([]);
		expect(copos).toEqual([]);
	});

	test('nublado | los bordes de la sombra son suaves: entre dos celdas vecinas casi no cambia', () => {
		for (let segundos = 0; segundos < 200; segundos += 10) {
			const alfas = new Map(dibujar(todas('nublado'), segundos).velos.map(({ i, j, alfa }) => [`${ i },${ j }`, alfa]));
			const alfaEn = (i: number, j: number): number => alfas.get(`${ i },${ j }`) ?? 0;
			let mayorSalto = 0;
			for (let i = 0; i < AREA.ancho - 1; i++) {
				for (let j = 0; j < AREA.alto - 1; j++) {
					mayorSalto = Math.max(mayorSalto, Math.abs(alfaEn(i, j) - alfaEn(i + 1, j)), Math.abs(alfaEn(i, j) - alfaEn(i, j + 1)));
				}
			}
			expect(mayorSalto).toBeLessThan(0.016);
		}
	});

	test('tormenta | a veces cae un rayo: un destello blanco sobre las celdas con tormenta, también de noche', () => {
		const t = momentoConRelampago();
		const celda = (i: number): CeldaDelTiempo => ({ tiempo: i < 5 ? 'tormenta' : 'lluvia', brillo: 0 });
		const destellos = dibujar(celda, t).velos.filter((velo) => velo.color === COLOR_DEL_RELAMPAGO);

		expect(destellos).toHaveLength(5 * AREA.alto);
		for (const velo of destellos) {
			expect(velo.i).toBeLessThan(5);
			expect(velo.alfa).toBe(ALFA_DEL_RELAMPAGO);
		}
		// La lluvia sola no tiene rayos.
		expect(dibujar(todas('lluvia'), t).velos.some((velo) => velo.color === COLOR_DEL_RELAMPAGO)).toBe(false);
	});

	test('los relámpagos | casi siempre está apagado, y cae alguno cada tanto', () => {
		const muestras = Array.from({ length: 2000 }, (_, k) => destelloDeRelampago(k * 0.1));

		for (const destello of muestras) {
			expect(destello).toBeGreaterThanOrEqual(0);
			expect(destello).toBeLessThanOrEqual(1);
		}
		const encendidos = muestras.filter((destello) => destello > 0).length;
		expect(encendidos).toBeGreaterThan(0);
		expect(encendidos).toBeLessThan(muestras.length * 0.2);
		// En 200 segundos hay 40 tramos: cae en más de uno.
		const tramosConRayo = new Set(muestras.map((destello, k) => (destello > 0 ? Math.floor((k * 0.1) / SEGUNDOS_ENTRE_RELAMPAGOS) : -1)));
		expect(tramosConRayo.size).toBeGreaterThan(3);
	});

	test('el ruido de los velos | continuo, entre 0 y 1', () => {
		for (let k = 0; k < 100; k++) {
			const valor = ruidoVisual(k * 0.37, k * 0.11);
			expect(valor).toBeGreaterThanOrEqual(0);
			expect(valor).toBeLessThan(1);
			expect(Math.abs(ruidoVisual((k * 0.37) + 0.001, k * 0.11) - valor)).toBeLessThan(0.01);
		}
	});

});
