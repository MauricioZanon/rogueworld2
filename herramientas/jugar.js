/**
 * Abre el juego en Electron, hace una lista de pasos (teclas, clics, capturas) y lo cierra. Sirve para ver un cambio
 * funcionando sin jugar a mano. Cómo se usa: `node herramientas/jugar.js --ayuda` y `docs/jugar-desde-la-consola.md`.
 *
 * No toca nada de `npm run dev`: compila en su propia carpeta (`.jugar/app`), no usa el dev server y guarda la partida en
 * `.jugar/datos`, nunca en la carpeta de datos del usuario.
 */
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const CARPETA = path.join(RAIZ, '.jugar');
const APP = path.join(CARPETA, 'app');
const DATOS = path.join(CARPETA, 'datos');
const FOTOS = path.join(CARPETA, 'fotos');
const MARCA = path.join(APP, 'compilado');

/** Lo que, si cambia, obliga a compilar de nuevo. */
const FUENTES = ['src', 'electron', 'webpack', 'babel.config.js', 'package-lock.json'];

/** Las celdas que muestra el mapa: `CELDAS_DEL_MAPA` de `src/vistas/gamescreen/utils/celdas.ts`. */
const CELDAS = { x: 51, y: 35 };

/** Cuánto se espera después de cada tecla o clic, en milisegundos: el juego avanza a 15 cuadros por segundo. */
const PAUSA = 150;

const AYUDA = `Uso: node herramientas/jugar.js [opciones] [pasos...]

Opciones:
  --nueva[=personaje]   empieza una partida con ese personaje armado (por defecto, soldier)
  --continuar           sigue la partida de la corrida anterior (sin esto, los datos se borran al empezar)
  --semilla=N           la semilla del mundo (por defecto, 1)
  --ventana=ANCHOxALTO  el tamaño del contenido de la ventana (por defecto, 1400x900)
  --visible             deja la ventana a la vista (por defecto, se abre fuera de la pantalla)
  --compilar            compila aunque no haya cambios

Pasos, en orden:
  g  F9  Enter  Numpad8  ArrowUp  ?    una tecla (los nombres de Playwright)
  Numpad6*5                            la misma tecla varias veces
  escribir:texto                       escribe el texto, letra por letra
  clic:texto                           clic en el elemento de la interfaz con ese texto
  celda:dx,dy                          clic en el mapa, en celdas desde el jugador (1,0 es el este)
  derecho:dx,dy                        clic derecho en esa celda
  sobre:dx,dy                          pone el mouse sobre esa celda
  esperar:ms                           espera
  foto[:nombre]                        captura de la ventana, en .jugar/fotos/
  mapa[:nombre]                        captura solo del mapa
  texto                                muestra el texto de la interfaz (sidebar, consola y ventanas)

Si no hay ninguna captura ni ningún texto entre los pasos, al final saca una captura.`;

function leerArgumentos(argumentos) {
	const opciones = { semilla: 1, ancho: 1400, alto: 900, pasos: [] };
	for (const argumento of argumentos) {
		const [, nombre, valor] = /^--([a-z]+)(?:=(.*))?$/.exec(argumento) || [];
		if (!nombre) {
			opciones.pasos.push(argumento);
		} else if (nombre === 'nueva') {
			opciones.nueva = valor || 'soldier';
		} else if (nombre === 'semilla') {
			opciones.semilla = Number(valor);
			if (!valor || !Number.isInteger(opciones.semilla) || opciones.semilla < 0 || opciones.semilla >= 2 ** 32) {
				throw new Error(`La semilla tiene que ser un entero de 0 a ${ 2 ** 32 - 1 }: ${ valor }`);
			}
		} else if (nombre === 'ventana') {
			const [, ancho, alto] = /^(\d+)x(\d+)$/.exec(valor || '') || [];
			if (!ancho) throw new Error(`El tamaño de la ventana tiene que ser como 1400x900: ${ valor }`);
			opciones.ancho = Number(ancho);
			opciones.alto = Number(alto);
		} else if (['continuar', 'visible', 'compilar', 'ayuda'].includes(nombre)) {
			opciones[nombre] = true;
		} else {
			throw new Error(`No existe la opción ${ argumento } (ver --ayuda)`);
		}
	}
	if (opciones.nueva && opciones.continuar) throw new Error('--nueva y --continuar no van juntas');
	return opciones;
}

/** La fecha del archivo más nuevo de la ruta. */
function ultimoCambio(ruta) {
	const datos = fs.statSync(ruta);
	if (!datos.isDirectory()) return datos.mtimeMs;
	return fs.readdirSync(ruta).reduce((ultimo, nombre) => Math.max(ultimo, ultimoCambio(path.join(ruta, nombre))), datos.mtimeMs);
}

function hayQueCompilar() {
	if (!fs.existsSync(MARCA)) return true;
	const compilado = fs.statSync(MARCA).mtimeMs;
	return FUENTES.some((fuente) => ultimoCambio(path.join(RAIZ, fuente)) > compilado);
}

async function compilar() {
	const webpack = require('webpack');
	const inicio = new Date();
	fs.rmSync(MARCA, { force: true });
	const configuracion = (archivo, mode, carpeta) => {
		const base = require(path.join(RAIZ, 'webpack', archivo));
		return { ...base, mode, context: RAIZ, output: { ...base.output, path: carpeta } };
	};
	// El renderer, en desarrollo, para tener el menú de debug. El proceso principal, en producción: así carga el renderer
	// del disco y no del dev server.
	const compilador = webpack([
		configuracion('react.webpack.js', 'development', path.join(APP, 'renderer')),
		configuracion('electron.webpack.js', 'production', APP),
	]);
	await new Promise((resolver, rechazar) => {
		compilador.run((error, resultado) => {
			if (error) rechazar(error);
			else if (resultado.hasErrors()) rechazar(new Error(resultado.toString({ all: false, errors: true })));
			else compilador.close(() => resolver());
		});
	});
	// Con la fecha del inicio: lo que se guarda mientras compila cuenta como un cambio.
	fs.writeFileSync(MARCA, '');
	fs.utimesSync(MARCA, inicio, inicio);
	console.log(`Compilado en ${ ((Date.now() - inicio) / 1000).toFixed(1) } s`);
}

/** El punto de la ventana en el centro de una celda del mapa, que se da desde la del jugador (como `ajustarGrilla`). */
async function puntoDeLaCelda(pagina, valor) {
	const [, dx, dy] = /^(-?\d+),(-?\d+)$/.exec(valor) || [];
	if (!dx) throw new Error(`La celda tiene que ser como 1,0 o -3,2: ${ valor }`);
	const columna = Math.floor(CELDAS.x / 2) + Number(dx);
	const fila = Math.floor(CELDAS.y / 2) + Number(dy);
	if (columna < 0 || fila < 0 || columna >= CELDAS.x || fila >= CELDAS.y) throw new Error(`La celda ${ valor } está fuera del mapa`);
	const caja = await pagina.locator('canvas').boundingBox();
	const tamaño = Math.max(2, Math.floor(Math.min(caja.width / CELDAS.x, caja.height / CELDAS.y) / 2) * 2);
	return {
		x: caja.x + Math.floor((caja.width - tamaño * CELDAS.x) / 2) + (columna + 0.5) * tamaño,
		y: caja.y + Math.floor((caja.height - tamaño * CELDAS.y) / 2) + (fila + 0.5) * tamaño,
	};
}

let fotosSacadas = 0;

async function sacarFoto(elemento, nombre) {
	fotosSacadas++;
	const archivo = path.join(FOTOS, `${ String(fotosSacadas).padStart(2, '0') }-${ nombre.replace(/[^\p{L}\p{N}_-]+/gu, '-') }.png`);
	await elemento.screenshot({ path: archivo });
	console.log(`Captura: ${ archivo }`);
}

const ACCIONES = {
	escribir: (pagina, valor) => pagina.keyboard.type(valor, { delay: 30 }),
	clic: (pagina, valor) => pagina.getByText(valor).first().click({ timeout: 3000 }),
	celda: async (pagina, valor) => {
		const { x, y } = await puntoDeLaCelda(pagina, valor);
		await pagina.mouse.click(x, y);
	},
	derecho: async (pagina, valor) => {
		const { x, y } = await puntoDeLaCelda(pagina, valor);
		await pagina.mouse.click(x, y, { button: 'right' });
	},
	sobre: async (pagina, valor) => {
		const { x, y } = await puntoDeLaCelda(pagina, valor);
		await pagina.mouse.move(x, y, { steps: 3 });
	},
	esperar: (pagina, valor) => pagina.waitForTimeout(Number(valor)),
	foto: (pagina, valor) => sacarFoto(pagina, valor || 'ventana'),
	mapa: (pagina, valor) => sacarFoto(pagina.locator('canvas'), valor || 'mapa'),
	texto: async (pagina) => console.log(`--- texto\n${ await pagina.locator('body').innerText() }\n---`),
};

async function hacerPaso(pagina, paso) {
	const [, nombre, valor] = /^([a-z]+)(?::([\s\S]*))?$/.exec(paso) || [];
	// `Object.hasOwn`: una tecla nunca se confunde con algo heredado.
	if (nombre && Object.hasOwn(ACCIONES, nombre)) {
		await ACCIONES[nombre](pagina, valor || '');
	} else {
		const [, tecla, veces] = /^(.+)\*(\d+)$/.exec(paso) || [null, paso, 1];
		for (let i = 0; i < Number(veces); i++) {
			await pagina.keyboard.press(tecla);
			await pagina.waitForTimeout(PAUSA);
		}
	}
	await pagina.waitForTimeout(PAUSA);
}

async function abrir({ semilla, ancho, alto, visible }) {
	const { _electron } = require('playwright-core');
	const entorno = { ...process.env };
	// VS Code la pone en sus terminales, y con ella Electron arranca como si fuera Node.
	delete entorno.ELECTRON_RUN_AS_NODE;
	// El aviso de la política de contenidos, que sale siempre y tapa los del juego.
	entorno.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
	const app = await _electron.launch({
		executablePath: require('electron'),
		args: [
			path.join(APP, 'main.js'),
			`--user-data-dir=${ DATOS }`,
			// Para que siga dibujando aunque la ventana esté tapada o fuera de la pantalla.
			'--disable-features=CalculateNativeWinOcclusion',
			'--disable-backgrounding-occluded-windows',
			'--disable-renderer-backgrounding',
		],
		env: entorno,
	});
	const carpetaDeDatos = await app.evaluate(({ app: electron }) => electron.getPath('userData'));
	if (path.resolve(carpetaDeDatos) !== DATOS) {
		await app.close();
		throw new Error(`Electron iba a usar los datos de ${ carpetaDeDatos } y no los de ${ DATOS }`);
	}
	const pagina = await app.firstWindow();
	await app.evaluate(({ BrowserWindow }, medidas) => {
		const ventana = BrowserWindow.getAllWindows()[0];
		// El juego abre maximizado: maximizada, la ventana no cambia de tamaño.
		ventana.unmaximize();
		if (!medidas.visible) ventana.setPosition(-10000, -10000);
		ventana.setContentSize(medidas.ancho, medidas.alto);
	}, { ancho, alto, visible });

	const errores = [];
	pagina.on('pageerror', (error) => {
		errores.push(error);
		console.error(`[error] ${ error.stack || error }`);
	});
	pagina.on('console', (mensaje) => {
		if (['error', 'warning'].includes(mensaje.type())) console.error(`[${ mensaje.type() }] ${ mensaje.text() }`);
	});
	// El RNG toma su semilla de Math.random al cargarse (es su único uso en el juego): hasta que terminan de cargar los
	// scripts, Math.random da el número con que sale la semilla pedida.
	await pagina.addInitScript((numero) => {
		const original = Math.random;
		Math.random = () => numero / 4294967296;
		document.addEventListener('DOMContentLoaded', () => {
			Math.random = original;
		});
	}, semilla);
	await pagina.reload();
	await pagina.locator('.menu-titulo').waitFor();
	return { app, pagina, errores };
}

async function empezarPartida(pagina, { nueva, continuar }) {
	if (continuar) {
		await pagina.getByText('Continue', { exact: true }).click({ timeout: 3000 });
	} else if (nueva) {
		for (const paso of ['n', 'n', `clic:${ nueva }`, 'clic:Start the game']) await hacerPaso(pagina, paso);
	} else {
		return;
	}
	await pagina.locator('canvas').waitFor({ timeout: 30000 });
	await pagina.waitForTimeout(500);
}

async function jugar() {
	const opciones = leerArgumentos(process.argv.slice(2));
	if (opciones.ayuda) {
		console.log(AYUDA);
		return;
	}
	if (opciones.compilar || hayQueCompilar()) await compilar();
	if (!opciones.continuar) fs.rmSync(DATOS, { recursive: true, force: true });
	fs.rmSync(FOTOS, { recursive: true, force: true });
	fs.mkdirSync(FOTOS, { recursive: true });

	const { app, pagina, errores } = await abrir(opciones);
	try {
		await empezarPartida(pagina, opciones);
		for (const paso of opciones.pasos) {
			try {
				await hacerPaso(pagina, paso);
			} catch (error) {
				throw new Error(`Falló el paso "${ paso }": ${ error.message }`);
			}
		}
		if (!opciones.pasos.some((paso) => /^(foto|mapa|texto)(:|$)/.test(paso))) await sacarFoto(pagina, 'final');
	} catch (error) {
		await sacarFoto(pagina, 'fallo').catch(() => undefined);
		throw error;
	} finally {
		await app.close();
	}
	if (errores.length) throw new Error(`El juego tiró ${ errores.length } error(es)`);
}

jugar().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
