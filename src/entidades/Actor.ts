import {
	DatosAbreSellos, DatosCombate, DatosComercio, DatosContrato, DatosDomable, DatosGanado, DatosGuarda, DatosIA, DatosMaestro, DatosMontura, DatosPosada, DatosProduce, DatosRender
} from '../datos/esquemas/componentes';
import type { DatosJefe } from '../datos/esquemas/definiciones';
import { PosicionLocal } from '../mapa/Posicion';
import { Flag } from '../types/types';
import AIComp from './componentes/AIComp';
import { MovimientoComp } from './componentes/MovimientoComp';
import { InventarioComp } from './componentes/InventarioComp';
import { HPStats, StatsComp } from './componentes/StatsComp';
import { VisionComp } from './componentes/VisionComp';
import { ConjuntoInmutable } from './congelarDefinicion';
import Definiciones from './Definiciones';
import type { EfectoActivo } from './efectos/Efectos';
import type { Actividad } from './actividades/Actividades';
import type { RegionPos } from '../mapa/locaciones/regiones';
import type { EncargoActivo, EncargosTomados } from './encargos/tipos';
import type { NotaDelMapa } from './mapaDelMundo/notas';
import type { Enciclopedia, RasgoDescubierto } from './enciclopedia/conocimiento';
import Entidad from './Entidad';
import { RegistroDeRazas } from './razas/RegistroDeRazas';
import { Atributo, Modificador, Stats, esAtributo } from './stats/stats';
import { Tipo } from './Tipos';
import type { Recluta } from '../mapa/locaciones/compañia';
import type { Confianza } from './domar';
import type { EstadoDelGanado } from './ganado';
import type { Seguidor } from './seguidores';
import { flagsConTraits, ordenarTraits, traitsDe } from './traits/traits';
import { RegistroDeTrasfondos } from './trasfondos/RegistroDeTrasfondos';
import type { VueltaALaAldea } from './volverALaAldea';

/** Lo que se puede elegir al crear un actor (la creación de personaje: `specs/archivo/28-creacion-de-personaje.md`). */
export type OpcionesDeActor = {
	/** El id de su raza (`razas.json`, spec `specs/archivo/26-razas.md`). Sin ella, no tiene. */
	raza?: string,
	/** Los ids de los traits que eligió (`traits.json`, spec `specs/archivo/27-traits.md`). Sin ellos, solo los innatos de su raza. */
	traits?: readonly string[],
	/** La diferencia elegida con la base de cada atributo (`{ STR: 2 }`, CRP-1). Sin ella, la base de la definición. */
	atributos?: Readonly<Partial<Record<Atributo, number>>>,
	/** El id de su trasfondo (`trasfondos.json`, CRP-1). Sin él, no tiene. */
	trasfondo?: string,
	/** Su nombre propio (CRP-1). */
	nombre?: string,
};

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
	/** Los hechizos que aprendió, en orden (ver `magia/conocimiento.ts`): los de su trasfondo se deducen. */
	public hechizosAprendidos: string[] = [];
	/** El id de su raza, si tiene una (ver `razas/razas.ts`): se da al crearlo y no cambia. */
	public readonly raza?: string;
	/**
	 * Los ids de los traits que eligió, en el orden de los datos (ver `traits/traits.ts`): se dan al crearlo y no cambian en
	 * el juego; solo el menú de debug los cambia, con `cambiarTraits`.
	 */
	public traits: readonly string[] = [];
	/**
	 * La diferencia elegida con la base de cada atributo, sin ceros (ver `Stats`): se da al crearlo y no cambia en el juego;
	 * solo el menú de debug la cambia, con `cambiarAtributos`.
	 */
	public atributos: Readonly<Partial<Record<Atributo, number>>> = {};
	/** El id de su trasfondo, si tiene uno (ver `trasfondos/trasfondos.ts`): se da al crearlo y no cambia. */
	public readonly trasfondo?: string;
	/** Su nombre, si tiene uno (el jugador, los aldeanos): se da al crearlo. */
	public readonly nombrePropio?: string;
	/**
	 * Su reputación con cada facción, por id, solo la que difiere de la base de los datos (ver `reputacion.ts`, spec
	 * `specs/archivo/reputacion-bidireccional.md`): con `UMBRAL_HOSTIL` o menos, la facción es hostil con él; con `UMBRAL_ALIADO` o más, aliada.
	 */
	public reputacion: Record<string, number> = {};
	/** Las regiones de las locaciones de las que oyó hablar, en orden (ver `mapaDelMundo/conocimiento.ts`, MAPC-3 de `specs/archivo/33-mapa-del-mundo.md`). */
	public rumores: RegionPos[] = [];
	/** Las regiones de las locaciones de las que sabe la variante, en orden (ver `mapaDelMundo/variantes.ts`, VARI-1 de `specs/archivo/47-variantes-de-locaciones.md`). */
	public variantesConocidas: RegionPos[] = [];
	/** Los encargos que tomó y no cobró ni falló, en orden (ver `encargos/encargos.ts`, ENR-1 de `specs/archivo/59-encargos.md`). */
	public encargos: EncargoActivo[] = [];
	/** Los encargos que ya tomó de cada aldea en la última semana, por la clave de su región (ENR-1): no se le ofrecen de nuevo. */
	public encargosTomados: EncargosTomados = {};
	/** Sus notas en el mapa del mundo, a lo sumo una por chunk (ver `mapaDelMundo/notas.ts`, MAPN-1). */
	public notas: NotaDelMapa[] = [];
	/** Los chunks de la superficie que descubrió en el mapa del mundo, por clave (ver `mapaDelMundo/descubiertos.ts`). */
	public chunksDescubiertos = new Set<string>();
	/** El jugador: lo que vio, para la enciclopedia (ver `enciclopedia/conocimiento.ts`, ENCC-1 de `specs/archivo/25-ayuda-en-el-juego.md`). Un NPC no la tiene. */
	public enciclopedia?: Enciclopedia;
	/** El maná actual, si no está lleno (ver `magia/mana.ts`, MAN-2 de `specs/archivo/34-mana-y-hechizos.md`). */
	public mana?: number;
	/** Si anda sigiloso (ver `sigilo.ts`, SIGA-1 de `specs/archivo/39-sigilo.md`). */
	public sigiloso?: true;
	/** La stamina actual, si no está llena (ver `stamina.ts`, STM-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). */
	public stamina?: number;
	/** El daño de cada parte de su cuerpo, solo las dañadas (ver `cuerpo.ts`, PCG-2 de `specs/archivo/50-partes-del-cuerpo.md`). */
	public partes?: Record<string, number>;
	/** Cuánto le duele, de 0 a 100, si le duele algo (ver `dolor.ts`, DLR-1 de la misma spec). */
	public dolor?: number;
	/** Si corre (ver `correr.ts`, CORR-1 de la misma spec). */
	public corriendo?: true;
	/** La montura que está montando, fuera del mapa mientras tanto (ver `monturas.ts`, MONM-1 de `specs/archivo/43-monturas-y-carros.md`). */
	public montando?: Entidad;
	/** Dónde está el bote en el que va y el seguidor que lleva (ver `botes.ts`, BOT-2 y BOT-5 de `specs/archivo/67-pesca-y-botes.md`). */
	public navegando?: PosicionLocal;
	public pasajero?: Entidad;
	/** El `idInstancia` de su dueño, si es una montura con dueño (MONM-1). */
	public dueño?: number;
	/** A quién sigue, con qué orden y con cuánta lealtad (ver `seguidores.ts`, SEG-2 de `specs/archivo/66-seguidores.md`). */
	public seguidor?: Seguidor;
	/** Cuánto confía en el jugador (ver `domar.ts`, DOM-3 de `specs/archivo/68-domar-y-criar.md`). */
	public confianza?: Confianza;
	/** Un animal de corral manso: lo que comió y lo que tiene para dar (ver `ganado.ts`, GAN-2 de la misma spec). */
	public corral?: EstadoDelGanado;
	/** Un animal que nació en el corral: cuándo, en ms de juego (GAN-3). */
	public nacioEn?: number;
	/** Atado: no hace nada hasta que lo liberan (SEC-4 y SEC-5 de la misma spec). */
	public atado?: true;
	/** Vuelve a una aldea (ver `volverALaAldea.ts`, SEG-11 de la misma spec). */
	public vuelve?: VueltaALaAldea;
	/** El día en que el jugador trató con él por última vez (SEG-8 de la misma spec). */
	public ultimoTrato?: number;
	/** Un vecino: quién se ofrece en su aldea (SEC-2 de la misma spec). */
	public recluta?: Recluta;
	/** Dónde está el carro que arrastra (CAR-1). */
	public arrastrando?: PosicionLocal;
	/** Un animal de la fauna: la clave del chunk que lo pobló, su zona de cría (RNF-1 de `specs/archivo/53-renovacion-del-mundo.md`). */
	public origen?: string;
	/** Un enemigo que puso la fábrica de una locación: la región de ella (ENG-3 de `specs/archivo/59-encargos.md`). */
	public locacion?: RegionPos;
	/** Quien se regenera: cuándo recibió por última vez daño de lo que se lo impide, en ms de juego (CRR-4 de `specs/archivo/61-criaturas.md`; ver `rasgos.ts`). */
	public ultimoFuegoEn?: number;
	/** Quien se regenera: cuándo se avisó por última vez que se cura. No se guarda. */
	public seCuroEn?: number;
	/** Quien aterra: el jugador ya tiró al verlo (CRR-6 de la misma spec; ver `terror.ts`). */
	public yaAterro?: boolean;
	/** El jugador: los rasgos que descubrió de cada criatura, por el id de su definición (CRU-1; ver `enciclopedia/conocimiento.ts`). */
	public rasgosDescubiertos?: Record<string, RasgoDescubierto[]>;
	/** Un mercader: cuándo repuso su mercadería por última vez, en ms de juego (RNM-1 de la misma spec). */
	public repuestoEn?: number;
	/** Un mercader: lo que vuelve a tener al reponer (RNM-1): los ids y cantidades de sus datos, con las monedas de su nivel. */
	public mercanciaInicial?: Record<string, number>;
	/** El color de fondo de esta instancia, si la definición tiene uno. */
	public readonly colorFondoPropio?: string;
	private readonly renderPropio?: DatosRender;
	/** Los flags con lo que cambian sus traits, calculados para esa versión de los datos (ver `flags`). */
	private flagsPropios?: { version: number, de: Set<Flag>, flags: Set<Flag> };

	/**
	 * Con `raza`, lanza `Raza desconocida: <id>` si no existe; con `traits`, `Trait desconocido: <id>` si uno no existe (se
	 * guardan en el orden de los datos y sin repetir); con `atributos`, `Atributo desconocido: <stat>` si uno no es un atributo
	 * (los ceros no se guardan); con `trasfondo`, `Trasfondo desconocido: <id>` si no existe.
	 */
	public constructor(idDefinicion: string, idInstancia: number, colorFondoPropio?: string, opciones: OpcionesDeActor = {}) {
		const { raza, traits = [], atributos = {}, trasfondo, nombre } = opciones;
		this.idDefinicion = idDefinicion;
		this.idInstancia = idInstancia;
		// La raza, los traits y los atributos, antes que la salud: la vida máxima puede depender de ellos.
		if (raza !== undefined) {
			RegistroDeRazas.obtener(raza);
			this.raza = raza;
		}
		if (traits.length > 0) {
			this.traits = ordenarTraits(traits);
		}
		const elegidos = Object.entries(atributos).filter(([, valor]) => valor !== 0);
		elegidos.forEach(([stat, valor]) => {
			if (!esAtributo(stat as Atributo)) throw new Error(`Atributo desconocido: ${ stat }`);
			if (!Number.isInteger(valor)) throw new Error(`Atributo no entero: ${ stat } ${ valor }`);
		});
		if (elegidos.length > 0) {
			this.atributos = Object.freeze(Object.fromEntries(elegidos));
		}
		if (trasfondo !== undefined) {
			RegistroDeTrasfondos.obtener(trasfondo);
			this.trasfondo = trasfondo;
		}
		if (nombre !== undefined) {
			this.nombrePropio = nombre;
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

	/**
	 * Los de su definición con los que agregan y quitan sus traits (TRA-4 de `specs/archivo/27-traits.md`): inmutables, como los de la
	 * definición. Sin traits que cambien flags, el mismo conjunto de la definición.
	 */
	public get flags(): Set<Flag> {
		const deLaDefinicion = this.definicion.flags;
		if (this.raza === undefined && this.traits.length === 0) return deLaDefinicion;
		const cache = this.flagsPropios;
		if (cache && cache.version === Definiciones.version && cache.de === deLaDefinicion) return cache.flags;
		const conTraits = flagsConTraits(deLaDefinicion, traitsDe(this));
		const flags = conTraits ? new ConjuntoInmutable(conTraits) : deLaDefinicion;
		this.flagsPropios = { version: Definiciones.version, de: deLaDefinicion, flags };
		return flags;
	}

	/**
	 * Reemplaza sus traits, sin las reglas de la elección (DBGJ-10 de `specs/archivo/menu-de-debug.md`): en el orden de los datos y sin
	 * repetir. Los flags se recalculan. Lanza `Trait desconocido: <id>` si uno no existe.
	 */
	public cambiarTraits(ids: readonly string[]): void {
		this.traits = ordenarTraits([...new Set(ids)]);
		this.flagsPropios = undefined;
	}

	/**
	 * Reemplaza la diferencia elegida con la base de los atributos (DBGJ-5 de `specs/archivo/menu-de-debug.md`), sin ceros. Lanza un
	 * error con un atributo desconocido o un valor que no es entero, como el constructor.
	 */
	public cambiarAtributos(atributos: Partial<Record<Atributo, number>>): void {
		const elegidos = Object.entries(atributos).filter(([, valor]) => valor !== 0);
		elegidos.forEach(([stat, valor]) => {
			if (!esAtributo(stat as Atributo)) throw new Error(`Atributo desconocido: ${ stat }`);
			if (!Number.isInteger(valor)) throw new Error(`Atributo no entero: ${ stat } ${ valor }`);
		});
		this.atributos = Object.freeze(Object.fromEntries(elegidos));
	}

	public get faccion(): string | undefined {
		return this.definicion.faccion;
	}

	/** El id de su cuerpo (ver `cuerpo.ts`). */
	public get cuerpo(): string | undefined {
		return this.definicion.cuerpo;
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

	/** Los hechizos que conoce desde que se crea (ver `magia/conocimiento.ts`). */
	public get hechizosIniciales(): readonly string[] | undefined {
		return this.definicion.hechizosIniciales;
	}

	public get combateComp(): DatosCombate | undefined {
		return this.definicion.combateComp;
	}

	/** Si compra y vende: un mercader (ver `comercio.ts`). */
	public get comercio(): DatosComercio | undefined {
		return this.definicion.comercio;
	}

	/** Si enseña recetas o skills: un maestro (ver `maestros.ts`). */
	public get maestro(): DatosMaestro | undefined {
		return this.definicion.maestro;
	}

	/** Si alquila las camas de su posada (ver `posada.ts`). */
	public get posada(): DatosPosada | undefined {
		return this.definicion.posada;
	}

	/** Si puede seguir a alguien: lo que cuesta, lo que cobra y con cuánta lealtad empieza (ver `seguidores.ts`). */
	public get contrato(): DatosContrato | undefined {
		return this.definicion.contrato;
	}

	/** Si se amansa con comida: lo que le gusta y cuánta confianza le da (ver `domar.ts`). */
	public get domable(): DatosDomable | undefined {
		return this.definicion.domable;
	}

	/** Si es un animal de corral: lo que come y su cría (ver `ganado.ts`). */
	public get ganado(): DatosGanado | undefined {
		return this.definicion.ganado;
	}

	/** Lo que da en el corral. */
	public get produce(): DatosProduce | undefined {
		return this.definicion.produce;
	}

	/** Si le abre los sellos de su torre a quien confía (ver `sellos.ts`). */
	public get abreSellos(): DatosAbreSellos | undefined {
		return this.definicion.abreSellos;
	}

	/** Si cuida un lugar: el estado `guardian`. */
	public get guarda(): DatosGuarda | undefined {
		return this.definicion.guarda;
	}

	/** Lo que dice al saludar; sin saludos, no habla. */
	public get saludos(): readonly string[] | undefined {
		return this.definicion.saludos;
	}

	/** Si se monta: cuánto acelera, cuánto carga y cuánto vale (ver `monturas.ts`). */
	public get montura(): DatosMontura | undefined {
		return this.definicion.montura;
	}

	/** El item que deja al morir, si deja uno. */
	public get jefe(): DatosJefe | undefined {
		return this.definicion.jefe;
	}

	public get cadaver(): string | undefined {
		return this.definicion.cadaver;
	}

	public get renderComp(): DatosRender {
		return this.renderPropio ?? this.definicion.renderComp;
	}

}
