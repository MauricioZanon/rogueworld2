import { existeEstado } from '../entidades/AI-states/estados';
import Entidad from '../entidades/Entidad';
import { Ranura } from '../entidades/ranuras';
import { Tipo } from '../entidades/Tipos';
import {
	Definicion, DefinicionActor, DefinicionItem, esquemaActor, esquemaDefinicion, esquemaFeature, esquemaItem, esquemaTerreno
} from './esquemas/definiciones';
import { esquemaAbstracta } from './esquemas/plantillas';
import { z } from './esquemas/zod';
import { cargarEfectos, TIPO_EFECTOS } from './cargarEfectos';
import { cargarFacciones, TIPO_FACCIONES } from './cargarFacciones';
import { cargarSkills, TIPO_SKILLS } from './cargarSkills';
import { DatosEfecto } from './esquemas/efectos';
import { DatosFaccion } from './esquemas/facciones';
import { AplicaDeSkill, DatosSkill } from './esquemas/skills';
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
};

/**
 * Valida los datos crudos de las definiciones (los archivos de `src/datos/`, tal como vienen del JSON) y los
 * convierte en entidades listas para usar como definiciones.
 * - Primero resuelve la herencia (`copiaDe`, ver `herencia.ts`), en cualquier orden y entre archivos.
 * - Valida cada definición resuelta con su esquema (`esquemas/definiciones.ts`), que el tipo coincida con el del
 *   archivo (ver `TIPOS_DE_DATOS`), que los ids no se repitan entre todos los archivos y las referencias entre definiciones
 *   (`pisoEquivalente` tiene que ser un terreno existente, no abstracto, con el flag `PISO`; `abrir` y `cerrar`,
 *   terrenos existentes y no abstractos; los de `inventarioComp.inicial`, items, y apilables si la cantidad es mayor
 *   que 1; los de `armaComp.disparo.municion`, items apilables).
 * - Las definiciones abstractas (`abstracto: true`) pueden estar incompletas: se validan con el esquema parcial de
 *   su tipo y no quedan entre las definiciones.
 * - Si hay errores, lanza uno solo que los lista todos, cada uno con el archivo, el id de la definición y la ruta
 *   del campo (`actores.json: goblin: statsComp.base.STR: ...`).
 * - Los archivos de facciones (`facciones.json`) no son definiciones: los valida `cargarFacciones`, y el `faccion` de
 *   cada actor tiene que ser una de ellas. Los de efectos (`efectos.json`) tampoco: los valida `cargarEfectos`, y los
 *   de `usoComp.efectos` y `usoComp.quitaEfectos` de cada item tienen que ser de ellos. Los de skills (`skills.json`)
 *   tampoco: los valida `cargarSkills`, y la `skill` de cada arma tiene que ser una de ataque, y la de cada armadura,
 *   una de equipo.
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
	errores.push(...erroresDeFacciones, ...erroresDeEfectos, ...erroresDeSkills);

	const esDeDefiniciones = (archivo: ArchivoDeDatos): boolean => !esDeFacciones(archivo) && !esDeEfectos(archivo) && !esDeSkills(archivo);
	archivos.filter(esDeDefiniciones).forEach(({ ruta, datos }) => {
		const nombre = tipoDeRuta(ruta);
		if (!(nombre in TIPOS_DE_DATOS)) {
			const esperados = [...Object.keys(TIPOS_DE_DATOS), TIPO_FACCIONES, TIPO_EFECTOS, TIPO_SKILLS].map((tipo) => `${ tipo }.json`).join(', ');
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
	errores.push(...skillsDeEquipoInvalidas(validos, new Map(skills.map((skill) => [skill.id, skill]))));

	if (errores.length) {
		throw new Error(`Datos de entidades inválidos (${ errores.length } errores):\n${ errores.map((error) => `- ${ error }`).join('\n') }`);
	}

	const definiciones = validos.map(({ definicion }) => definicion);
	avisarEstadosInexistentes(definiciones);
	return {
		// La definición tiene los datos de `aiComp`: `EntidadFactory.crearEntidad` los convierte en un `AIComp`.
		definiciones: definiciones.map((definicion) => ({ ...definicion, flags: new Set(definicion.flags ?? []) }) as unknown as Entidad),
		abstractas,
		facciones,
		efectos,
		skills,
	};
}

/**
 * La `skill` de un arma (`armaComp`) tiene que ser una skill de ataque, y la de una armadura (`armaduraComp`), una de
 * equipo (ver `entidades/skills/bonificaciones.ts`).
 */
function skillsDeEquipoInvalidas(validos: DefinicionUbicada[], skills: Map<string, DatosSkill>): string[] {
	const errores: string[] = [];
	validos.forEach(({ definicion, ruta }) => {
		if (definicion.tipo !== Tipo.ITEM) return;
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
		}
		if (definicion.tipo === Tipo.ITEM) {
			(definicion.armaComp?.disparo?.municion ?? []).forEach((id, i) => {
				const campo = `armaComp.disparo.municion.${ i }`;
				const municion = validarReferencia(definicion, ruta, campo, id, Tipo.ITEM);
				if (municion?.tipo === Tipo.ITEM && !municion.apilable) {
					errores.push(`${ ruta }: ${ definicion.id }: ${ campo }: ${ id } no es apilable: la munición se gasta de a una unidad`);
				}
			});
		}
		if (definicion.tipo !== Tipo.TERRENO) return;
		const piso = validarReferencia(definicion, ruta, 'pisoEquivalente', definicion.pisoEquivalente, Tipo.TERRENO);
		if (piso && !piso.flags?.includes('PISO')) {
			errores.push(`${ ruta }: ${ definicion.id }: pisoEquivalente: ${ piso.id } no es un piso (le falta el flag PISO)`);
		}
		validarReferencia(definicion, ruta, 'abrir', definicion.abrir, Tipo.TERRENO);
		validarReferencia(definicion, ruta, 'cerrar', definicion.cerrar, Tipo.TERRENO);
	});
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

/** Las ranuras que ocupa un item según sus datos (las mismas que `ranurasQueOcupa` en `entidades/equipo.ts`). */
function ranurasDeLosDatos(item: DefinicionItem): Ranura[] {
	if (item.armaComp) return item.armaComp.dosManos ? ['manoPrincipal', 'manoSecundaria'] : ['manoPrincipal'];
	return item.armaduraComp ? [item.armaduraComp.ranura] : [];
}

function nombreSingular(tipo: Tipo): string {
	const nombres: Partial<Record<Tipo, string>> = { [Tipo.TERRENO]: 'terreno', [Tipo.FEATURE]: 'feature', [Tipo.ACTOR]: 'actor', [Tipo.ITEM]: 'item' };
	return nombres[tipo] ?? tipo;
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
