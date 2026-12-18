/**
 * Hook `Stop` de Claude Code (ver `.claude/settings.json`): cuando Claude termina, corre el chequeo de tipos y ESLint, como
 * el CI, y si algo falla se lo devuelve para que lo arregle. No corre los tests, que tardan mucho más.
 *
 * Solo corre si algo cambió desde la última vez que dio bien: guarda una huella de los archivos en `node_modules/.cache`.
 */
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..', '..');
const MARCA = path.join(RAIZ, 'node_modules', '.cache', 'rogueworld-verificado');
const FUENTES = ['src', 'electron', 'tests', 'eslint.config.js', 'tsconfig.json', 'package-lock.json'];

/** Cuánto se le muestra a Claude de la salida de cada chequeo, en caracteres. */
const MAXIMO = 6000;

const CHEQUEOS = [
	{ nombre: 'npm run typecheck', argumentos: ['node_modules/typescript/bin/tsc', '--noEmit'] },
	{ nombre: 'npx eslint --max-warnings 0 src/', argumentos: ['node_modules/eslint/bin/eslint.js', '--max-warnings', '0', 'src/'] },
];

function archivosDe(ruta) {
	if (!fs.existsSync(ruta)) return [];
	if (!fs.statSync(ruta).isDirectory()) return [ruta];
	return fs.readdirSync(ruta).sort().flatMap((nombre) => archivosDe(path.join(ruta, nombre)));
}

function huella() {
	const hash = crypto.createHash('sha1');
	for (const archivo of FUENTES.flatMap((fuente) => archivosDe(path.join(RAIZ, fuente)))) {
		const { mtimeMs, size } = fs.statSync(archivo);
		hash.update(`${ archivo }|${ mtimeMs }|${ size }\n`);
	}
	return hash.digest('hex');
}

function correr({ nombre, argumentos }) {
	return new Promise((resolver) => {
		const proceso = spawn(process.execPath, argumentos, { cwd: RAIZ, windowsHide: true });
		let salida = '';
		proceso.stdout.on('data', (datos) => { salida += datos; });
		proceso.stderr.on('data', (datos) => { salida += datos; });
		proceso.on('error', (error) => resolver({ nombre, bien: false, salida: String(error) }));
		proceso.on('close', (codigo) => resolver({ nombre, bien: codigo === 0, salida }));
	});
}

async function verificar() {
	const entrada = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
	// Antes de correr: si algo cambia mientras tanto, la próxima vez se vuelve a verificar.
	const actual = huella();
	if (fs.existsSync(MARCA) && fs.readFileSync(MARCA, 'utf8') === actual) return;

	const fallas = (await Promise.all(CHEQUEOS.map(correr))).filter(({ bien }) => !bien);
	if (!fallas.length) {
		fs.mkdirSync(path.dirname(MARCA), { recursive: true });
		fs.writeFileSync(MARCA, actual);
		return;
	}
	const nombres = fallas.map(({ nombre }) => nombre).join(' y ');
	if (entrada.stop_hook_active) {
		// Claude ya tuvo su oportunidad: se avisa al usuario y se lo deja terminar, para no repetir sin fin.
		console.log(JSON.stringify({ systemMessage: `Sigue fallando: ${ nombres }` }));
		return;
	}
	console.error([
		`Falla ${ nombres }. Arreglá lo que venga de tus cambios. Si viene de cambios del usuario que no te pidió tocar, no los`,
		'toques: decíselo y terminá.',
		...fallas.map(({ nombre, salida }) => `\n== ${ nombre }\n${ salida.slice(0, MAXIMO) }`),
	].join('\n'));
	// Con 2, Claude Code no lo deja terminar y le pasa lo de stderr.
	process.exitCode = 2;
}

verificar();
