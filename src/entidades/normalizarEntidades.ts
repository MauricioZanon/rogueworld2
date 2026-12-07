import { FLAGS, Flag } from '../types/types';
import { existeEstado } from './AI-states/estados';
import type Entidad from './Entidad';
import { Tipo } from './Tipos';

// Datos tal como vienen del JSON, antes de validarlos: todavía no tienen tipo confiable.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DatosCrudos = Record<string, any>;

type CrearError = (nombreCampo: string, detalle: string) => Error;

/**
 * Convierte los datos crudos de `entidades.json` en entidades listas para usar como prototipos, y los valida.
 * - Lanza un error (con el nombre de la entidad y el campo) ante datos inválidos, para que los errores del JSON
 *   aparezcan al cargarlo y no cuando se usa la entidad.
 * - Convierte `flags` en `Set` y los stats en números.
 * - Avisa una sola vez por cada estado de IA inexistente; esas entidades usan su estado `idle` en su lugar.
 */
export function normalizarEntidades(datos: DatosCrudos[]): Entidad[] {
	const nombres = new Set<string>();
	datos.forEach((entidad) => {
		const nombre = entidad?.nombreComp?.nombre;
		if (typeof nombre !== 'string' || !nombre.trim()) {
			throw new Error(`Entidad con id ${ entidad?.id }: falta nombreComp.nombre`);
		}
		if (nombres.has(nombre)) {
			throw new Error(`Entidad "${ nombre }": nombre repetido`);
		}
		nombres.add(nombre);
	});

	const estadosInexistentes = new Set<string>();
	const resultado = datos.map((entidad) => normalizarEntidad(entidad, nombres, estadosInexistentes));

	estadosInexistentes.forEach((estado) => {
		console.warn(`El estado de IA "${ estado }" no existe; las entidades que lo usan usarán su estado idle.`);
	});
	return resultado;
}

function normalizarEntidad(datos: DatosCrudos, nombres: Set<string>, estadosInexistentes: Set<string>): Entidad {
	const nombre: string = datos.nombreComp.nombre;
	const error: CrearError = (campo, detalle) => new Error(`Entidad "${ nombre }": ${ campo } ${ detalle }`);

	if (!Object.values(Tipo).includes(datos.tipo)) {
		throw error('tipo', `inválido: ${ datos.tipo }`);
	}

	if (!datos.renderComp?.simbolo) {
		throw error('renderComp.simbolo', 'falta');
	}
	if (!datos.renderComp.colorSimbolo) {
		throw error('renderComp.colorSimbolo', 'falta');
	}

	const flags: unknown[] = datos.flags ?? [];
	flags.forEach((flag) => {
		if (!FLAGS.includes(flag as Flag)) {
			throw error('flags', `contiene un flag desconocido: ${ flag }`);
		}
	});

	if (datos.pisoEquivalente !== undefined && !nombres.has(datos.pisoEquivalente)) {
		throw error('pisoEquivalente', `no es una entidad existente: ${ datos.pisoEquivalente }`);
	}

	if (datos.aiComp) {
		if (!existeEstado(datos.aiComp.idle)) {
			throw error('aiComp.idle', `no existe: ${ datos.aiComp.idle }`);
		}
		Object.values(datos.aiComp)
			.filter((estado: string) => !existeEstado(estado))
			.forEach((estado: string) => estadosInexistentes.add(estado));
	}

	const entidad = { ...datos } as Entidad;
	entidad.flags = new Set(flags as Flag[]);
	if (datos.statsComp) {
		entidad.statsComp = {
			...datos.statsComp,
			...(datos.statsComp.base && { base: convertirANumeros(datos.statsComp.base, 'statsComp.base', error) }),
			...(datos.statsComp.salud && { salud: convertirANumeros(datos.statsComp.salud, 'statsComp.salud', error) }),
		};
	}
	return entidad;
}

function convertirANumeros<T>(stats: Record<string, unknown>, campo: string, error: CrearError): T {
	const resultado: Record<string, number> = {};
	Object.entries(stats).forEach(([stat, valor]) => {
		const numero = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
		if (typeof numero !== 'number' || !Number.isFinite(numero)) {
			throw error(`${ campo }.${ stat }`, `no es un número: ${ valor }`);
		}
		resultado[stat] = numero;
	});
	return resultado as T;
}
