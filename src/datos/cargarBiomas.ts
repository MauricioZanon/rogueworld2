import { Tipo } from '../entidades/Tipos';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { Definicion } from './esquemas/definiciones';
import { DatosBioma, esquemaBioma, PROFUNDIDAD_MAXIMA } from './esquemas/biomas';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de biomas: `biomas.json` o los de la carpeta `biomas/`. */
export const TIPO_BIOMAS = 'biomas';

export type BiomasCargados = {
	/** En el orden de los archivos: es la prioridad. */
	biomas: DatosBioma[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

function estaEnLaProfundidad({ profundidad }: DatosBioma, cz: number): boolean {
	return !!profundidad && cz >= profundidad.min && cz <= profundidad.max;
}

const NOMBRE_DEL_TIPO: Record<Tipo.TERRENO | Tipo.FEATURE | Tipo.ACTOR | Tipo.ITEM, string> = {
	[Tipo.TERRENO]: 'un terreno',
	[Tipo.FEATURE]: 'una feature',
	[Tipo.ACTOR]: 'un actor',
	[Tipo.ITEM]: 'un item',
};

/**
 * Valida los biomas (`esquemaBioma`, spec `specs/archivo/29-biomas.md`, BIOD-2): cada uno con su esquema, que los ids no se repitan, que haya
 * al menos uno (si hay archivos de biomas), que solo el último de la superficie acepte todo (sin `clima`), que haya uno en cada nivel del
 * subsuelo (si hay alguno de bajo tierra: SUB-1 de `specs/archivo/63-subsuelo-profundo.md`), que las capas y los recursos nombren terrenos, features e items
 * existentes (los recursos, de terrenos de las capas; los items, apilables si pueden ser más de uno y no perecederos), que las especies sean actores y que `cercaDe` nombre un bioma anterior
 * sin `cercaDe` (y que no lo tenga el último, que acepta todo). No lanza errores: los devuelve para
 * que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarBiomas(
	archivos: ArchivoDeDatos[], definiciones: Map<string, Definicion>, facciones: ReadonlySet<string> = new Set()
): BiomasCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaBioma, 'biomas');
	const crudos = archivos.flatMap(({ datos }) => (Array.isArray(datos) ? datos : []));
	// Sin archivos de biomas (los datos de prueba de otros sistemas), no hay nada que validar.
	if (archivos.length > 0 && crudos.length === 0) {
		errores.push(`${ TIPO_BIOMAS }.json: tiene que haber al menos un bioma`);
	}
	const deLaSuperficie = crudos.filter((crudo) => (crudo as { subsuelo?: unknown })?.subsuelo !== true);
	const delSubsuelo = elementos.filter(({ subsuelo }) => subsuelo);
	if (crudos.length > deLaSuperficie.length) {
		for (let cz = 1; cz <= PROFUNDIDAD_MAXIMA; cz++) {
			if (!delSubsuelo.some((bioma) => estaEnLaProfundidad(bioma, cz))) errores.push(`${ TIPO_BIOMAS }.json: no hay ningún bioma del subsuelo ${ cz }`);
		}
	}
	elementos.forEach((bioma) => {
		const prefijo = `${ rutaDelId(archivos, bioma.id, TIPO_BIOMAS) }: ${ bioma.id }`;
		const esElUltimo = !bioma.subsuelo && (deLaSuperficie[deLaSuperficie.length - 1] as { id?: unknown })?.id === bioma.id;
		if (esElUltimo && bioma.clima) {
			errores.push(`${ prefijo }: clima: el último bioma no lleva clima: acepta todo lo que no aceptaron los anteriores`);
		}
		if (!bioma.subsuelo && !esElUltimo && !bioma.clima) {
			errores.push(`${ prefijo }: clima: solo el último bioma puede no tener clima (los de después no se elegirían nunca)`);
		}
		if (bioma.cercaDe) {
			if (esElUltimo) {
				errores.push(`${ prefijo }: cercaDe: el último bioma no lleva cercaDe: acepta todo lo que no aceptaron los anteriores`);
			}
			const referido = bioma.cercaDe.bioma;
			const anteriores = elementos.slice(0, elementos.indexOf(bioma)).filter(({ subsuelo }) => !subsuelo);
			const anterior = anteriores.find(({ id }) => id === referido);
			if (!elementos.some(({ id }) => id === referido)) {
				errores.push(`${ prefijo }: cercaDe.bioma: no existe: ${ referido }`);
			} else if (!anterior) {
				errores.push(`${ prefijo }: cercaDe.bioma: ${ referido } tiene que estar antes en la prioridad`);
			} else if (anterior.cercaDe) {
				errores.push(`${ prefijo }: cercaDe.bioma: ${ referido } también tiene cercaDe: no puede depender de otro`);
			}
		}
		const revisar = (campo: string, id: string, tipo: Tipo.TERRENO | Tipo.FEATURE | Tipo.ACTOR | Tipo.ITEM): void => {
			const definicion = definiciones.get(id);
			if (!definicion) {
				errores.push(`${ prefijo }: ${ campo }: no existe: ${ id }`);
			} else if (definicion.tipo !== tipo) {
				errores.push(`${ prefijo }: ${ campo }: ${ id } no es ${ NOMBRE_DEL_TIPO[tipo] }`);
			}
		};
		bioma.terreno.capas.forEach(({ id }, i) => revisar(`terreno.capas.${ i }.id`, id, Tipo.TERRENO));
		const deLasCapas = new Set(bioma.terreno.capas.map(({ id }) => id));
		Object.entries(bioma.recursos ?? {}).forEach(([terreno, recursos]) => {
			if (!deLasCapas.has(terreno)) {
				errores.push(`${ prefijo }: recursos.${ terreno }: ${ terreno } no es una de las capas del bioma: no aparecería nunca`);
			}
			recursos.forEach((recurso, i) => {
				if (recurso.terreno) revisar(`recursos.${ terreno }.${ i }.terreno`, recurso.terreno, Tipo.TERRENO);
				if (recurso.feature) revisar(`recursos.${ terreno }.${ i }.feature`, recurso.feature, Tipo.FEATURE);
				if (recurso.item) {
					const { id, cantidad = 1 } = recurso.item;
					const campo = `recursos.${ terreno }.${ i }.item`;
					revisar(`${ campo }.id`, id, Tipo.ITEM);
					const item = definiciones.get(id);
					if (item?.tipo !== Tipo.ITEM) return;
					if ((typeof cantidad === 'object' ? cantidad.max : cantidad) > 1 && !item.apilable) {
						errores.push(`${ prefijo }: ${ campo }.cantidad: ${ id } no es apilable: no puede haber más de 1`);
					}
					if (item.perecedero !== undefined) {
						errores.push(`${ prefijo }: ${ campo }.id: ${ id } es perecedero: cuándo se pudre dependería de cuándo se genera el chunk`);
					}
				}
			});
		});
		(bioma.fauna?.especies ?? []).forEach(({ id }, i) => revisar(`fauna.especies.${ i }.id`, id, Tipo.ACTOR));
		(bioma.pesca?.especies ?? []).forEach(({ id }, i) => revisar(`pesca.especies.${ i }.id`, id, Tipo.ITEM));
		(bioma.encuentros?.facciones ?? []).forEach((id, i) => {
			if (!facciones.has(id)) errores.push(`${ prefijo }: encuentros.facciones.${ i }: no existe la facción: ${ id }`);
		});
	});
	return { biomas: elementos, errores };
}
