import { Tipo } from '../entidades/Tipos';
import { NIVEL_MAXIMO } from '../mapa/nivelDelMundo';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { DatosTablaDeBotin, esquemaTablaDeBotin } from './esquemas/botin';
import { Definicion } from './esquemas/definiciones';
import { aceptaNivel } from './esquemas/niveles';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de tablas de botín: `botin.json` o los de la carpeta `botin/`. */
export const TIPO_BOTIN = 'botin';

export type BotinCargado = {
	/** En el orden de los archivos. */
	tablas: DatosTablaDeBotin[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida las tablas de botín (`esquemaTablaDeBotin`, spec `specs/archivo/57-niveles-del-mundo.md`, BTN-1): cada una con su esquema, que los
 * ids no se repitan, que los items (apilables si pueden ser más de uno) y las tablas que nombran existan, que ninguna se nombre a sí
 * misma (tampoco pasando por otras) y que todas tengan algo en cada nivel del mundo. No lanza errores: los devuelve para que
 * `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarBotin(archivos: ArchivoDeDatos[], definiciones: Map<string, Definicion>): BotinCargado {
	const { elementos, errores } = cargarLista(archivos, esquemaTablaDeBotin, 'tablas de botín');
	const tablas = new Map(elementos.map((tabla) => [tabla.id, tabla]));
	elementos.forEach(({ id, entradas }) => {
		const prefijo = `${ rutaDelId(archivos, id, TIPO_BOTIN) }: ${ id }`;
		entradas.forEach(({ id: idItem, tabla, cantidad = 1 }, i) => {
			if (tabla !== undefined) {
				if (!tablas.has(tabla)) errores.push(`${ prefijo }: entradas.${ i }.tabla: no existe la tabla: ${ tabla }`);
				return;
			}
			const item = definiciones.get(idItem);
			if (item?.tipo !== Tipo.ITEM) {
				errores.push(`${ prefijo }: entradas.${ i }.id: no existe el item: ${ idItem }`);
			} else if ((typeof cantidad === 'number' ? cantidad : cantidad.max) > 1 && !item.apilable) {
				errores.push(`${ prefijo }: entradas.${ i }.cantidad: ${ idItem } no es apilable: no puede haber más de 1`);
			}
		});
		if (seNombra(id, tablas)) errores.push(`${ prefijo }: se nombra a sí misma: el sorteo no terminaría nunca`);
		for (let nivel = 1; nivel <= NIVEL_MAXIMO; nivel++) {
			if (!entradas.some(({ niveles }) => aceptaNivel(niveles, nivel))) errores.push(`${ prefijo }: no tiene nada en el nivel ${ nivel }`);
		}
	});
	return { tablas: elementos, errores };
}

/** Si desde la tabla se vuelve a ella pasando por las que nombra. */
function seNombra(id: string, tablas: ReadonlyMap<string, DatosTablaDeBotin>): boolean {
	const vistas = new Set<string>();
	const pendientes = [id];
	while (pendientes.length) {
		for (const { tabla } of tablas.get(pendientes.pop())?.entradas ?? []) {
			if (tabla === id) return true;
			if (tabla === undefined || vistas.has(tabla)) continue;
			vistas.add(tabla);
			pendientes.push(tabla);
		}
	}
	return false;
}
