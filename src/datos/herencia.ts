/** Un objeto de los datos crudos (todavía sin validar). */
type Objeto = Record<string, unknown>;

export type ResultadoHerencia = {
	/** Cada definición ya combinada con sus ancestros, sin `copiaDe` ni `abstracto`; `null` si no se pudo resolver. */
	resueltas: (Objeto | null)[],
	/** Si cada definición es abstracta (`abstracto: true`): solo existe para que otras hereden de ella. */
	abstractas: boolean[],
	/** El índice de la definición con el problema y el mensaje (con el campo: `copiaDe: ...`). */
	errores: { indice: number, mensaje: string }[],
};

/** Copia profunda. Alcanza con JSON: los datos vienen de archivos JSON. */
function copiar<T>(valor: T): T {
	return valor === undefined ? valor : JSON.parse(JSON.stringify(valor));
}

function esObjeto(valor: unknown): valor is Objeto {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/**
 * Combina una definición con la de su padre: los objetos se combinan en profundidad; los arrays (por ejemplo,
 * `flags`) y los valores simples del hijo reemplazan a los del padre. No modifica sus argumentos.
 */
export function combinar(padre: Objeto, hijo: Objeto): Objeto {
	const resultado: Objeto = copiar(padre);
	Object.entries(hijo).forEach(([campo, valor]) => {
		resultado[campo] = esObjeto(valor) && esObjeto(resultado[campo])
			? combinar(resultado[campo] as Objeto, valor)
			: copiar(valor);
	});
	return resultado;
}

/**
 * Resuelve `copiaDe` en todas las definiciones: cada una queda combinada con su padre ya resuelto (ver `combinar`).
 * - No depende del orden: el padre puede estar después o en otro archivo (se busca por id entre todas).
 * - Un ciclo (`a → b → a`) o un padre inexistente es un error de la definición; sus descendientes quedan sin
 *   resolver, sin otro error.
 * - Corre antes de validar con los esquemas: las definiciones pueden estar incompletas hasta resolverlas.
 */
export function resolverHerencia(crudas: unknown[]): ResultadoHerencia {
	const indicePorId = new Map<string, number>();
	crudas.forEach((cruda, indice) => {
		const id = esObjeto(cruda) ? cruda.id : undefined;
		if (typeof id === 'string' && !indicePorId.has(id)) {
			indicePorId.set(id, indice);
		}
	});

	const resueltas: (Objeto | null | undefined)[] = crudas.map(() => undefined);
	const errores: ResultadoHerencia['errores'] = [];

	/** Memoizada: cada definición se resuelve una sola vez. `pila` son los índices en curso, para detectar ciclos. */
	function resolver(indice: number, pila: number[]): Objeto | null {
		if (resueltas[indice] !== undefined) {
			return resueltas[indice];
		}
		const cruda = crudas[indice];
		if (!esObjeto(cruda)) {
			// No es una definición: el esquema informa el error.
			resueltas[indice] = cruda as null;
			return resueltas[indice];
		}
		const { copiaDe } = cruda;
		const propia = { ...cruda };
		delete propia.copiaDe;
		delete propia.abstracto;
		if (copiaDe === undefined) {
			resueltas[indice] = propia;
			return propia;
		}
		const error = (mensaje: string): null => {
			errores.push({ indice, mensaje: `copiaDe: ${ mensaje }` });
			resueltas[indice] = null;
			return null;
		};
		if (typeof copiaDe !== 'string') {
			return error(`se esperaba el id de otra definición, no ${ JSON.stringify(copiaDe) }`);
		}
		const indicePadre = indicePorId.get(copiaDe);
		if (indicePadre === undefined) {
			return error(`no existe la definición ${ copiaDe }`);
		}
		// El ciclo empieza en el padre, si ya se está resolviendo (o si la definición se copia a sí misma).
		let ciclo: number[] | null = null;
		if (indicePadre === indice) {
			ciclo = [indice];
		} else if (pila.includes(indicePadre)) {
			ciclo = [...pila.slice(pila.indexOf(indicePadre)), indice];
		}
		if (ciclo) {
			const cadena = [...ciclo, ciclo[0]].map((i) => (crudas[i] as Objeto).id);
			// Todas las definiciones del ciclo quedan sin resolver, con un único error en la primera.
			ciclo.forEach((i) => {
				resueltas[i] = null;
			});
			errores.push({ indice: ciclo[0], mensaje: `copiaDe: ciclo de herencia: ${ cadena.join(' → ') }` });
			return null;
		}
		const padre = resolver(indicePadre, [...pila, indice]);
		if (resueltas[indice] !== undefined) {
			// Es parte de un ciclo que se detectó al resolver al padre.
			return resueltas[indice];
		}
		resueltas[indice] = padre === null ? null : combinar(padre, propia);
		return resueltas[indice];
	}

	crudas.forEach((_cruda, indice) => resolver(indice, []));

	return {
		resueltas: resueltas as (Objeto | null)[],
		abstractas: crudas.map((cruda) => esObjeto(cruda) && cruda.abstracto === true),
		errores,
	};
}
