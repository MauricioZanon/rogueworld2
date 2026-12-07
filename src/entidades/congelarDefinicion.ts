import Entidad from './Entidad';

/**
 * Un `Set` que no se puede modificar después de crearlo: `add`, `delete` y `clear` lanzan `TypeError`, como
 * asignar una propiedad de un objeto congelado. `Object.freeze` no alcanza, porque no protege el contenido de un `Set`.
 */
export class ConjuntoInmutable<T> extends Set<T> {

	public constructor(valores: Iterable<T> = []) {
		super();
		for (const valor of valores) {
			super.add(valor);
		}
		Object.freeze(this);
	}

	public add(valor: T): this {
		if (Object.isFrozen(this)) {
			throw new TypeError(`No se puede agregar ${ String(valor) }: el conjunto es inmutable`);
		}
		return super.add(valor);
	}

	public delete(valor: T): boolean {
		throw new TypeError(`No se puede quitar ${ String(valor) }: el conjunto es inmutable`);
	}

	public clear(): void {
		throw new TypeError('No se puede vaciar: el conjunto es inmutable');
	}

}

/**
 * Congela una definición en profundidad para compartirla: sus `flags` pasan a ser un `ConjuntoInmutable`, y
 * modificar cualquiera de sus campos (o los de sus componentes) lanza `TypeError`.
 */
export function congelarDefinicion(definicion: Entidad): Entidad {
	definicion.flags = new ConjuntoInmutable(definicion.flags);
	return congelarEnProfundidad(definicion);
}

function congelarEnProfundidad<T>(valor: T): T {
	if (valor && typeof valor === 'object' && !Object.isFrozen(valor)) {
		Object.values(valor).forEach(congelarEnProfundidad);
		Object.freeze(valor);
	}
	return valor;
}
