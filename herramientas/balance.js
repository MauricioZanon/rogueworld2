/**
 * El reporte de balance (spec `specs/archivo/48-herramientas-de-balance.md`, HBR): corre con Jest las simulaciones de
 * `tests/balance/reporte.ts` y deja las tablas en `.balance/reporte.md`. Cómo se usa: `node herramientas/balance.js --ayuda` (o
 * `npm run balance -- --nivel 1`) y `docs/herramientas-de-balance.md`.
 */
const { spawnSync } = require('child_process');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const REPORTE = path.join(RAIZ, '.balance', 'reporte.md');

const AYUDA = `Uso: node herramientas/balance.js [opciones]

Opciones:
  --nivel N      solo ese nivel del mundo (1 a 8; por defecto, todos)
  --enemigo id   solo ese enemigo (y los grupos de él)
  --peleas N     las peleas de cada fila (por defecto, 1000; los escenarios, una cada 100)
  --semilla s    la semilla (por defecto, balance)

Escribe el reporte en .balance/reporte.md. Con todos los niveles y 1000 peleas tarda varios minutos.`;

/** Las opciones aceptan `--nivel 1` y `--nivel=1`. */
function leerArgumentos(argumentos) {
	const opciones = {};
	for (let i = 0; i < argumentos.length; i++) {
		const [, nombre, valor] = /^--([a-z]+)(?:=(.*))?$/.exec(argumentos[i]) || [];
		if (nombre === 'ayuda') return { ayuda: true };
		if (!['nivel', 'enemigo', 'peleas', 'semilla'].includes(nombre)) {
			throw new Error(`No conozco la opción ${ argumentos[i] }`);
		}
		opciones[nombre] = valor ?? argumentos[++i];
		if (opciones[nombre] === undefined) throw new Error(`Falta el valor de --${ nombre }`);
	}
	return opciones;
}

function main() {
	let opciones;
	try {
		opciones = leerArgumentos(process.argv.slice(2));
	} catch (error) {
		console.error(`${ error.message }\n\n${ AYUDA }`);
		process.exit(1);
	}
	if (opciones.ayuda) {
		console.log(AYUDA);
		return;
	}
	const entorno = { ...process.env };
	if (opciones.nivel) entorno.BALANCE_NIVEL = opciones.nivel;
	if (opciones.enemigo) entorno.BALANCE_ENEMIGO = opciones.enemigo;
	if (opciones.peleas) entorno.BALANCE_PELEAS = opciones.peleas;
	if (opciones.semilla) entorno.BALANCE_SEMILLA = opciones.semilla;
	const jest = require.resolve('jest/bin/jest');
	const resultado = spawnSync(process.execPath, [
		jest,
		'--config', path.join(RAIZ, 'jest.balance.config.js'),
		'--testMatch', '<rootDir>/tests/balance/reporte.ts',
	], { cwd: RAIZ, env: entorno, stdio: 'inherit' });
	if (resultado.status !== 0) {
		process.exit(resultado.status ?? 1);
	}
	console.log(`Reporte: ${ path.relative(RAIZ, REPORTE) }`);
}

main();
