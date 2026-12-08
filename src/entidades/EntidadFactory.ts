import Entidad from './Entidad';
import Actor from './Actor';
import Item from './Item';
import Definiciones from './Definiciones';
import RNG from '../utils/RNG/RNG';
import { IdEntidad } from '../types/types';
import { EventManager } from '../utils/event-manager/eventManager';
import { Tipo } from './Tipos';
import { ContadorDeInstancias } from './contadorDeInstancias';
import { mezclarColores, VARIACION_MAXIMA_FONDO } from '../utils/colores/colores';

export default class EntidadFactory {

	/**
	 * La definición compartida e inmutable (modificarla lanza `TypeError`). Los terrenos y las features se usan así,
	 * sin instanciarlos: todos los tiles de un mismo terreno guardan la misma definición.
	 */
	public static obtenerDefinicion(id: IdEntidad): Entidad {
		return Definiciones.obtener(id);
	}

	/**
	 * Una instancia nueva de un actor (`Actor`): lee los datos de su definición y tiene su propio estado. La agrega a
	 * la cola de turnos si tiene IA y le da los items iniciales de su inventario. Los terrenos y las features no se
	 * instancian, y los items se crean con `crearItem`.
	 */
	public static crearEntidad(id: IdEntidad): Actor {
		const definicion = EntidadFactory.obtenerDefinicion(id);
		if (definicion.tipo === Tipo.TERRENO || definicion.tipo === Tipo.FEATURE) {
			throw new Error(`${ id } es un ${ definicion.tipo }: no se instancia, se comparte la definición (usar obtenerDefinicion)`);
		}
		if (definicion.tipo === Tipo.ITEM) {
			throw new Error(`${ id } es un item: se crea con crearItem`);
		}
		const actor = new Actor(id, ContadorDeInstancias.siguiente(), EntidadFactory.variarColorFondo(definicion));
		// Los ids de `inicial` se validaron al cargar los datos: son items.
		definicion.inventarioComp?.inicial?.forEach((idItem) => {
			actor.inventarioComp.items.push(EntidadFactory.crearItem(idItem as IdEntidad));
		});
		if (actor.aiComp) {
			EventManager.agregar(actor);
		}
		return actor;
	}

	/** Una instancia nueva de un item (`Item`). Lanza un error si el id no es de un item. */
	public static crearItem(id: IdEntidad): Item {
		return new Item(id, ContadorDeInstancias.siguiente());
	}

	/** El color de fondo de la definición, desplazado entre 0 % y 14 % hacia el del símbolo, si tiene uno. */
	private static variarColorFondo(definicion: Entidad): string | undefined {
		const { colorFondo, colorSimbolo } = definicion.renderComp;
		if (!colorFondo) {
			return undefined;
		}
		return mezclarColores(colorFondo, colorSimbolo, RNG.getRandom() * VARIACION_MAXIMA_FONDO);
	}
}
