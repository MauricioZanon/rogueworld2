import { Tipo } from '../entidades/Tipos';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { Definicion } from './esquemas/definiciones';
import { DatosBioma, esquemaBioma } from './esquemas/biomas';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de biomas: `biomas.json` o los de la carpeta `biomas/`. */
export const TIPO_BIOMAS = 'biomas';

export type BiomasCargados = {
	/** En el orden de los archivos: es la prioridad. */
	biomas: DatosBioma[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

const NOMBRE_DEL_TIPO: Record<Tipo.TERRENO | Tipo.FEATURE | Tipo.ACTOR | Tipo.ITEM, string> = {
	[Tipo.TERRENO]: 'un terreno',
	[Tipo.FEATURE]: 'una feature',
	[Tipo.ACTOR]: 'un actor',
	[Tipo.ITEM]: 'un item',
};

/**
 * Valida los biomas (`esquemaBioma`, spec `specs/archivo/29-biomas.md`, BIOD-2): cada uno con su esquema, que los ids no se repitan, que haya
 * al menos uno (si hay archivos de biomas), que solo el último acepte todo (sin `clima`), que las capas y los recursos nombren terrenos, features e items
 * existentes (los recursos, de terrenos de las capas; los items, apilables si pueden ser más de uno y no perecederos), que las especies sean actores y que `cercaDe` nombre un bioma anterior
 * sin `cercaDe` (y que no lo tenga el último, que acepta todo). No lanza errores: los devuelve para
 * que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarBiomas(archivos: ArchivoDeDatos[], definiciones: Map<string, Definicion>): BiomasCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaBioma, 'biomas');
	const crudos = archivos.flatMap(({ datos }) => (Array.isArray(datos) ? datos : []));
	// Sin archivos de biomas (los datos de prueba de otros sistemas), no hay nada que validar.
	if (archivos.length > 0 && crudos.length === 0) {
		errores.push(`${ TIPO_BIOMAS }.json: tiene que haber al menos un bioma`);
	}
	elementos.forEach((bioma) => {
		const prefijo = `${ rutaDelId(archivos, bioma.id, TIPO_BIOMAS) }: ${ bioma.id }`;
		const esElUltimo = (crudos[crudos.length - 1] as { id?: unknown })?.id === bioma.id;
		if (esElUltimo && bioma.clima) {
			errores.push(`${ prefijo }: clima: el último bioma no lleva clima: acepta todo lo que no aceptaron los anteriores`);
		}
		if (!esElUltimo && !bioma.clima) {
			errores.push(`${ prefijo }: clima: solo el último bioma puede no tener clima (los de después no se elegirían nunca)`);
		}
		if (bioma.cercaDe) {
			if (esElUltimo) {
				errores.push(`${ prefijo }: cercaDe: el último bioma no lleva cercaDe: acepta todo lo que no aceptaron los anteriores`);
			}
			const referido = bioma.cercaDe.bioma;
			const anteriores = elementos.slice(0, elementos.indexOf(bioma));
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
	});
	return { biomas: elementos, errores };
}
