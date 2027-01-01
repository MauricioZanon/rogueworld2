import { existeEstado } from '../entidades/AI-states/estados';
import Entidad from '../entidades/Entidad';
import { Ranura } from '../entidades/ranuras';
import { CUERPO_HUMANOIDE } from '../entidades/RegistroDeCuerpos';
import { Tipo } from '../entidades/Tipos';
import {
	Definicion, DefinicionActor, DefinicionFeature, DefinicionItem, DefinicionTerreno, esquemaActor, esquemaDefinicion, esquemaFeature, esquemaItem, esquemaTerreno
} from './esquemas/definiciones';
import { esquemaAbstracta } from './esquemas/plantillas';
import { z } from './esquemas/zod';
import { cargarBiomas, TIPO_BIOMAS } from './cargarBiomas';
import { cargarBotin, TIPO_BOTIN } from './cargarBotin';
import { cargarCuerpos, TIPO_CUERPOS } from './cargarCuerpos';
import { cargarEncargos, TIPO_ENCARGOS } from './cargarEncargos';
import { cargarEncuentros, nivelesSinGrupo, TIPO_ENCUENTROS } from './cargarEncuentros';
import { cargarLocaciones, TIPO_LOCACIONES } from './cargarLocaciones';
import { cargarEfectos, TIPO_EFECTOS } from './cargarEfectos';
import { cargarHabitaciones, TIPO_HABITACIONES } from './cargarHabitaciones';
import { cargarHechizos, TIPO_HECHIZOS } from './cargarHechizos';
import { cargarFacciones, TIPO_FACCIONES } from './cargarFacciones';
import { cargarNecesidades, TIPO_NECESIDADES } from './cargarNecesidades';
import { cargarRazas, TIPO_RAZAS } from './cargarRazas';
import { cargarRecetas, TIPO_RECETAS } from './cargarRecetas';
import { cargarSkills, TIPO_SKILLS } from './cargarSkills';
import { cargarPersonajes, TIPO_PERSONAJES } from './cargarPersonajes';
import { cargarTraits, razasInvalidasDeLosTraits, rutaDelId, TIPO_TRAITS } from './cargarTraits';
import { cargarTrasfondos, TIPO_TRASFONDOS } from './cargarTrasfondos';
import { DatosBioma } from './esquemas/biomas';
import { DatosTablaDeBotin } from './esquemas/botin';
import { DatosCuerpo } from './esquemas/cuerpos';
import { DatosEncargo } from './esquemas/encargos';
import { DatosEncuentro } from './esquemas/encuentros';
import { DatosLocacion } from './esquemas/locaciones';
import { DatosAlGolpear, DatosCondicion } from './esquemas/componentes';
import { DatosEfecto } from './esquemas/efectos';
import { DatosHabitacion } from './esquemas/habitaciones';
import { DatosHechizo } from './esquemas/hechizos';
import { DatosFaccion } from './esquemas/facciones';
import { DatosNecesidad } from './esquemas/necesidades';
import { DatosRaza } from './esquemas/razas';
import { DatosReceta } from './esquemas/recetas';
import { AplicaDeSkill, DatosSkill } from './esquemas/skills';
import { DatosPersonaje } from './esquemas/personajes';
import { DatosTrait } from './esquemas/traits';
import { DatosTrasfondo } from './esquemas/trasfondos';
import { resolverHerencia } from './herencia';
import type { ArchivoDeDatos } from './index';
import { ranurasDeLosDatos } from './ranurasDeLosDatos';
import { recoleccionesDe } from './recoleccionesDe';

/**
 * Los tipos de datos, con el tipo de definición y el esquema de cada uno. Las definiciones de un tipo van en
 * `src/datos/<nombre>.json` (por ejemplo, `actores.json`) o en archivos de la carpeta `src/datos/<nombre>/`, o en los
 * dos a la vez: así un archivo que crece demasiado se puede partir sin tocar el código.
 */
export const TIPOS_DE_DATOS: Record<string, { tipo: Tipo, esquema: z.ZodObject }> = {
	terrenos: { tipo: Tipo.TERRENO, esquema: esquemaTerreno },
	features: { tipo: Tipo.FEATURE, esquema: esquemaFeature },
	actores: { tipo: Tipo.ACTOR, esquema: esquemaActor },
	items: { tipo: Tipo.ITEM, esquema: esquemaItem },
};

/** Una definición con el archivo del que viene, para los mensajes de error. */
type DatoUbicado = {
	crudo: unknown,
	ruta: string,
	/** El id si es un texto (aunque tenga un formato inválido); si no, la posición en el archivo. */
	etiqueta: string,
};

type DefinicionUbicada = DatoUbicado & { definicion: Definicion };

export type DefinicionesCargadas = {
	/** Las definiciones que se pueden usar, con la herencia resuelta. */
	definiciones: Entidad[],
	/** Los ids de las definiciones abstractas: existen solo para heredar de ellas (`copiaDe`). */
	abstractas: string[],
	/** Las facciones de `facciones.json` (ver `cargarFacciones`). */
	facciones: DatosFaccion[],
	/** Los efectos de `efectos.json` (ver `cargarEfectos`). */
	efectos: DatosEfecto[],
	/** Las skills de `skills.json` (ver `cargarSkills`), en orden. */
	skills: DatosSkill[],
	/** Las necesidades de `necesidades.json` (ver `cargarNecesidades`), en orden. */
	necesidades: DatosNecesidad[],
	/** Las recetas de `recetas.json` (ver `cargarRecetas`), en orden. */
	recetas: DatosReceta[],
	/** Las razas de `razas.json` (ver `cargarRazas`), en orden. */
	razas: DatosRaza[],
	/** Los traits de `traits.json` (ver `cargarTraits`), en orden. */
	traits: DatosTrait[],
	/** Los trasfondos de `trasfondos.json` (ver `cargarTrasfondos`), en orden. */
	trasfondos: DatosTrasfondo[],
	/** Los personajes armados de `personajes.json` (ver `cargarPersonajes`), en orden. */
	personajes: DatosPersonaje[],
	/** Los biomas de `biomas.json` (ver `cargarBiomas`), en orden: la prioridad. */
	biomas: DatosBioma[],
	/** Los tipos de locación de `locaciones.json` (ver `cargarLocaciones`), en orden. */
	locaciones: DatosLocacion[],
	/** Los hechizos de `hechizos.json` (ver `cargarHechizos`), en orden. */
	hechizos: DatosHechizo[],
	/** Las formas de las habitaciones del dungeon, de `habitaciones.json` (ver `cargarHabitaciones`), en orden. */
	habitaciones: DatosHabitacion[],
	/** Los cuerpos de `cuerpos.json` (ver `cargarCuerpos`), en orden. */
	cuerpos: DatosCuerpo[],
	/** Los grupos de enemigos de `encuentros.json` (ver `cargarEncuentros`), en orden. */
	encuentros: DatosEncuentro[],
	/** Las tablas de `botin.json` (ver `cargarBotin`), en orden. */
	botin: DatosTablaDeBotin[],
	/** Los tipos de encargo de `encargos.json` (ver `cargarEncargos`), en orden. */
	encargos: DatosEncargo[],
};

/**
 * Valida los datos crudos de las definiciones (los archivos de `src/datos/`, tal como vienen del JSON) y los
 * convierte en entidades listas para usar como definiciones.
 * - Primero resuelve la herencia (`copiaDe`, ver `herencia.ts`), en cualquier orden y entre archivos.
 * - Valida cada definición resuelta con su esquema (`esquemas/definiciones.ts`), que el tipo coincida con el del
 *   archivo (ver `TIPOS_DE_DATOS`), que los ids no se repitan entre todos los archivos y las referencias entre definiciones
 *   (`pisoEquivalente` tiene que ser un terreno existente, no abstracto, con el flag `PISO`; `abrir` y `cerrar`,
 *   terrenos existentes y no abstractos; los de `inventarioComp.inicial`, items, y apilables si la cantidad es mayor
 *   que 1; los de `armaComp.disparo.municion`, items apilables; las barreras de los terrenos —`cerradura`, `cerrarConLlave`,
 *   `tranca` y `romper`— y los `mecanismo` de las features, ver `barrerasInvalidas`).
 * - Las definiciones abstractas (`abstracto: true`) pueden estar incompletas: se validan con el esquema parcial de
 *   su tipo y no quedan entre las definiciones.
 * - Si hay errores, lanza uno solo que los lista todos, cada uno con el archivo, el id de la definición y la ruta
 *   del campo (`actores.json: goblin: statsComp.base.STR: ...`).
 * - Los archivos de facciones (`facciones.json`) no son definiciones: los valida `cargarFacciones`, y el `faccion` de
 *   cada actor tiene que ser una de ellas. Los de efectos (`efectos.json`) tampoco: los valida `cargarEfectos`, y los
 *   de `usoComp.efectos` y `usoComp.quitaEfectos` de cada item tienen que ser de ellos. Los de skills (`skills.json`)
 *   tampoco: los valida `cargarSkills`, y la `skill` de cada arma tiene que ser una de ataque, y la de cada armadura,
 *   una de equipo. Los de necesidades (`necesidades.json`) tampoco: los valida `cargarNecesidades`, y las
 *   `necesidades` de cada actor y las claves de `usoComp.alivia` de cada item tienen que ser de ellas. Las recetas
 *   (`recetas.json`) tampoco: las valida `cargarRecetas`, con las definiciones y las skills. Ni las razas (`razas.json`): las
 *   valida `cargarRazas`, con las skills, las necesidades, las facciones y los traits. Ni los traits (`traits.json`): los valida
 *   `cargarTraits`, con las necesidades y las razas. Ni los trasfondos (`trasfondos.json`): los valida `cargarTrasfondos`, con las
 *   definiciones, las skills y las recetas. Ni los personajes armados (`personajes.json`): los valida `cargarPersonajes`, con las
 *   razas, los trasfondos y los traits. Ni los biomas (`biomas.json`): los valida `cargarBiomas`, con las definiciones. Ni las
 *   locaciones (`locaciones.json`): las valida `cargarLocaciones`, con los biomas y las definiciones. Ni los hechizos (`hechizos.json`): los valida
 *   `cargarHechizos`, con las skills, los efectos y los terrenos, y el `pergaminoComp.hechizo` de cada item tiene que ser uno de ellos.
 *   Ni las formas de las habitaciones (`habitaciones.json`): las valida `cargarHabitaciones`. Ni los cuerpos (`cuerpos.json`): los
 *   valida `cargarCuerpos`, el `cuerpo` de cada actor tiene que ser uno de ellos, y cada parte de `armaduraComp.cubre`, una del `humanoid`.
 *   Ni los grupos de enemigos (`encuentros.json`): los valida `cargarEncuentros`, con las facciones y las definiciones, y tienen que alcanzar para
 *   todos los niveles de las locaciones (`nivelesSinGrupo`). Ni las tablas de botín (`botin.json`): las valida `cargarBotin`, con las definiciones,
 *   y el `botin.tabla` de cada actor tiene que ser una de ellas. Ni los encargos (`encargos.json`): los valida `cargarEncargos`, con las definiciones,
 *   las facciones y las tablas de botín.
 * - Convierte `flags` en `Set`.
 * - Avisa una sola vez por cada estado de IA inexistente; esas entidades usan su estado `idle` en su lugar.
 */
export function cargarDefiniciones(archivos: ArchivoDeDatos[]): DefinicionesCargadas {
	const errores: string[] = [];
	const ubicados: DatoUbicado[] = [];

	const esDeFacciones = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_FACCIONES;
	const esDeEfectos = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_EFECTOS;
	const { facciones, errores: erroresDeFacciones } = cargarFacciones(archivos.filter(esDeFacciones));
	const esDeSkills = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_SKILLS;
	const { efectos, errores: erroresDeEfectos } = cargarEfectos(archivos.filter(esDeEfectos));
	const { skills, errores: erroresDeSkills } = cargarSkills(archivos.filter(esDeSkills));
	const esDeNecesidades = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_NECESIDADES;
	const { necesidades, errores: erroresDeNecesidades } = cargarNecesidades(archivos.filter(esDeNecesidades), efectos);
	errores.push(...erroresDeFacciones, ...erroresDeEfectos, ...erroresDeSkills, ...erroresDeNecesidades);
	const idsDeNecesidades = new Set(necesidades.map(({ id }) => id));
	// Las necesidades nombran efectos y los efectos, necesidades (HRV-5 de `specs/archivo/55-agricultura-y-conservacion.md`).
	efectos.forEach((efecto) => Object.keys(efecto.necesidades ?? {}).filter((id) => !idsDeNecesidades.has(id)).forEach((id) => {
		errores.push(`${ rutaDelId(archivos.filter(esDeEfectos), efecto.id, TIPO_EFECTOS) }: ${ efecto.id }: necesidades.${ id }: no existe la necesidad: ${ id }`);
	}));
	// Los traits nombran razas y las razas, traits innatos: primero los traits sin sus razas, después las razas y al final
	// las razas de los traits.
	const esDeTraits = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_TRAITS;
	const { traits, errores: erroresDeTraits } = cargarTraits(archivos.filter(esDeTraits), { necesidades: idsDeNecesidades });
	const esDeRazas = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_RAZAS;
	const { razas, errores: erroresDeRazas } = cargarRazas(archivos.filter(esDeRazas), {
		skills: new Set(skills.map(({ id }) => id)),
		necesidades: idsDeNecesidades,
		facciones: new Set(facciones.map(({ id }) => id)),
		traits,
	});
	errores.push(...erroresDeTraits, ...erroresDeRazas, ...razasInvalidasDeLosTraits(archivos.filter(esDeTraits), traits, razas));

	const esDeRecetas = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_RECETAS;
	const esDeTrasfondos = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_TRASFONDOS;
	const esDePersonajes = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_PERSONAJES;
	const esDeBiomas = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_BIOMAS;
	const esDeLocaciones = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_LOCACIONES;
	const esDeHechizos = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_HECHIZOS;
	const esDeHabitaciones = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_HABITACIONES;
	const esDeCuerpos = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_CUERPOS;
	const esDeEncuentros = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_ENCUENTROS;
	const esDeBotin = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_BOTIN;
	const esDeEncargos = ({ ruta }: ArchivoDeDatos): boolean => tipoDeRuta(ruta) === TIPO_ENCARGOS;
	const esDeDefiniciones = (archivo: ArchivoDeDatos): boolean => (
		!esDeFacciones(archivo) && !esDeEfectos(archivo) && !esDeSkills(archivo) && !esDeNecesidades(archivo) && !esDeRecetas(archivo) && !esDeRazas(archivo) && !esDeTraits(archivo)
		&& !esDeTrasfondos(archivo) && !esDePersonajes(archivo) && !esDeBiomas(archivo) && !esDeLocaciones(archivo) && !esDeHechizos(archivo) && !esDeHabitaciones(archivo) && !esDeCuerpos(archivo)
		&& !esDeEncuentros(archivo) && !esDeBotin(archivo) && !esDeEncargos(archivo)
	);
	archivos.filter(esDeDefiniciones).forEach(({ ruta, datos }) => {
		const nombre = tipoDeRuta(ruta);
		if (!(nombre in TIPOS_DE_DATOS)) {
			const esperados = [...Object.keys(TIPOS_DE_DATOS), TIPO_FACCIONES, TIPO_EFECTOS, TIPO_SKILLS, TIPO_NECESIDADES, TIPO_RECETAS, TIPO_RAZAS, TIPO_TRAITS, TIPO_TRASFONDOS, TIPO_PERSONAJES, TIPO_BIOMAS, TIPO_LOCACIONES, TIPO_HECHIZOS, TIPO_HABITACIONES, TIPO_CUERPOS, TIPO_ENCUENTROS, TIPO_BOTIN, TIPO_ENCARGOS].map((tipo) => `${ tipo }.json`).join(', ');
			errores.push(`${ ruta }: tipo de datos desconocido "${ nombre }" (se esperaba ${ esperados }, o un archivo en esa carpeta)`);
			return;
		}
		if (!Array.isArray(datos)) {
			errores.push(`${ ruta }: se esperaba un array de definiciones`);
			return;
		}
		datos.forEach((crudo, posicion) => ubicados.push({ crudo, ruta, etiqueta: etiquetaDe(crudo, posicion) }));
	});

	const herencia = resolverHerencia(ubicados.map(({ crudo }) => crudo));
	herencia.errores.forEach(({ indice, mensaje }) => {
		errores.push(`${ ubicados[indice].ruta }: ${ ubicados[indice].etiqueta }: ${ mensaje }`);
	});

	const validos: DefinicionUbicada[] = [];
	const abstractas: string[] = [];
	ubicados.forEach((ubicado, indice) => {
		const { crudo, ruta, etiqueta } = ubicado;
		const resuelta = herencia.resueltas[indice];
		if (resuelta === null && crudo !== null) {
			// No se pudo resolver la herencia: el error ya está informado (en ella o en un ancestro).
			return;
		}
		const tipoDeDatos = TIPOS_DE_DATOS[tipoDeRuta(ruta)];
		const abstracta = herencia.abstractas[indice];
		const resultado = (abstracta ? esquemaAbstracta(tipoDeDatos.esquema) : esquemaDefinicion).safeParse(resuelta);
		if (!resultado.success) {
			resultado.error.issues.flatMap(problemasConcretos).forEach((problema) => {
				const campo = problema.path.join('.');
				errores.push(`${ ruta }: ${ etiqueta }: ${ campo ? `${ campo }: ` : '' }${ problema.message }`);
			});
			return;
		}
		const { tipo } = resultado.data as { tipo?: Tipo };
		if (tipo !== undefined && tipo !== tipoDeDatos.tipo) {
			const nombre = nombreDeTipo(tipo);
			errores.push(`${ ruta }: ${ etiqueta }: tipo: es ${ tipo }, va en ${ nombre }.json (o en la carpeta ${ nombre }/)`);
			return;
		}
		if (abstracta) {
			abstractas.push(etiqueta);
		} else {
			validos.push({ ...ubicado, definicion: resultado.data as Definicion });
		}
	});

	errores.push(...idsRepetidos(ubicados), ...referenciasInvalidas(ubicados, validos, new Set(abstractas)));
	errores.push(...faccionesInexistentes(validos, new Set(facciones.map(({ id }) => id))));
	errores.push(...efectosDeUsoInexistentes(validos, new Set(efectos.map(({ id }) => id))));
	errores.push(...conversionesInvalidas(validos, new Map(efectos.map((efecto) => [efecto.id, efecto]))));
	errores.push(...efectosAlGolpearInexistentes(validos, new Set(efectos.map(({ id }) => id))));
	errores.push(...efectosDelTerrenoInexistentes(validos, new Set(efectos.map(({ id }) => id))));
	errores.push(...efectosConcedidosInvalidos(validos, new Map(efectos.map((efecto) => [efecto.id, efecto]))));
	errores.push(...skillsDeEquipoInvalidas(validos, new Map(skills.map((skill) => [skill.id, skill]))));
	errores.push(...necesidadesInexistentes(validos, new Set(necesidades.map(({ id }) => id))));
	const { recetas, errores: erroresDeRecetas } = cargarRecetas(archivos.filter(esDeRecetas), {
		definiciones: new Map(validos.map(({ definicion }) => [definicion.id, definicion])),
		existentes: new Set(ubicados.map(({ etiqueta }) => etiqueta)),
		abstractas: new Set(abstractas),
		skills: new Map(skills.map((skill) => [skill.id, skill])),
		rutas: new Map(validos.map(({ definicion, ruta }) => [definicion.id, ruta])),
	});
	errores.push(...erroresDeRecetas);
	errores.push(...recetasInexistentes(validos, new Set(recetas.map(({ id }) => id))));
	// Los trasfondos nombran items, skills y recetas; los personajes armados, razas, trasfondos y traits.
	const { trasfondos, errores: erroresDeTrasfondos } = cargarTrasfondos(archivos.filter(esDeTrasfondos), {
		definiciones: new Map(validos.map(({ definicion }) => [definicion.id, definicion])),
		skills: new Set(skills.map(({ id }) => id)),
		recetas: new Set(recetas.map(({ id }) => id)),
	});
	const { personajes, errores: erroresDePersonajes } = cargarPersonajes(archivos.filter(esDePersonajes), {
		razas: new Set(razas.map(({ id }) => id)),
		trasfondos: new Set(trasfondos.map(({ id }) => id)),
		traits: new Set(traits.map(({ id }) => id)),
	});
	errores.push(...erroresDeTrasfondos, ...erroresDePersonajes);
	// Los biomas nombran terrenos, features, actores y facciones.
	const { biomas, errores: erroresDeBiomas } = cargarBiomas(
		archivos.filter(esDeBiomas), new Map(validos.map(({ definicion }) => [definicion.id, definicion])), new Set(facciones.map(({ id }) => id))
	);
	errores.push(...erroresDeBiomas);
	// Los grupos de enemigos nombran facciones y actores; las tablas de botín, items.
	const { encuentros, errores: erroresDeEncuentros } = cargarEncuentros(archivos.filter(esDeEncuentros), {
		facciones: new Set(facciones.map(({ id }) => id)),
		definiciones: new Map(validos.map(({ definicion }) => [definicion.id, definicion])),
	});
	const { tablas, errores: erroresDeBotin } = cargarBotin(archivos.filter(esDeBotin), new Map(validos.map(({ definicion }) => [definicion.id, definicion])));
	const idsDeTablas = new Set(tablas.map(({ id }) => id));
	errores.push(...erroresDeEncuentros, ...erroresDeBotin, ...tablasInexistentes(validos, idsDeTablas));
	// Los encargos nombran items, facciones y tablas de botín.
	const { encargos, errores: erroresDeEncargos } = cargarEncargos(archivos.filter(esDeEncargos), {
		definiciones: new Map(validos.map(({ definicion }) => [definicion.id, definicion])),
		facciones: new Set(facciones.map(({ id }) => id)),
		tablas: idsDeTablas,
	});
	errores.push(...erroresDeEncargos);
	// Las locaciones nombran biomas, facciones, tablas de botín y, en sus variantes, terrenos, features, actores e items.
	const { locaciones, errores: erroresDeLocaciones } = cargarLocaciones(archivos.filter(esDeLocaciones), {
		biomas: new Set(biomas.map(({ id }) => id)),
		definiciones: new Map(validos.map(({ definicion }) => [definicion.id, definicion])),
		facciones: new Set(facciones.map(({ id }) => id)),
		tablas: idsDeTablas,
	});
	errores.push(...erroresDeLocaciones, ...nivelesSinGrupo(locaciones, encuentros, biomas));
	// Los hechizos nombran escuelas (skills), efectos y terrenos; los pergaminos, hechizos.
	const { hechizos, errores: erroresDeHechizos } = cargarHechizos(archivos.filter(esDeHechizos), {
		definiciones: new Map(validos.map(({ definicion }) => [definicion.id, definicion])),
		skills: new Map(skills.map((skill) => [skill.id, skill])),
		efectos: new Set(efectos.map(({ id }) => id)),
	});
	const idsDeHechizos = new Set(hechizos.map(({ id }) => id));
	errores.push(...erroresDeHechizos, ...hechizosInexistentes(validos, idsDeHechizos));
	errores.push(...hechizosDeTrasfondosInexistentes(archivos.filter(esDeTrasfondos), trasfondos, idsDeHechizos));
	const { habitaciones, errores: erroresDeHabitaciones } = cargarHabitaciones(archivos.filter(esDeHabitaciones));
	errores.push(...erroresDeHabitaciones);
	const { cuerpos, errores: erroresDeCuerpos } = cargarCuerpos(archivos.filter(esDeCuerpos));
	errores.push(...erroresDeCuerpos, ...cuerposInvalidos(validos, cuerpos));

	if (errores.length) {
		throw new Error(`Datos de entidades inválidos (${ errores.length } errores):\n${ errores.map((error) => `- ${ error }`).join('\n') }`);
	}

	const definiciones = validos.map(({ definicion }) => definicion);
	avisarEstadosInexistentes(definiciones);
	return {
		// La definición tiene los datos de `aiComp`: `EntidadFactory.crearEntidad` los convierte en un `AIComp`.
		// Y el primer recurso en `recoleccion` y todos en `recolecciones` (AGR-1 de `specs/archivo/55-agricultura-y-conservacion.md`).
		definiciones: definiciones.map((definicion) => {
			const recolecciones = recoleccionesDe(definicion);
			return {
				...definicion, flags: new Set(definicion.flags ?? []), ...(recolecciones.length ? { recoleccion: recolecciones[0], recolecciones } : {}),
			} as unknown as Entidad;
		}),
		abstractas,
		facciones,
		efectos,
		skills,
		necesidades,
		recetas,
		razas,
		traits,
		trasfondos,
		personajes,
		biomas,
		locaciones,
		hechizos,
		habitaciones,
		cuerpos,
		encuentros,
		botin: tablas,
		encargos,
	};
}

/** La tabla del `botin` de cada actor (BTN-4 de `specs/archivo/57-niveles-del-mundo.md`), y la de cada jefe, tienen que ser de `botin.json`. */
function tablasInexistentes(validos: DefinicionUbicada[], tablas: Set<string>): string[] {
	return validos.flatMap(({ definicion, ruta }) => {
		if (definicion.tipo !== Tipo.ACTOR) return [];
		return ([['botin', definicion.botin], ['jefe.botin', definicion.jefe?.botin]] as const)
			.filter(([, suyo]) => suyo && !tablas.has(suyo.tabla))
			.map(([campo, suyo]) => `${ ruta }: ${ definicion.id }: ${ campo }.tabla: no existe la tabla: ${ suyo.tabla }`);
	});
}

/**
 * El `cuerpo` de cada actor tiene que ser de `cuerpos.json`, y las partes que `cubre` una armadura, del cuerpo `humanoid` (PCD-2 y PCD-5 de
 * `specs/archivo/50-partes-del-cuerpo.md`).
 */
function cuerposInvalidos(validos: DefinicionUbicada[], cuerpos: DatosCuerpo[]): string[] {
	const ids = new Set(cuerpos.map(({ id }) => id));
	const partes = new Set(cuerpos.find(({ id }) => id === CUERPO_HUMANOIDE)?.partes.map(({ id }) => id));
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		if (definicion.tipo === Tipo.ACTOR && definicion.cuerpo !== undefined && !ids.has(definicion.cuerpo)) {
			errores.push(`${ ruta }: ${ definicion.id }: cuerpo: no existe el cuerpo: ${ definicion.cuerpo }`);
		}
		if (definicion.tipo !== Tipo.ITEM) return;
		(definicion.armaduraComp?.cubre ?? []).forEach((id, i) => {
			if (!partes.has(id)) errores.push(`${ ruta }: ${ definicion.id }: armaduraComp.cubre.${ i }: no existe la parte del cuerpo: ${ id }`);
		});
	});
	return errores;
}

/**
 * Los hechizos que nombran las definiciones tienen que ser de `hechizos.json` (de los que pasaron su validación): el de cada
 * pergamino (PERG-1 de `specs/archivo/34-mana-y-hechizos.md`), los de un grimorio, los de un maestro y los de un santuario (LEH-1,
 * MAEH-1 y SAN-1 de `specs/archivo/35-aprender-hechizos.md`).
 */
function hechizosInexistentes(validos: DefinicionUbicada[], hechizos: Set<string>): string[] {
	const errores: string[] = [];
	validos.forEach(({ ruta, definicion }) => {
		const revisar = (campo: string, ids: readonly string[] | undefined): void => (ids ?? []).forEach((id, i) => {
			if (!hechizos.has(id)) errores.push(`${ ruta }: ${ definicion.id }: ${ campo }.${ i }: no existe el hechizo: ${ id }`);
		});
		if (definicion.tipo === Tipo.ITEM) {
			const hechizo = definicion.pergaminoComp?.hechizo;
			if (hechizo !== undefined && !hechizos.has(hechizo)) {
				errores.push(`${ ruta }: ${ definicion.id }: pergaminoComp.hechizo: no existe el hechizo: ${ hechizo }`);
			}
			revisar('lecturaComp.hechizos', definicion.lecturaComp?.hechizos);
		}
		if (definicion.tipo === Tipo.ACTOR) {
			revisar('hechizosIniciales', definicion.hechizosIniciales);
			revisar('maestro.hechizos', definicion.maestro?.hechizos);
		}
		if (definicion.tipo === Tipo.FEATURE) revisar('santuario.hechizos', definicion.santuario?.hechizos);
	});
	return errores;
}

/** Los hechizos de cada trasfondo (CONH-1 de `specs/archivo/35-aprender-hechizos.md`) tienen que ser de `hechizos.json`. */
function hechizosDeTrasfondosInexistentes(archivos: ArchivoDeDatos[], trasfondos: DatosTrasfondo[], hechizos: Set<string>): string[] {
	return trasfondos.flatMap(({ id, hechizos: ids }) => (ids ?? []).flatMap((hechizo, i) => (hechizos.has(hechizo)
		? []
		: [`${ rutaDelId(archivos, id, TIPO_TRASFONDOS) }: ${ id }: hechizos.${ i }: no existe el hechizo: ${ hechizo }`])));
}

/**
 * Las `recetasIniciales` de cada actor y las `lecturaComp.recetas` de cada item tienen que ser de `recetas.json` (APD-4 de
 * `specs/archivo/22-aprender-recetas.md`): de las que pasaron su validación.
 */
function recetasInexistentes(validos: DefinicionUbicada[], recetas: Set<string>): string[] {
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		const revisar = (campo: string, ids: readonly string[] | undefined): void => (ids ?? []).forEach((id, i) => {
			if (!recetas.has(id)) errores.push(`${ ruta }: ${ definicion.id }: ${ campo }.${ i }: no existe la receta: ${ id }`);
		});
		if (definicion.tipo === Tipo.ACTOR) {
			revisar('recetasIniciales', definicion.recetasIniciales);
			revisar('maestro.recetas', definicion.maestro?.recetas);
		}
		if (definicion.tipo === Tipo.ITEM) revisar('lecturaComp.recetas', definicion.lecturaComp?.recetas);
	});
	return errores;
}

/** Las `necesidades` de cada actor y las claves de `usoComp.alivia` de cada item tienen que ser de `necesidades.json`. */
function necesidadesInexistentes(validos: DefinicionUbicada[], necesidades: Set<string>): string[] {
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		const revisar = (campo: string, id: string): void => {
			if (!necesidades.has(id)) errores.push(`${ ruta }: ${ definicion.id }: ${ campo }: no existe la necesidad: ${ id }`);
		};
		if (definicion.tipo === Tipo.ACTOR) {
			(definicion.necesidades ?? []).forEach((id, i) => revisar(`necesidades.${ i }`, id));
		}
		if (definicion.tipo === Tipo.ITEM) {
			Object.keys(definicion.usoComp?.alivia ?? {}).forEach((id) => revisar(`usoComp.alivia.${ id }`, id));
		}
	});
	return errores;
}

/**
 * La `skill` de un arma (`armaComp`) tiene que ser una skill de ataque, y la de una armadura (`armaduraComp`), una de
 * equipo (ver `entidades/skills/bonificaciones.ts`).
 */
function skillsDeEquipoInvalidas(validos: DefinicionUbicada[], skills: Map<string, DatosSkill>): string[] {
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		// Las skills que enseña un maestro (ALDD-2 de `specs/archivo/32-aldeas-npc-y-comercio.md`): de cualquier tipo, pero existentes.
		if (definicion.tipo === Tipo.ACTOR) {
			(definicion.maestro?.skills ?? []).forEach(({ id }, i) => {
				if (!skills.has(id)) errores.push(`${ ruta }: ${ definicion.id }: maestro.skills.${ i }.id: no existe la skill: ${ id }`);
			});
		}
		// Y con las que empieza (SEC-1 de `specs/archivo/66-seguidores.md`).
		if (definicion.tipo === Tipo.ACTOR) {
			Object.keys(definicion.skillsIniciales ?? {}).filter((id) => !skills.has(id)).forEach((id) => {
				errores.push(`${ ruta }: ${ definicion.id }: skillsIniciales.${ id }: no existe la skill: ${ id }`);
			});
		}
		if (definicion.tipo !== Tipo.ITEM) return;
		// La que enseña un manual (LIBR-1 de `specs/archivo/60-materiales-y-equipo.md`), lo mismo.
		const ensenada = definicion.lecturaComp?.skill?.id;
		if (ensenada !== undefined && !skills.has(ensenada)) {
			errores.push(`${ ruta }: ${ definicion.id }: lecturaComp.skill.id: no existe la skill: ${ ensenada }`);
		}
		const revisar = (campo: string, id: string | undefined, esperado: AplicaDeSkill): void => {
			if (id === undefined) return;
			const skill = skills.get(id);
			if (!skill) {
				errores.push(`${ ruta }: ${ definicion.id }: ${ campo }: no existe la skill: ${ id }`);
			} else if (skill.aplica !== esperado) {
				errores.push(`${ ruta }: ${ definicion.id }: ${ campo }: ${ id } no es una skill de ${ esperado } (es de ${ skill.aplica })`);
			}
		};
		revisar('armaComp.skill', definicion.armaComp?.skill, 'ataque');
		revisar('armaduraComp.skill', definicion.armaduraComp?.skill, 'equipo');
	});
	return errores;
}

/** El `faccion` de cada actor tiene que ser una facción de `facciones.json`. */
function faccionesInexistentes(validos: DefinicionUbicada[], facciones: Set<string>): string[] {
	return validos
		.filter(({ definicion }) => definicion.tipo === Tipo.ACTOR && definicion.faccion !== undefined && !facciones.has(definicion.faccion))
		.map(({ definicion, ruta }) => `${ ruta }: ${ definicion.id }: faccion: no es una facción existente: ${ (definicion as { faccion: string }).faccion }`);
}

/** Los efectos que aplica o quita un item al usarse (`usoComp`) tienen que ser de `efectos.json`. */
function efectosDeUsoInexistentes(validos: DefinicionUbicada[], efectos: Set<string>): string[] {
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		if (definicion.tipo !== Tipo.ITEM || !definicion.usoComp) return;
		(['efectos', 'quitaEfectos'] as const).forEach((campo) => {
			(definicion.usoComp[campo] ?? []).forEach((id, i) => {
				if (!efectos.has(id)) {
					errores.push(`${ ruta }: ${ definicion.id }: usoComp.${ campo }.${ i }: no existe el efecto: ${ id }`);
				}
			});
		});
	});
	return errores;
}

/**
 * El `usoComp.convierte` de un item (PCE-4 de `specs/archivo/50-partes-del-cuerpo.md`): los dos efectos tienen que ser de `efectos.json`, y los dos
 * de una parte o ninguno.
 */
function conversionesInvalidas(validos: DefinicionUbicada[], efectos: Map<string, DatosEfecto>): string[] {
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		if (definicion.tipo !== Tipo.ITEM || !definicion.usoComp?.convierte) return;
		const { de, a } = definicion.usoComp.convierte;
		const campo = `${ ruta }: ${ definicion.id }: usoComp.convierte`;
		Object.entries({ de, a }).filter(([, id]) => !efectos.has(id)).forEach(([lado, id]) => errores.push(`${ campo }.${ lado }: no existe el efecto: ${ id }`));
		if (efectos.has(de) && efectos.has(a) && !efectos.get(de).porParte !== !efectos.get(a).porParte) {
			errores.push(`${ campo }: ${ de } y ${ a } tienen que ser los dos de una parte (porParte) o ninguno`);
		}
	});
	return errores;
}

/**
 * Los efectos de cada `alGolpear` (HERD-2 de `specs/archivo/19-heridas-y-enfermedades.md`: el del arma, su disparo, el arrojado y el
 * ataque natural) tienen que ser de `efectos.json`.
 */
function efectosAlGolpearInexistentes(validos: DefinicionUbicada[], efectos: Set<string>): string[] {
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		const lugares: [string, DatosAlGolpear | undefined][] = [];
		if (definicion.tipo === Tipo.ITEM) {
			lugares.push(
				['armaComp.alGolpear', definicion.armaComp?.alGolpear],
				['armaComp.disparo.alGolpear', definicion.armaComp?.disparo?.alGolpear],
				['arrojadizoComp.alGolpear', definicion.arrojadizoComp?.alGolpear]
			);
		} else if (definicion.tipo === Tipo.ACTOR) {
			lugares.push(['combateComp.alGolpear', definicion.combateComp?.alGolpear]);
		}
		lugares.forEach(([campo, entradas]) => {
			(entradas ?? []).forEach(({ efectos: ids }, i) => ids.forEach((id, j) => {
				if (!efectos.has(id)) {
					errores.push(`${ ruta }: ${ definicion.id }: ${ campo }.${ i }.efectos.${ j }: no existe el efecto: ${ id }`);
				}
			}));
		});
	});
	return errores;
}

/**
 * Los efectos del `paso` y del `peligro` de un terreno (TRA-1 y PELT-1 de `specs/archivo/36-transitabilidad-por-actor.md`): las condiciones
 * de efecto y el efecto del peligro tienen que ser de `efectos.json`.
 */
function efectosDelTerrenoInexistentes(validos: DefinicionUbicada[], efectos: Set<string>): string[] {
	const errores: string[] = [];
	const revisarCondiciones = (ruta: string, id: string, campo: string, condiciones: readonly DatosCondicion[] | undefined): void => {
		(condiciones ?? []).forEach((condicion, i) => {
			if ('efecto' in condicion && !efectos.has(condicion.efecto)) {
				errores.push(`${ ruta }: ${ id }: ${ campo }.${ i }.efecto: no existe el efecto: ${ condicion.efecto }`);
			}
		});
	};
	validos.forEach(({ definicion, ruta }) => {
		// La cama de una posada y lo que da quien la alquila (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`).
		if (definicion.tipo === Tipo.FEATURE && definicion.cama?.pide !== undefined && !efectos.has(definicion.cama.pide)) {
			errores.push(`${ ruta }: ${ definicion.id }: cama.pide: no existe el efecto: ${ definicion.cama.pide }`);
		}
		if (definicion.tipo === Tipo.ACTOR && definicion.posada && !efectos.has(definicion.posada.efecto)) {
			errores.push(`${ ruta }: ${ definicion.id }: posada.efecto: no existe el efecto: ${ definicion.posada.efecto }`);
		}
		if (definicion.tipo === Tipo.FEATURE && definicion.peligro && !efectos.has(definicion.peligro.efecto)) {
			errores.push(`${ ruta }: ${ definicion.id }: peligro.efecto: no existe el efecto: ${ definicion.peligro.efecto }`);
		}
		if (definicion.tipo !== Tipo.TERRENO) return;
		revisarCondiciones(ruta, definicion.id, 'paso.con', definicion.paso?.con);
		const { peligro } = definicion;
		const peligros = Array.isArray(peligro) ? peligro.map((uno, i) => [`peligro.${ i }`, uno] as const) : [['peligro', peligro] as const];
		peligros.forEach(([campo, uno]) => {
			if (!uno) return;
			if (!efectos.has(uno.efecto)) errores.push(`${ ruta }: ${ definicion.id }: ${ campo }.efecto: no existe el efecto: ${ uno.efecto }`);
			revisarCondiciones(ruta, definicion.id, `${ campo }.salvo`, uno.salvo);
		});
	});
	return errores;
}

/**
 * Los efectos que concede un item puesto (`concede` de `armaComp` y `armaduraComp`, MAGI-2 de `specs/archivo/38-contenido-magico.md`) tienen
 * que ser de `efectos.json`, no perjudiciales y sin `modificadores` ni `periodico`: lo que cambia stats va en los `modificadores`
 * del item, y así no se acumula con el mismo efecto de un hechizo.
 */
function efectosConcedidosInvalidos(validos: DefinicionUbicada[], efectos: Map<string, DatosEfecto>): string[] {
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		if (definicion.tipo !== Tipo.ITEM) return;
		const campo = definicion.armaComp ? 'armaComp.concede' : 'armaduraComp.concede';
		(definicion.armaComp?.concede ?? definicion.armaduraComp?.concede ?? []).forEach((id, i) => {
			const problema = problemaDelEfectoConcedido(id, efectos.get(id));
			if (problema) errores.push(`${ ruta }: ${ definicion.id }: ${ campo }.${ i }: ${ problema }`);
		});
	});
	return errores;
}

/** Por qué no se puede conceder el efecto (ver `efectosConcedidosInvalidos`), o `undefined`. */
function problemaDelEfectoConcedido(id: string, efecto: DatosEfecto | undefined): string | undefined {
	if (!efecto) return `no existe el efecto: ${ id }`;
	if (efecto.perjudicial) return `no se concede un efecto perjudicial: ${ id }`;
	if (efecto.modificadores?.length) return `no se concede un efecto con modificadores (van en los del item): ${ id }`;
	if (efecto.periodico) return `no se concede un efecto periódico: ${ id }`;
	return undefined;
}

/**
 * Una unión que ninguna opción aceptó (un item de `inventarioComp.inicial`, que es un id o `{ id, cantidad }`) da un
 * solo problema genérico ("Entrada inválida"). Si una opción tenía el tipo correcto (un objeto), sus problemas dicen
 * mejor qué está mal: se devuelven esos, con la ruta completa (`inventarioComp.inicial.0.cantidad`).
 */
function problemasConcretos(problema: z.core.$ZodIssue): z.core.$ZodIssue[] {
	if (problema.code !== 'invalid_union') return [problema];
	const opciones: z.core.$ZodIssue[][] = problema.errors;
	const delTipoCorrecto = opciones.find((problemas) => (
		problemas.length > 0 && !problemas.some((otro) => otro.code === 'invalid_type' && otro.path.length === 0)
	));
	if (!delTipoCorrecto) return [problema];
	return delTipoCorrecto.flatMap((otro) => problemasConcretos({ ...otro, path: [...problema.path, ...otro.path] }));
}

/** El tipo de datos de un archivo: su nombre (`actores.json`) o el de su carpeta (`actores/goblins.json`). */
function tipoDeRuta(ruta: string): string {
	return ruta.split('/')[0].replace(/.json$/, '');
}

function nombreDeTipo(tipo: Tipo): string {
	return Object.keys(TIPOS_DE_DATOS).find((nombre) => TIPOS_DE_DATOS[nombre].tipo === tipo);
}

function etiquetaDe(crudo: unknown, posicion: number): string {
	const id = (crudo as { id?: unknown })?.id;
	return typeof id === 'string' ? id : `posición ${ posicion }`;
}

/** Un error por id repetido, con los archivos donde aparece. Una definición sin id no cuenta. */
function idsRepetidos(ubicados: DatoUbicado[]): string[] {
	const rutasPorId = new Map<string, string[]>();
	ubicados
		.filter(({ crudo }) => typeof (crudo as { id?: unknown })?.id === 'string')
		.forEach(({ etiqueta, ruta }) => rutasPorId.set(etiqueta, [...(rutasPorId.get(etiqueta) ?? []), ruta]));
	return [...rutasPorId]
		.filter(([, rutas]) => rutas.length > 1)
		.map(([id, rutas]) => `${ id }: id repetido (en ${ rutas.join(', ') })`);
}

/**
 * Las referencias se validan en una segunda pasada, con todos los ids conocidos: el orden de las definiciones y de
 * los archivos no importa. Una referencia a una definición que existe pero es inválida no se informa: ya tiene su
 * propio error.
 */
function referenciasInvalidas(ubicados: DatoUbicado[], validos: DefinicionUbicada[], abstractas: Set<string>): string[] {
	const idsExistentes = new Set(ubicados.map(({ etiqueta }) => etiqueta));
	const porId = new Map(validos.map(({ definicion }) => [definicion.id, definicion]));
	const errores: string[] = [];

	/**
	 * Valida que `referido` (el valor de `campo`, si está) sea el id de una definición existente, no abstracta y del
	 * tipo esperado. Devuelve la definición referida si es válida hasta ahí, para que quien llama haga sus propias
	 * comprobaciones.
	 */
	const validarReferencia = (definicion: Definicion, ruta: string, campo: string, referido: unknown, tipoEsperado: Tipo): Definicion | null => {
		if (typeof referido !== 'string') return null;
		const error = (detalle: string): void => {
			errores.push(`${ ruta }: ${ definicion.id }: ${ campo }: ${ detalle }`);
		};
		const destino = porId.get(referido);
		if (!idsExistentes.has(referido)) {
			error(`no es una entidad existente: ${ referido }`);
		} else if (abstractas.has(referido)) {
			error(`${ referido } es abstracta: solo sirve para heredar de ella`);
		} else if (!destino) {
			// Existe pero no pasó la validación: ya tiene su propio error.
		} else if (destino.tipo !== tipoEsperado) {
			error(`${ referido } no es un ${ nombreSingular(tipoEsperado) } (es ${ destino.tipo })`);
		} else {
			return destino;
		}
		return null;
	};

	validos.forEach(({ definicion, ruta }) => {
		if (definicion.tipo === Tipo.ACTOR) {
			(definicion.inventarioComp?.inicial ?? []).forEach((inicial, i) => {
				const { id, cantidad } = typeof inicial === 'string' ? { id: inicial, cantidad: 1 } : inicial;
				const item = validarReferencia(definicion, ruta, 'inventarioComp.inicial', id, Tipo.ITEM);
				if (item?.tipo === Tipo.ITEM && cantidad > 1 && !item.apilable) {
					errores.push(`${ ruta }: ${ definicion.id }: inventarioComp.inicial.${ i }.cantidad: ${ id } no es apilable: no puede haber más de 1`);
				}
			});
			errores.push(...equipoInicialInvalido(definicion, ruta, (id) => validarReferencia(definicion, ruta, 'inventarioComp.equipoInicial', id, Tipo.ITEM)));
			// El cadáver (FAUD-2 de `specs/archivo/18-fauna-y-caza.md`): un item que no se apila, como cada cuerpo.
			const cadaver = validarReferencia(definicion, ruta, 'cadaver', definicion.cadaver, Tipo.ITEM);
			if (cadaver?.tipo === Tipo.ITEM && cadaver.apilable) {
				errores.push(`${ ruta }: ${ definicion.id }: cadaver: ${ cadaver.id } es apilable: cada cadáver es un item`);
			}
			// Las monturas que vende (MOND-3 de `specs/archivo/43-monturas-y-carros.md`): actores que se montan.
			(definicion.comercio?.monturas ?? []).forEach((id, i) => {
				const montura = validarReferencia(definicion, ruta, `comercio.monturas.${ i }`, id, Tipo.ACTOR);
				if (montura?.tipo === Tipo.ACTOR && !montura.montura) {
					errores.push(`${ ruta }: ${ definicion.id }: comercio.monturas.${ i }: ${ id } no es una montura (le falta montura)`);
				}
			});
			// El ganado (`specs/archivo/68-domar-y-criar.md`): el que se vende, lo que come y lo que da.
			(definicion.comercio?.ganado ?? []).forEach((id, i) => {
				const animal = validarReferencia(definicion, ruta, `comercio.ganado.${ i }`, id, Tipo.ACTOR);
				if (animal?.tipo === Tipo.ACTOR && !animal.ganado) {
					errores.push(`${ ruta }: ${ definicion.id }: comercio.ganado.${ i }: ${ id } no es ganado (le falta ganado)`);
				}
			});
			(definicion.domable?.come ?? []).forEach((id, i) => validarReferencia(definicion, ruta, `domable.come.${ i }`, id, Tipo.ITEM));
			Object.keys(definicion.ganado?.forraje ?? {}).forEach((id) => validarReferencia(definicion, ruta, 'ganado.forraje', id, Tipo.ITEM));
			validarReferencia(definicion, ruta, 'ganado.cria.cadaver', definicion.ganado?.cria.cadaver, Tipo.ITEM);
			validarReferencia(definicion, ruta, 'produce.da', definicion.produce?.da, Tipo.ITEM);
			validarReferencia(definicion, ruta, 'produce.usa', definicion.produce?.usa, Tipo.ITEM);
		}
		if (definicion.tipo === Tipo.ITEM) {
			validarReferencia(definicion, ruta, 'luzComp.recarga', definicion.luzComp?.recarga, Tipo.ITEM);
			(definicion.armaComp?.disparo?.municion ?? []).forEach((id, i) => {
				const campo = `armaComp.disparo.municion.${ i }`;
				const municion = validarReferencia(definicion, ruta, campo, id, Tipo.ITEM);
				if (municion?.tipo === Tipo.ITEM && !municion.apilable) {
					errores.push(`${ ruta }: ${ definicion.id }: ${ campo }: ${ id } no es apilable: la munición se gasta de a una unidad`);
				}
			});
		}
		if (definicion.tipo === Tipo.ITEM) {
			// HRV-3 y AGR-3 de `specs/archivo/55-agricultura-y-conservacion.md`: lo que deja al gastarlo y el brote que siembra.
			validarReferencia(definicion, ruta, 'usoComp.deja', definicion.usoComp?.deja, Tipo.ITEM);
			const brote = validarReferencia(definicion, ruta, 'semillaComp.cultivo', definicion.semillaComp?.cultivo, Tipo.FEATURE);
			if (brote?.tipo === Tipo.FEATURE && !brote.crece) {
				errores.push(`${ ruta }: ${ definicion.id }: semillaComp.cultivo: ${ brote.id } no es un cultivo (le falta crece)`);
			}
		}
		if (definicion.tipo === Tipo.ITEM) {
			// PSC-3 de `specs/archivo/67-pesca-y-botes.md`: la carnada que sirve para un solo pez.
			validarReferencia(definicion, ruta, 'cebo.para', definicion.cebo?.para, Tipo.ITEM);
		}
		if (definicion.tipo === Tipo.TERRENO || definicion.tipo === Tipo.FEATURE || definicion.tipo === Tipo.ITEM) {
			errores.push(...recoleccionInvalida(definicion, ruta, validarReferencia));
		}
		if (definicion.tipo === Tipo.FEATURE) {
			// TRP-1 de `specs/archivo/56-refugio-y-base.md`: el lazo atrapa a un actor que deja un cadáver, queda disparado y se rearma.
			const presa = validarReferencia(definicion, ruta, 'lazo.presa', definicion.lazo?.presa, Tipo.ACTOR);
			if (presa?.tipo === Tipo.ACTOR && !presa.cadaver) {
				errores.push(`${ ruta }: ${ definicion.id }: lazo.presa: ${ presa.id } no deja un cadáver (le falta cadaver)`);
			}
			const disparado = validarReferencia(definicion, ruta, 'lazo.queda', definicion.lazo?.queda, Tipo.FEATURE);
			if (disparado?.tipo === Tipo.FEATURE && !disparado.rearma) {
				errores.push(`${ ruta }: ${ definicion.id }: lazo.queda: ${ disparado.id } no se rearma (le falta rearma)`);
			}
			validarReferencia(definicion, ruta, 'rearma', definicion.rearma, Tipo.FEATURE);
		}
		if (definicion.tipo === Tipo.FEATURE && definicion.mecanismo) {
			// BARD-4 de `specs/archivo/20-cerraduras-y-barreras.md`.
			definicion.mecanismo.alterna.forEach(({ de, a }, i) => {
				validarReferencia(definicion, ruta, `mecanismo.alterna.${ i }.de`, de, Tipo.TERRENO);
				validarReferencia(definicion, ruta, `mecanismo.alterna.${ i }.a`, a, Tipo.TERRENO);
			});
			validarReferencia(definicion, ruta, 'mecanismo.queda', definicion.mecanismo.queda, Tipo.FEATURE);
		}
		if (definicion.tipo === Tipo.FEATURE) {
			// RNR-1 de `specs/archivo/53-renovacion-del-mundo.md`: vuelve a crecer en otra feature.
			validarReferencia(definicion, ruta, 'rebrota.a', definicion.rebrota?.a, Tipo.FEATURE);
			// AGR-2 de `specs/archivo/55-agricultura-y-conservacion.md`: la etapa que sigue.
			validarReferencia(definicion, ruta, 'crece.a', definicion.crece?.a, Tipo.FEATURE);
			// LPA-2 de `specs/archivo/62-locaciones-por-nivel.md`: el taller que reemplaza.
			validarReferencia(definicion, ruta, 'taller.como', definicion.taller?.como, Tipo.FEATURE);
		}
		if (definicion.tipo === Tipo.FEATURE && definicion.cerradura) {
			errores.push(...cerraduraDeContenedorInvalida(definicion, ruta, validarReferencia));
		}
		if (definicion.tipo !== Tipo.TERRENO) return;
		errores.push(...barrerasInvalidas(definicion, ruta, validarReferencia));
		const piso =validarReferencia(definicion, ruta, 'pisoEquivalente', definicion.pisoEquivalente, Tipo.TERRENO);
		if (piso && !piso.flags?.includes('PISO')) {
			errores.push(`${ ruta }: ${ definicion.id }: pisoEquivalente: ${ piso.id } no es un piso (le falta el flag PISO)`);
		}
		validarReferencia(definicion, ruta, 'abrir', definicion.abrir, Tipo.TERRENO);
		// TEC-1 de `specs/archivo/56-refugio-y-base.md`: el piso techado.
		const techado = validarReferencia(definicion, ruta, 'alTechar', definicion.alTechar, Tipo.TERRENO);
		if (techado && !techado.flags?.includes('TECHADO')) {
			errores.push(`${ ruta }: ${ definicion.id }: alTechar: ${ techado.id } no tiene techo (le falta el flag TECHADO)`);
		}
		validarReferencia(definicion, ruta, 'cerrar', definicion.cerrar, Tipo.TERRENO);
		validarReferencia(definicion, ruta, 'inflamable.alQuemarse', definicion.inflamable?.alQuemarse, Tipo.TERRENO);
		// RNI-1 de `specs/archivo/53-renovacion-del-mundo.md`: el invierno lo cambia por otro terreno.
		validarReferencia(definicion, ruta, 'enInvierno', definicion.enInvierno, Tipo.TERRENO);
		validarReferencia(definicion, ruta, 'alHelarse', definicion.alHelarse, Tipo.TERRENO);
	});
	return errores;
}

type ValidarReferencia = (definicion: Definicion, ruta: string, campo: string, referido: unknown, tipoEsperado: Tipo) => Definicion | null;

/**
 * La cerradura de un cofre (CTD-2 de `specs/archivo/24-contenedores.md`): la llave, si tiene, es un item, y `queda` y `rota` son
 * contenedores sin cerradura (el cofre que queda abierto).
 */
function cerraduraDeContenedorInvalida(feature: DefinicionFeature, ruta: string, validarReferencia: ValidarReferencia): string[] {
	const errores: string[] = [];
	const { cerradura } = feature;
	validarReferencia(feature, ruta, 'cerradura.llave', cerradura.llave, Tipo.ITEM);
	(['queda', 'rota'] as const).forEach((campo) => {
		const queda = validarReferencia(feature, ruta, `cerradura.${ campo }`, cerradura[campo], Tipo.FEATURE);
		if (queda?.tipo === Tipo.FEATURE && (!queda.contenedor || queda.cerradura)) {
			errores.push(`${ ruta }: ${ feature.id }: cerradura.${ campo }: ${ queda.id } no es un contenedor sin cerradura`);
		}
	});
	return errores;
}

/**
 * Las barreras de un terreno (BARD-4 de `specs/archivo/20-cerraduras-y-barreras.md`): la llave es un item; la cerradura queda en una puerta
 * que se abre (con `abrir`) y, rota, en un terreno; `cerrarConLlave` lleva a un terreno con cerradura; la tranca y
 * `romper` quedan en terrenos.
 */
function barrerasInvalidas(terreno: DefinicionTerreno, ruta: string, validarReferencia: ValidarReferencia): string[] {
	const errores: string[] = [];
	const { cerradura } = terreno;
	if (cerradura) {
		validarReferencia(terreno, ruta, 'cerradura.llave', cerradura.llave, Tipo.ITEM);
		const queda = validarReferencia(terreno, ruta, 'cerradura.queda', cerradura.queda, Tipo.TERRENO);
		if (queda?.tipo === Tipo.TERRENO && !queda.abrir) {
			errores.push(`${ ruta }: ${ terreno.id }: cerradura.queda: ${ queda.id } no es una puerta cerrada (le falta abrir)`);
		}
		validarReferencia(terreno, ruta, 'cerradura.rota', cerradura.rota, Tipo.TERRENO);
	}
	const conLlave = validarReferencia(terreno, ruta, 'cerrarConLlave', terreno.cerrarConLlave, Tipo.TERRENO);
	if (conLlave?.tipo === Tipo.TERRENO && !conLlave.cerradura) {
		errores.push(`${ ruta }: ${ terreno.id }: cerrarConLlave: ${ conLlave.id } no tiene cerradura`);
	}
	validarReferencia(terreno, ruta, 'tranca.queda', terreno.tranca?.queda, Tipo.TERRENO);
	validarReferencia(terreno, ruta, 'tranca.devuelve', terreno.tranca?.devuelve, Tipo.ITEM);
	validarReferencia(terreno, ruta, 'romper.queda', terreno.romper?.queda, Tipo.TERRENO);
	return errores;
}

/**
 * El recurso de un terreno, una feature o un item (RECD-3 de `specs/archivo/17-herramientas-y-recoleccion.md`, FAUD-3 de
 * `specs/archivo/18-fauna-y-caza.md`): lo que da son items (apilables si pueden salir más de uno) y `queda` es del mismo tipo que el
 * recurso. Un terreno sin `queda` queda en su `pisoEquivalente`, así que tiene que tenerlo; un item no tiene `queda`
 * (lo prohíbe el esquema: desaparece).
 */
function recoleccionInvalida(definicion: DefinicionTerreno | DefinicionFeature | DefinicionItem, ruta: string, validarReferencia: ValidarReferencia): string[] {
	// Con una lista, el campo dice cuál (`recoleccion.1.queda`).
	const enLista = Array.isArray(definicion.recoleccion);
	const errores: string[] = [];
	errores.push(...recoleccionesDe(definicion).flatMap((recoleccion, i) => {
		const campo = enLista ? `recoleccion.${ i }` : 'recoleccion';
		// HIE-2 de `specs/archivo/67-pesca-y-botes.md`: el terreno sigue como estaba, con una feature encima.
		validarReferencia(definicion, ruta, `${ campo }.pone`, recoleccion.pone, Tipo.FEATURE);
		if (recoleccion.pone !== undefined && definicion.tipo === Tipo.FEATURE) {
			errores.push(`${ ruta }: ${ definicion.id }: ${ campo }.pone: solo un terreno pone una feature`);
		}
		return transformacionInvalida(definicion, campo, recoleccion, ruta, validarReferencia);
	}));
	// Lo que se desarma (COND-2 de `specs/archivo/23-construccion-y-muebles.md`) sigue las mismas reglas.
	if (definicion.tipo !== Tipo.ITEM) {
		errores.push(...transformacionInvalida(definicion, 'desarmar', definicion.desarmar, ruta, validarReferencia));
	}
	return errores;
}

/** Lo que da y en qué queda una recolección o un desarmado (`campo`): ver `recoleccionInvalida`. */
function transformacionInvalida(
	definicion: DefinicionTerreno | DefinicionFeature | DefinicionItem,
	campo: string,
	datos: { da: { id: string; cantidad?: number | { min: number; max: number } }[]; queda?: string; pone?: string } | undefined,
	ruta: string,
	validarReferencia: ValidarReferencia
): string[] {
	if (!datos) return [];
	const errores: string[] = [];
	datos.da.forEach(({ id, cantidad }, i) => {
		const item = validarReferencia(definicion, ruta, `${ campo }.da.${ i }.id`, id, Tipo.ITEM);
		const maximo = typeof cantidad === 'object' ? cantidad.max : cantidad ?? 1;
		if (item?.tipo === Tipo.ITEM && maximo > 1 && !item.apilable) {
			errores.push(`${ ruta }: ${ definicion.id }: ${ campo }.da.${ i }.cantidad: ${ id } no es apilable: no puede salir más de 1`);
		}
	});
	validarReferencia(definicion, ruta, `${ campo }.queda`, datos.queda, definicion.tipo);
	if (definicion.tipo === Tipo.TERRENO && datos.queda === undefined && datos.pone === undefined && !definicion.pisoEquivalente) {
		errores.push(`${ ruta }: ${ definicion.id }: ${ campo }.queda: falta: sin pisoEquivalente, hay que decir en qué terreno queda`);
	}
	return errores;
}

/**
 * Los items de `inventarioComp.equipoInicial` tienen que ser equipables (`referido` valida que sean items existentes)
 * y no pueden ocupar la misma ranura, contando las dos manos de un arma a dos manos.
 */
function equipoInicialInvalido(actor: DefinicionActor, ruta: string, referido: (id: string) => Definicion | null): string[] {
	const errores: string[] = [];
	const ocupadas = new Map<Ranura, string>();
	(actor.inventarioComp?.equipoInicial ?? []).forEach((id) => {
		const item = referido(id);
		if (item?.tipo !== Tipo.ITEM) return;
		const ranuras = ranurasDeLosDatos(item);
		if (ranuras.length === 0) {
			errores.push(`${ ruta }: ${ actor.id }: inventarioComp.equipoInicial: ${ id } no se puede equipar (no tiene armaComp ni armaduraComp)`);
		}
		ranuras.forEach((ranura) => {
			const otro = ocupadas.get(ranura);
			if (otro) {
				errores.push(`${ ruta }: ${ actor.id }: inventarioComp.equipoInicial: ${ id } y ${ otro } ocupan la misma ranura (${ ranura })`);
			}
			ocupadas.set(ranura, id);
		});
	});
	return errores;
}

function nombreSingular(tipo: Tipo): string {
	const nombres: Partial<Record<Tipo, string>> = { [Tipo.TERRENO]: 'terreno', [Tipo.FEATURE]: 'feature', [Tipo.ACTOR]: 'actor', [Tipo.ITEM]: 'item' };
	return nombres[tipo] ?? tipo;
}

function avisarEstadosInexistentes(definiciones: Definicion[]): void {
	const inexistentes = new Set<string>();
	definiciones.forEach((definicion) => {
		if (definicion.tipo !== Tipo.ACTOR || !definicion.aiComp) return;
		const { idle, combat, searching } = definicion.aiComp;
		[idle, combat, searching]
			.filter((estado) => !existeEstado(estado))
			.forEach((estado) => inexistentes.add(estado));
	});
	inexistentes.forEach((estado) => {
		console.warn(`El estado de IA "${ estado }" no existe; las entidades que lo usan usarán su estado idle.`);
	});
}
