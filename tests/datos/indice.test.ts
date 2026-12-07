import fs from 'fs';
import path from 'path';
import { ARCHIVOS_DE_DATOS } from '../../src/datos';

const CARPETA_DATOS = path.join(__dirname, '../../src/datos');

/** Los `.json` de datos que hay en disco (rutas relativas a `src/datos/`, con `/`). Los JSON Schema no son datos. */
function archivosEnDisco(carpeta = CARPETA_DATOS): string[] {
	return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
		const ruta = path.join(carpeta, entrada.name);
		if (entrada.isDirectory()) {
			return entrada.name === 'esquemas' ? [] : archivosEnDisco(ruta);
		}
		return entrada.name.endsWith('.json') ? [path.relative(CARPETA_DATOS, ruta).split(path.sep).join('/')] : [];
	});
}

/** Los archivos en disco que no están en el índice. */
function sinRegistrar(enDisco: string[], registrados: string[]): string[] {
	return enDisco.filter((archivo) => !registrados.includes(archivo));
}

describe('índice de los datos (src/datos/index.ts)', () => {

	const registrados = ARCHIVOS_DE_DATOS.map((archivo) => archivo.ruta);

	test('cada .json de src/datos está registrado en el índice', () => {
		// Si falla, el mensaje lista los archivos que hay que importar en src/datos/index.ts.
		expect(sinRegistrar(archivosEnDisco(), registrados)).toEqual([]);
	});

	test('con un .json sin registrar | lo detecta y lo nombra', () => {
		expect(sinRegistrar([...registrados, 'terrenos/nuevo.json'], registrados)).toEqual(['terrenos/nuevo.json']);
	});

	test('cada archivo registrado existe y su ruta coincide con la del import', () => {
		registrados.forEach((ruta) => expect(fs.existsSync(path.join(CARPETA_DATOS, ruta))).toBe(true));
		expect(new Set(registrados).size).toBe(registrados.length);
	});

	test('src/assets/entidades.json ya no existe', () => {
		expect(fs.existsSync(path.join(__dirname, '../../src/assets/entidades.json'))).toBe(false);
	});

});
