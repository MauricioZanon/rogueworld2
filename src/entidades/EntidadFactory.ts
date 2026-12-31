import Entidad from './Entidad';
import Actor, { OpcionesDeActor } from './Actor';
import Item from './Item';
import Definiciones from './Definiciones';
import RNG from '../utils/RNG/RNG';
import { IdEntidad } from '../types/types';
import { EventManager } from '../utils/event-manager/eventManager';
import { Tipo } from './Tipos';
import { ContadorDeInstancias } from './contadorDeInstancias';
import { agregarAlInventario } from './inventario';
import { ponerEquipo } from './equipo';
import { prepararJefe } from './jefes';
import { Necesidades } from './necesidades/Necesidades';
import { experienciaParaNivel } from './skills/niveles';
import { nivelesIniciales, trasfondoDe } from './trasfondos/trasfondos';
import { mezclarColores, VARIACION_MAXIMA_FONDO } from '../utils/colores/colores';

export type { OpcionesDeActor };

export default class EntidadFactory {

	/** Los items creados desde que se llamó a `itemsCreadosEn`, o `null` si nadie los anota. */
	private static creados: Item[] | null = null;
	/** Los actores creados desde que se llamó a `actoresCreadosEn`, o `null` si nadie los anota. */
	private static actoresCreados: Actor[] | null = null;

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
	 * la vida máxima y las skills de esa raza (RAZ-1, RAZ-3). Con traits (uno que no existe: `Trait desconocido: <id>`), con lo que dan
	 * (TRA-1). Con atributos, un trasfondo y un nombre (CRP-1, CRP-3 de `specs/archivo/28-creacion-de-personaje.md`), con los atributos elegidos, las
	 * skills de la raza más las del trasfondo y, después de los items de su definición, los del trasfondo y su equipo puesto.
	 * Un jefe, con su nombre propio y el doble de vida (CRJ-1 de `specs/archivo/61-criaturas.md`).
	 * Que la elección sea válida (los puntos, las exclusiones) lo revisa quien la arma (`creacion/creacion.ts`).
	 */
	public static crearEntidad(id: IdEntidad, opciones: OpcionesDeActor = {}): Actor {
		const definicion = EntidadFactory.obtenerDefinicion(id);
		if (definicion.tipo === Tipo.TERRENO || definicion.tipo === Tipo.FEATURE) {
			throw new Error(`${ id } es un ${ definicion.tipo }: no se instancia, se comparte la definición (usar obtenerDefinicion)`);
		}
		if (definicion.tipo === Tipo.ITEM) {
			throw new Error(`${ id } es un item: se crea con crearItem`);
		}
		const actor = new Actor(id, ContadorDeInstancias.siguiente(), EntidadFactory.variarColorFondo(definicion), {
			...opciones,
			nombre: opciones.nombre ?? definicion.jefe?.nombre,
		});
		EntidadFactory.darSkillsIniciales(actor);
		// Los ids de `inicial` se validaron al cargar los datos: son items, y apilables si hay más de uno.
		definicion.inventarioComp?.inicial?.forEach((inicial) => {
			const { id: idItem, cantidad } = typeof inicial === 'string' ? { id: inicial, cantidad: 1 } : inicial;
			agregarAlInventario(actor, EntidadFactory.crearItem(idItem as IdEntidad, cantidad));
		});
		// Los del equipo inicial también: son equipables y no comparten ranura. Se ponen sin costo ni eventos.
		definicion.inventarioComp?.equipoInicial?.forEach((idItem) => {
			ponerEquipo(actor, EntidadFactory.crearItem(idItem as IdEntidad));
		});
		// Los del trasfondo, después: también se validaron al cargar (CRD-2).
		const trasfondo = trasfondoDe(actor);
		trasfondo?.items?.forEach((inicial) => {
			const { id: idItem, cantidad } = typeof inicial === 'string' ? { id: inicial, cantidad: 1 } : inicial;
			agregarAlInventario(actor, EntidadFactory.crearItem(idItem as IdEntidad, cantidad));
		});
		trasfondo?.equipo?.forEach((idItem) => {
			ponerEquipo(actor, EntidadFactory.crearItem(idItem as IdEntidad));
		});
		prepararJefe(actor);
		const carencias = Necesidades.iniciales(actor);
		if (carencias) {
			actor.carencias = carencias;
		}
		if (actor.aiComp) {
			EventManager.agregar(actor);
		}
		EntidadFactory.actoresCreados?.push(actor);
		return actor;
	}

	/**
	 * La experiencia del nivel inicial de cada skill (CRP-3): el de su raza más el de su trasfondo, o el de su
	 * definición (`skillsIniciales`) si es mayor. La usan `crearEntidad` y la
	 * vista previa de la creación de personaje.
	 */
	public static darSkillsIniciales(actor: Actor): void {
		const suyos = actor.definicion.skillsIniciales ?? {};
		Object.entries({ ...suyos, ...nivelesIniciales(actor.raza, actor.trasfondo) }).forEach(([skill, nivel]) => {
			actor.skills[skill] = experienciaParaNivel(Math.max(nivel, suyos[skill] ?? 0));
		});
	}

	/**
	 * Una instancia nueva de un item (`Item`), con esa cantidad (una pila, si es apilable). Lanza un error si el id no es
	 * de un item, o si la cantidad no es un entero mayor que 0, o es mayor que 1 en un item que no es apilable.
	 */
	public static crearItem(id: IdEntidad, cantidad = 1): Item {
		const item = new Item(id, ContadorDeInstancias.siguiente(), cantidad);
		EntidadFactory.creados?.push(item);
		return item;
	}

	/** Corre `accion` y devuelve los items que creó, en orden: también los que llevan los actores (el botín de una locación). */
	public static itemsCreadosEn(accion: () => void): Item[] {
		const anteriores = EntidadFactory.creados;
		const creados: Item[] = [];
		EntidadFactory.creados = creados;
		try {
			accion();
		} finally {
			EntidadFactory.creados = anteriores;
		}
		return creados;
	}

	/** Como `itemsCreadosEn`, con los actores: quiénes puso una fábrica (ENG-3 de `specs/archivo/59-encargos.md`). */
	public static actoresCreadosEn(accion: () => void): Actor[] {
		const anteriores = EntidadFactory.actoresCreados;
		const creados: Actor[] = [];
		EntidadFactory.actoresCreados = creados;
		try {
			accion();
		} finally {
			EntidadFactory.actoresCreados = anteriores;
		}
		return creados;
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
