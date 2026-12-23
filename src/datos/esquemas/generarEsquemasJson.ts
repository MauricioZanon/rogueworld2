import { esquemaBioma } from './biomas';
import { esquemaTablaDeBotin } from './botin';
import { esquemaCuerpo } from './cuerpos';
import { esquemaLocacion } from './locaciones';
import { esquemaActor, esquemaFeature, esquemaItem, esquemaTerreno } from './definiciones';
import { esquemaEfecto } from './efectos';
import { esquemaEncargo } from './encargos';
import { esquemaEncuentro } from './encuentros';
import { esquemaFaccion } from './facciones';
import { esquemaHabitacion } from './habitaciones';
import { esquemaHechizo } from './hechizos';
import { esquemaNecesidad } from './necesidades';
import { esquemaRaza } from './razas';
import { esquemaReceta } from './recetas';
import { esquemaSkill } from './skills';
import { esquemaPersonaje } from './personajes';
import { esquemaTrait } from './traits';
import { esquemaTrasfondo } from './trasfondos';
import { esquemaEntrada } from './plantillas';
import { z } from './zod';

/**
 * Los JSON Schema que usa VS Code para autocompletar y marcar errores en los archivos de datos: uno por tipo de datos
 * (`terrenos.json` y los archivos de `terrenos/`...), porque cada archivo es un array de definiciones de su tipo
 * (completas, o que heredan de otra, o abstractas: ver `esquemaEntrada`). Se versionan en esta carpeta como
 * `<tipo>.schema.json`; `npm run esquemas` los regenera y un test verifica que estén al día.
 */
const ARCHIVOS = {
	terrenos: z.array(esquemaEntrada(esquemaTerreno)),
	features: z.array(esquemaEntrada(esquemaFeature)),
	actores: z.array(esquemaEntrada(esquemaActor)),
	items: z.array(esquemaEntrada(esquemaItem)),
	// Las facciones no son definiciones: no heredan.
	facciones: z.array(esquemaFaccion),
	// Los efectos tampoco.
	efectos: z.array(esquemaEfecto),
	// Ni las skills.
	skills: z.array(esquemaSkill),
	// Ni las necesidades.
	necesidades: z.array(esquemaNecesidad),
	// Ni las recetas.
	recetas: z.array(esquemaReceta),
	// Ni las razas.
	razas: z.array(esquemaRaza),
	// Ni los traits.
	traits: z.array(esquemaTrait),
	// Ni los trasfondos.
	trasfondos: z.array(esquemaTrasfondo),
	// Ni los personajes armados.
	personajes: z.array(esquemaPersonaje),
	// Ni los biomas.
	biomas: z.array(esquemaBioma),
	// Ni las locaciones.
	locaciones: z.array(esquemaLocacion),
	// Ni los hechizos.
	hechizos: z.array(esquemaHechizo),
	// Ni las formas de las habitaciones del dungeon.
	habitaciones: z.array(esquemaHabitacion),
	// Ni los cuerpos.
	cuerpos: z.array(esquemaCuerpo),
	// Ni los grupos de enemigos.
	encuentros: z.array(esquemaEncuentro),
	// Ni las tablas de botín.
	botin: z.array(esquemaTablaDeBotin),
	// Ni los encargos.
	encargos: z.array(esquemaEncargo),
};

export function generarEsquemasJson(): Record<string, object> {
	return Object.fromEntries(Object.entries(ARCHIVOS).map(([nombre, esquema]) => [nombre, z.toJSONSchema(esquema)]));
}
