import { existeEstado } from '../entidades/AI-states/estados';
import Entidad from '../entidades/Entidad';
import { Tipo } from '../entidades/Tipos';
import { Definicion, esquemaActor, esquemaDefinicion, esquemaFeature, esquemaTerreno } from './esquemas/definiciones';
import { esquemaAbstracta } from './esquemas/plantillas';
import { z } from './esquemas/zod';
import { resolverHerencia } from './herencia';
import type { ArchivoDeDatos } from './index';

/**
 * Los tipos de datos, con el tipo de definición y el esquema de cada uno. Las definiciones de un tipo van en
 * `src/datos/<nombre>.json` (por ejemplo, `actores.json`) o en archivos de la carpeta `src/datos/<nombre>/`, o en los
 * dos a la vez: así un archivo que crece demasiado se puede partir sin tocar el código.
 */
export const TIPOS_DE_DATOS: Record<string, { tipo: Tipo, esquema: z.ZodObject }> = {
	terrenos: { tipo: Tipo.TERRENO, esquema: esquemaTerreno },
	features: { tipo: Tipo.FEATURE, esquema: esquemaFeature },
	actores: { tipo: Tipo.ACTOR, esquema: esquemaActor },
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
};

/**
 * Valida los datos crudos de las definiciones (los archivos de `src/datos/`, tal como vienen del JSON) y los
 * convierte en entidades listas para usar como definiciones.
 * - Primero resuelve la herencia (`copiaDe`, ver `herencia.ts`), en cualquier orden y entre archivos.
 * - Valida cada definición resuelta con su esquema (`esquemas/definiciones.ts`), que el tipo coincida con el del
 *   archivo (ver `TIPOS_DE_DATOS`), que los ids no se repitan entre todos los archivos y las referencias entre definiciones
 *   (`pisoEquivalente` tiene que ser un terreno existente, no abstracto, con el flag `PISO`).
 * - Las definiciones abstractas (`abstracto: true`) pueden estar incompletas: se validan con el esquema parcial de
 *   su tipo y no quedan entre las definiciones.
 * - Si hay errores, lanza uno solo que los lista todos, cada uno con el archivo, el id de la definición y la ruta
 *   del campo (`actores.json: goblin: statsComp.base.STR: ...`).
 * - Convierte `flags` en `Set`.
 * - Avisa una sola vez por cada estado de IA inexistente; esas entidades usan su estado `idle` en su lugar.
 */
export function cargarDefiniciones(archivos: ArchivoDeDatos[]): DefinicionesCargadas {
	const errores: string[] = [];
	const ubicados: DatoUbicado[] = [];

	archivos.forEach(({ ruta, datos }) => {
		const nombre = tipoDeRuta(ruta);
		if (!(nombre in TIPOS_DE_DATOS)) {
			const esperados = Object.keys(TIPOS_DE_DATOS).map((tipo) => `${ tipo }.json`).join(', ');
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
			resultado.error.issues.forEach((problema) => {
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

	if (errores.length) {
		throw new Error(`Datos de entidades inválidos (${ errores.length } errores):\n${ errores.map((error) => `- ${ error }`).join('\n') }`);
	}

	const definiciones = validos.map(({ definicion }) => definicion);
	avisarEstadosInexistentes(definiciones);
	return {
		// La definición tiene los datos de `aiComp`: `EntidadFactory.crearEntidad` los convierte en un `AIComp`.
		definiciones: definiciones.map((definicion) => ({ ...definicion, flags: new Set(definicion.flags ?? []) }) as unknown as Entidad),
		abstractas,
	};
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

	validos.forEach(({ definicion, ruta }) => {
		if (definicion.tipo !== Tipo.TERRENO || definicion.pisoEquivalente === undefined) return;
		const referido = definicion.pisoEquivalente;
		const error = (detalle: string): void => {
			errores.push(`${ ruta }: ${ definicion.id }: pisoEquivalente: ${ detalle }`);
		};
		const piso = porId.get(referido);
		if (!idsExistentes.has(referido)) {
			error(`no es una entidad existente: ${ referido }`);
		} else if (abstractas.has(referido)) {
			error(`${ referido } es abstracta: solo sirve para heredar de ella`);
		} else if (!piso) {
			// Existe pero no pasó la validación: ya tiene su propio error.
		} else if (piso.tipo !== Tipo.TERRENO) {
			error(`${ referido } no es un terreno (es ${ piso.tipo })`);
		} else if (!piso.flags?.includes('PISO')) {
			error(`${ referido } no es un piso (le falta el flag PISO)`);
		}
	});
	return errores;
}

function avisarEstadosInexistentes(definiciones: Definicion[]): void {
	const inexistentes = new Set<string>();
	definiciones.forEach((definicion) => {
		if (definicion.tipo !== Tipo.ACTOR || !definicion.aiComp) return;
		Object.values(definicion.aiComp)
			.filter((estado) => !existeEstado(estado))
			.forEach((estado) => inexistentes.add(estado));
	});
	inexistentes.forEach((estado) => {
		console.warn(`El estado de IA "${ estado }" no existe; las entidades que lo usan usarán su estado idle.`);
	});
}
