import Entidad from './Entidad';
import Actor from './Actor';
import Item from './Item';
import Definiciones from './Definiciones';
import RNG from '../utils/RNG/RNG';
import { IdEntidad } from '../types/types';
import { EventManager } from '../utils/event-manager/eventManager';
import { Tipo } from './Tipos';
import { ContadorDeInstancias } from './contadorDeInstancias';
import { agregarAlInventario } from './inventario';
import { ponerEquipo } from './equipo';
import { Necesidades } from './necesidades/Necesidades';
import { razaDe } from './razas/razas';
import { experienciaParaNivel } from './skills/niveles';
import { mezclarColores, VARIACION_MAXIMA_FONDO } from '../utils/colores/colores';

/** Lo que se puede elegir al crear un actor. */
export type OpcionesDeActor = {
	/** El id de su raza (`razas.json`, spec `specs/archivo/razas.md`). Sin ella, no tiene. */
	raza?: string,
};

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
	 * la cola de turnos si tiene IA y le da los items iniciales de su inventario y su equipo inicial, puesto. Los terrenos y las features no se
	 * instancian, y los items se crean con `crearItem`. Con una raza (que no existe: `Raza desconocida: <id>`), empieza con
	 * la vida máxima y las skills de esa raza (RAZ-1, RAZ-3).
	 */
	public static crearEntidad(id: IdEntidad, opciones: OpcionesDeActor = {}): Actor {
		const definicion = EntidadFactory.obtenerDefinicion(id);
		if (definicion.tipo === Tipo.TERRENO || definicion.tipo === Tipo.FEATURE) {
			throw new Error(`${ id } es un ${ definicion.tipo }: no se instancia, se comparte la definición (usar obtenerDefinicion)`);
		}
		if (definicion.tipo === Tipo.ITEM) {
			throw new Error(`${ id } es un item: se crea con crearItem`);
		}
		const actor = new Actor(id, ContadorDeInstancias.siguiente(), EntidadFactory.variarColorFondo(definicion), opciones.raza);
		Object.entries(razaDe(actor)?.skills ?? {}).forEach(([skill, nivel]) => {
			actor.skills[skill] = experienciaParaNivel(nivel);
		});
		// Los ids de `inicial` se validaron al cargar los datos: son items, y apilables si hay más de uno.
		definicion.inventarioComp?.inicial?.forEach((inicial) => {
			const { id: idItem, cantidad } = typeof inicial === 'string' ? { id: inicial, cantidad: 1 } : inicial;
			agregarAlInventario(actor, EntidadFactory.crearItem(idItem as IdEntidad, cantidad));
		});
		// Los del equipo inicial también: son equipables y no comparten ranura. Se ponen sin costo ni eventos.
		definicion.inventarioComp?.equipoInicial?.forEach((idItem) => {
			ponerEquipo(actor, EntidadFactory.crearItem(idItem as IdEntidad));
		});
		const carencias = Necesidades.iniciales(actor);
		if (carencias) {
			actor.carencias = carencias;
		}
		if (actor.aiComp) {
			EventManager.agregar(actor);
		}
		return actor;
	}

	/**
	 * Una instancia nueva de un item (`Item`), con esa cantidad (una pila, si es apilable). Lanza un error si el id no es
	 * de un item, o si la cantidad no es un entero mayor que 0, o es mayor que 1 en un item que no es apilable.
	 */
	public static crearItem(id: IdEntidad, cantidad = 1): Item {
		return new Item(id, ContadorDeInstancias.siguiente(), cantidad);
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
