import { esquemaActor, esquemaFeature, esquemaItem, esquemaTerreno } from './definiciones';
import { esquemaEfecto } from './efectos';
import { esquemaFaccion } from './facciones';
import { esquemaNecesidad } from './necesidades';
import { esquemaRaza } from './razas';
import { esquemaReceta } from './recetas';
import { esquemaSkill } from './skills';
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
};

export function generarEsquemasJson(): Record<string, object> {
	return Object.fromEntries(Object.entries(ARCHIVOS).map(([nombre, esquema]) => [nombre, z.toJSONSchema(esquema)]));
}
