import fs from 'fs';
import path from 'path';
import { generarEsquemasJson } from '../../src/datos/esquemas/generarEsquemasJson';

/**
 * Los JSON Schema de `src/datos/esquemas/` se generan desde los esquemas de zod y se versionan para que VS Code
 * los use (`.vscode/settings.json`). Este test falla si quedaron desactualizados. `npm run esquemas` corre este
 * mismo test con `ESCRIBIR_ESQUEMAS=1`, que los vuelve a escribir antes de compararlos.
 */
const CARPETA = path.join(__dirname, '../../src/datos/esquemas');

describe('JSON Schema de los datos', () => {

	const esquemas = generarEsquemasJson();

	if (process.env.ESCRIBIR_ESQUEMAS) {
		Object.entries(esquemas).forEach(([nombre, esquema]) => {
			fs.writeFileSync(path.join(CARPETA, `${ nombre }.schema.json`), JSON.stringify(esquema, null, '\t') + '\n');
		});
	}

	test.each(Object.keys(esquemas))('%s.schema.json | coincide con el esquema (si no, correr npm run esquemas)', (nombre) => {
		const archivo = path.join(CARPETA, `${ nombre }.schema.json`);

		expect(fs.existsSync(archivo)).toBe(true);
		expect(JSON.parse(fs.readFileSync(archivo, 'utf8'))).toEqual(esquemas[nombre]);
	});

	test('no hay JSON Schema versionados que ya no se generan', () => {
		const versionados = fs.readdirSync(CARPETA).filter((archivo) => archivo.endsWith('.schema.json'));

		expect(versionados.sort()).toEqual(Object.keys(esquemas).map((nombre) => `${ nombre }.schema.json`).sort());
	});

	test('uno por tipo de datos, más el de las facciones, el de los efectos, el de las skills, el de las necesidades, el de las recetas, el de las razas, el de los traits, el de los trasfondos, el de los personajes armados, el de los biomas, el de las locaciones, el de los hechizos, el de las formas de las habitaciones, el de los cuerpos, el de los grupos de enemigos, el de las tablas de botín y el de los encargos', () => {
		expect(Object.keys(esquemas).sort()).toEqual(['actores', 'biomas', 'botin', 'cuerpos', 'efectos', 'encargos', 'encuentros', 'facciones', 'features', 'habitaciones', 'hechizos', 'items', 'locaciones', 'necesidades', 'personajes', 'razas', 'recetas', 'skills', 'terrenos', 'traits', 'trasfondos']);
	});

	test('el de los terrenos | rechaza campos desconocidos y exige el formato del id', () => {
		const texto = JSON.stringify(esquemas.terrenos);

		expect(texto).toContain('"additionalProperties":false');
		expect(texto).toContain('^[a-z][a-z0-9_]*$');
	});

});
