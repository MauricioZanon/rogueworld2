import fs from 'fs';
import path from 'path';
import { IdEntidad } from '../../src/types/types';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { crearArena, ResumenDeSimulacion, simular } from './arena';
import { Politica, POLITICAS } from './BotAI';
import { criteriosDeLaCriatura, Curva, CURVAS, CURVAS_DE_ESCENARIOS, describirCriterio, DOS_A_LA_VEZ, enemigosDelNivel, enemigoTipico, evaluar, Evaluacion, peleaDeLaCurva, TABIQUE, TOLERANCIA_DE_LAS_CURVAS, TRES_A_LA_VEZ } from './curvas';
import { escenario, ESCENARIOS, NOMBRES_DE_ESCENARIOS } from './escenarios';
import { NIVELES_DEL_MUNDO, perfilDeNivel } from './perfiles';

/**
 * El reporte de balance (HBR de `specs/archivo/48-herramientas-de-balance.md`): no es un test (no espera nada), lo corre
 * `npm run balance` (`herramientas/balance.js`) con Jest y escribe `.balance/reporte.md`. Las opciones llegan por variables de entorno:
 * `BALANCE_NIVEL`, `BALANCE_ENEMIGO`, `BALANCE_PELEAS` y `BALANCE_SEMILLA`.
 */

/** Las peleas de cada fila, si no se dice otra cosa (HBR-3). */
export const PELEAS_DEL_REPORTE = 1000;
/** Los escenarios son mucho más largos: una pelea de escenario por cada tantas de la arena (al menos una). */
export const PELEAS_DE_ARENA_POR_ESCENARIO = 100;

type Opciones = { niveles: number[], enemigo: IdEntidad | null, peleas: number, semilla: string };

function leerOpciones(entorno: Readonly<Record<string, string | undefined>>): Opciones {
	const nivel = entorno.BALANCE_NIVEL ? Number(entorno.BALANCE_NIVEL) : null;
	if (nivel !== null && !NIVELES_DEL_MUNDO.includes(nivel as typeof NIVELES_DEL_MUNDO[number])) {
		throw new Error(`--nivel tiene que ser uno de ${ NIVELES_DEL_MUNDO.join(', ') }: ${ entorno.BALANCE_NIVEL }`);
	}
	const peleas = entorno.BALANCE_PELEAS ? Number(entorno.BALANCE_PELEAS) : PELEAS_DEL_REPORTE;
	if (!Number.isInteger(peleas) || peleas < 1) throw new Error(`--peleas tiene que ser un entero mayor que 0: ${ entorno.BALANCE_PELEAS }`);
	return {
		niveles: nivel ? [nivel] : [...NIVELES_DEL_MUNDO],
		enemigo: (entorno.BALANCE_ENEMIGO as IdEntidad) || null,
		peleas,
		semilla: entorno.BALANCE_SEMILLA || 'balance',
	};
}

const porcentaje = (valor: number): string => `${ Math.round(valor * 100) } %`;

function consumibles(resumen: ResumenDeSimulacion): string {
	const usados = Object.entries(resumen.consumibles).map(([id, cantidad]) => `${ id } ${ cantidad.toFixed(2) }`);
	return usados.length ? usados.join(', ') : '—';
}

const ENCABEZADO = '| Fight | Bot | Wins | Deaths | Draws | Escapes | Life lost (median) | Turns (median) | Consumables per fight | |';
const SEPARADOR = '|---|---|---|---|---|---|---|---|---|---|';

function fila(nombre: string, politica: Politica, resumen: ResumenDeSimulacion, marca = ''): string {
	return `| ${ nombre } | ${ politica } | ${ porcentaje(resumen.victorias) } | ${ porcentaje(resumen.muertes) } | ${ porcentaje(resumen.empates) } | `
		+ `${ porcentaje(resumen.escapes) } | ${ porcentaje(resumen.vidaPerdida.mediana) } | ${ resumen.turnos.mediana } | ${ consumibles(resumen) } | ${ marca } |`;
}

/** Las simulaciones ya hechas, por su clave: una fila de las curvas puede ser también una de las tablas. */
const hechas = new Map<string, ResumenDeSimulacion>();

function simularArena(nivel: number, enemigos: readonly IdEntidad[], politica: Politica, opciones: Opciones, sala: Pick<Curva, 'conSalida' | 'conPaso'> = { conSalida: false }): ResumenDeSimulacion {
	const clave = `${ nivel } ${ enemigos.join('+') } ${ politica } ${ sala.conSalida } ${ !!sala.conPaso }`;
	const hecha = hechas.get(clave);
	if (hecha) return hecha;
	const resumen = simular(
		() => crearArena({ jugador: nivel, politica, enemigos, salidas: sala.conSalida ? [{ x: -1, y: 7 }] : [], ...(sala.conPaso ? { tabique: TABIQUE } : {}) }),
		opciones.peleas,
		`${ opciones.semilla } ${ clave }`
	);
	hechas.set(clave, resumen);
	return resumen;
}

/** La marca de una fila a la que se le pide algo: `⚠` si queda afuera de los mismos límites que en los tests (con su tolerancia). */
function marcaDe(criterios: Curva['criterios'] | null, politica: Politica, resumen: ResumenDeSimulacion): string {
	return !criterios || evaluar(criterios[politica], resumen, TOLERANCIA_DE_LAS_CURVAS).cumple ? '' : '⚠';
}

function seccionDelNivel(nivel: number, opciones: Opciones): string[] {
	const lineas = [`## Level ${ nivel }`, '', perfilDeNivel(nivel).descripcion, ''];
	const enemigos = enemigosDelNivel(nivel).filter((id) => !opciones.enemigo || id === opciones.enemigo);
	const tipico = opciones.enemigo ?? enemigoTipico(nivel);

	lineas.push('### One enemy', '');
	if (!enemigos.length) {
		lineas.push('No enemies of this level.', '');
	} else {
		lineas.push(ENCABEZADO, SEPARADOR);
		enemigos.forEach((id) => POLITICAS.forEach((politica) => {
			const resumen = simularArena(nivel, [id], politica, opciones);
			lineas.push(fila(id, politica, resumen, marcaDe(criteriosDeLaCriatura(id, nivel), politica, resumen)));
		}));
		lineas.push('');
	}

	lineas.push('### Groups', '');
	if (!tipico) {
		lineas.push('No typical enemy of this level yet (60, 61).', '');
	} else {
		lineas.push(ENCABEZADO, SEPARADOR);
		([[2, DOS_A_LA_VEZ], [3, TRES_A_LA_VEZ]] as const).forEach(([cuantos, curva]) => POLITICAS.forEach((politica) => {
			const resumen = simularArena(nivel, Array.from({ length: cuantos }, () => tipico), politica, opciones, curva);
			const marca = marcaDe(tipico === enemigoTipico(nivel) ? curva.criterios : null, politica, resumen);
			lineas.push(fila(`${ cuantos } × ${ tipico }`, politica, resumen, marca));
		}));
		lineas.push('');
	}

	if (!opciones.enemigo) lineas.push(...tablaDeCurvas(nivel, opciones));
	lineas.push(...tablaDeEscenarios(nivel, opciones));
	return lineas;
}

function tablaDeCurvas(nivel: number, opciones: Opciones): string[] {
	const lineas = ['### Target curves', '', '| Curve | Bot | Wants | Got | |', '|---|---|---|---|---|'];
	CURVAS.forEach((curva) => POLITICAS.forEach((politica) => {
		if (!curva.criterios[politica].length) return;
		const quiere = curva.criterios[politica].map(describirCriterio).join(', ');
		const enemigos = curva.enemigos(nivel);
		if (!peleaDeLaCurva(curva, nivel, politica) || !enemigos) {
			lineas.push(`| ${ curva.nombre } | ${ politica } | ${ quiere } | missing ${ curva.falta } | |`);
			return;
		}
		const resumen = simularArena(nivel, enemigos, politica, opciones, curva);
		const evaluacion: Evaluacion = evaluar(curva.criterios[politica], resumen, TOLERANCIA_DE_LAS_CURVAS);
		const obtenido = evaluacion.detalles.map((detalle) => detalle.replace(/ \(wants .*\)$/, '')).join(', ');
		lineas.push(`| ${ curva.nombre } (${ enemigos.join(', ') }) | ${ politica } | ${ quiere } | ${ obtenido } | ${ evaluacion.cumple ? '✓' : '⚠' } |`);
	}));
	lineas.push('');
	return lineas;
}

function tablaDeEscenarios(nivel: number, opciones: Opciones): string[] {
	const peleas = Math.max(1, Math.round(opciones.peleas / PELEAS_DE_ARENA_POR_ESCENARIO));
	const lineas = [`### Scenarios (${ peleas } ${ peleas === 1 ? 'fight' : 'fights' } each)`, '', ENCABEZADO, SEPARADOR];
	ESCENARIOS.forEach((id) => POLITICAS.forEach((politica) => {
		const resumen = simular(() => escenario(id, nivel, { politica }), peleas, `${ opciones.semilla } escenario ${ id } ${ nivel } ${ politica }`);
		const curva = CURVAS_DE_ESCENARIOS.find((una) => una.escenario === id && una.nivel === nivel);
		lineas.push(fila(NOMBRES_DE_ESCENARIOS[id], politica, resumen, marcaDe(curva?.criterios ?? null, politica, resumen)));
	}));
	lineas.push('');
	return lineas;
}

test('el reporte de balance', () => {
	const opciones = leerOpciones(process.env);
	const lineas = [
		'# Balance report',
		'',
		`${ opciones.peleas } fights per row, seed \`${ opciones.semilla }\`${ opciones.enemigo ? `, only ${ opciones.enemigo }` : '' }. `
			+ 'Each fight is played by a bot with the profile of the level (`tests/balance/perfiles.json`). '
			+ `⚠ marks what is outside the target curves (\`tests/balance/curvas.ts\`) by more than ${ Math.round(TOLERANCIA_DE_LAS_CURVAS * 100) } points.`,
		'',
	];
	opciones.niveles.forEach((nivel) => lineas.push(...seccionDelNivel(nivel, opciones)));
	usarLuzNatural(null);
	usarTiempo(null);
	const carpeta = path.join(process.cwd(), '.balance');
	fs.mkdirSync(carpeta, { recursive: true });
	fs.writeFileSync(path.join(carpeta, 'reporte.md'), lineas.join('\n'));
});
