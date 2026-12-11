import { DatosCombate, DatosIA, DatosRender } from '../datos/esquemas/componentes';
import { PosicionLocal } from '../mapa/Posicion';
import { Flag } from '../types/types';
import AIComp from './componentes/AIComp';
import { MovimientoComp } from './componentes/MovimientoComp';
import { InventarioComp } from './componentes/InventarioComp';
import { HPStats, StatsComp } from './componentes/StatsComp';
import { VisionComp } from './componentes/VisionComp';
import Definiciones from './Definiciones';
import type { EfectoActivo } from './efectos/Efectos';
import type { Actividad } from './actividades/Actividades';
import Entidad from './Entidad';
import { RegistroDeRazas } from './razas/RegistroDeRazas';
import { Modificador, Stats } from './stats/stats';
import { Tipo } from './Tipos';

/**
 * Un componente que mezcla datos de la definición con estado propio: los campos de `datos()` se exponen como getters
 * de solo lectura (asignarlos lanza `TypeError`), y los del `estado`, como campos propios que se pueden modificar
 * (si un campo está en los dos, gana el del estado). `datos` se llama en cada lectura, así que un cambio en la
 * definición se ve en el acto.
 */
function componenteMixto<T>(datos: () => object, estado: object = {}): T {
	const resultado = { ...estado };
	Object.keys(datos()).filter((campo) => !(campo in resultado)).forEach((campo) => {
		Object.defineProperty(resultado, campo, {
			get: () => (datos() as Record<string, unknown>)[campo],
			enumerable: true,
		});
	});
	return resultado as T;
}

/**
 * Una instancia de actor: una referencia a su definición (por id, ver `Definiciones`) más su estado propio.
 * - Los datos de la definición se leen con la misma API que una `Entidad` (`renderComp`, `flags`,
 *   `statsComp.base`...), sin copiarlos, y son de solo lectura: los `flags` y los stats base son los de la definición.
 *   Los stats se leen con `Stats.valor`, que les suma los modificadores de la instancia (`modificadores`).
 * - El estado propio es lo único que cambia durante la partida: la posición (la asigna el tile), la salud actual, el
 *   estado de la IA y del movimiento, la memoria del FOV, los items del inventario, los modificadores y los efectos, y
 *   el color de fondo, si la definición tiene uno (varía en cada instancia).
 * - Se crea con `EntidadFactory.crearEntidad`; se guarda y se reconstruye con `serializar` / `deserializar`.
 */
export default class Actor implements Entidad {

	public readonly idDefinicion: string;
	/** Único en la partida (ver `ContadorDeInstancias`). */
	public readonly idInstancia: number;
	public posicion: PosicionLocal;

	// Componentes con estado propio: el mismo objeto durante toda la vida del actor.
	public aiComp?: AIComp;
	public readonly statsComp?: StatsComp;
	public readonly visionComp?: VisionComp;
	public readonly movimientoComp?: MovimientoComp;
	/** Los items que lleva (estado) con el peso máximo de la definición. `EntidadFactory.crearEntidad` le da los iniciales. */
	public readonly inventarioComp?: InventarioComp;
	/** Los modificadores de sus stats, en el orden en que se agregaron (ver `Stats`). */
	public modificadores: Modificador[] = [];
	/** Los efectos que tiene, en el orden en que se aplicaron (ver `Efectos`). */
	public efectos: EfectoActivo[] = [];
	/** La acción de varios turnos que está haciendo o que dejó pausada (ver `Actividades`). */
	public actividad?: Actividad;
	/** La experiencia de cada skill que practicó, por id (ver `Skills`). */
	public skills: Record<string, number> = {};
	/** Cuánto le falta de cada una de sus necesidades, por id (ver `Necesidades`). `crearEntidad` le da las iniciales. */
	public carencias?: Record<string, number>;
	/** Las recetas que aprendió, en orden (ver `crafteo/conocimiento.ts`): las iniciales y las de la práctica se deducen. */
	public recetasAprendidas: string[] = [];
	/** El id de su raza, si tiene una (ver `razas/razas.ts`): se da al crearlo y no cambia. */
	public readonly raza?: string;
	/** El color de fondo de esta instancia, si la definición tiene uno. */
	public readonly colorFondoPropio?: string;
	private readonly renderPropio?: DatosRender;

	/** Con `raza`, lanza `Raza desconocida: <id>` si no existe. */
	public constructor(idDefinicion: string, idInstancia: number, colorFondoPropio?: string, raza?: string) {
		this.idDefinicion = idDefinicion;
		this.idInstancia = idInstancia;
		if (raza !== undefined) {
			// Antes que la salud: la vida máxima puede depender de la raza.
			RegistroDeRazas.obtener(raza);
			this.raza = raza;
		}
		const definicion = this.definicion;
		if (definicion.tipo !== Tipo.ACTOR) {
			throw new Error(`${ idDefinicion } es un ${ definicion.tipo }: solo los actores tienen instancias`);
		}

		const datosDe = <C extends keyof Entidad>(componente: C) => (): Entidad[C] => this.definicion[componente];
		if (definicion.statsComp) {
			// La salud es estado propio (la actual) con los datos de la definición (la regeneración). Empieza en la
			// máxima, que se deriva de los stats: por eso se calcula después de armar el componente.
			const salud = definicion.statsComp.salud
				? { salud: componenteMixto<HPStats>(() => this.definicion.statsComp.salud, { actual: 0 }) }
				: {};
			this.statsComp = componenteMixto<StatsComp>(datosDe('statsComp'), salud);
			if (this.statsComp.salud) {
				this.statsComp.salud.actual = Stats.valor(this, 'saludMaxima');
			}
		}
		if (definicion.visionComp) {
			this.visionComp = componenteMixto<VisionComp>(datosDe('visionComp'));
		}
		if (definicion.movimientoComp) {
			this.movimientoComp = componenteMixto<MovimientoComp>(datosDe('movimientoComp'));
		}
		if (definicion.inventarioComp) {
			this.inventarioComp = componenteMixto<InventarioComp>(datosDe('inventarioComp'), { items: [], equipo: {} });
		}
		if (definicion.aiComp) {
			// La definición tiene los datos de la IA (los nombres de los estados); la instancia, su estado.
			this.aiComp = new AIComp(definicion.aiComp as unknown as DatosIA);
		}
		if (colorFondoPropio) {
			this.colorFondoPropio = colorFondoPropio;
			this.renderPropio = componenteMixto<DatosRender>(datosDe('renderComp'), { colorFondo: colorFondoPropio });
		}
	}

	/** La definición compartida e inmutable. Se busca por id en cada lectura: ve los datos recargados. */
	public get definicion(): Entidad {
		return Definiciones.obtener(this.idDefinicion);
	}

	/** El id de la definición, como en cualquier `Entidad`. El de la instancia es `idInstancia`. */
	public get id(): string {
		return this.idDefinicion;
	}

	public get tipo(): Tipo {
		return this.definicion.tipo;
	}

	public get flags(): Set<Flag> {
		return this.definicion.flags;
	}

	public get faccion(): string | undefined {
		return this.definicion.faccion;
	}

	public get pisoEquivalente(): string | undefined {
		return this.definicion.pisoEquivalente;
	}

	public get nombreComp(): Entidad['nombreComp'] {
		return this.definicion.nombreComp;
	}

	public get necesidades(): readonly string[] | undefined {
		return this.definicion.necesidades;
	}

	/** Las recetas que conoce desde que se crea (ver `crafteo/conocimiento.ts`). */
	public get recetasIniciales(): readonly string[] | undefined {
		return this.definicion.recetasIniciales;
	}

	public get combateComp(): DatosCombate | undefined {
		return this.definicion.combateComp;
	}

	/** El item que deja al morir, si deja uno. */
	public get cadaver(): string | undefined {
		return this.definicion.cadaver;
	}

	public get renderComp(): DatosRender {
		return this.renderPropio ?? this.definicion.renderComp;
	}

}
