import { Tipo } from './Tipos';
import {
	DatosArma, DatosArmadura, DatosArrojadizo, DatosCama, DatosCerradura, DatosCombate, DatosContenedor, DatosDesarmar, DatosCualidades, DatosInflamable, DatosLuzFeature, DatosLuzItem, DatosMecanismo,
	DatosLectura, DatosNombre, DatosRecoleccion, DatosRender, DatosRomper, DatosTranca, DatosUso
} from '../datos/esquemas/componentes';
import { StatsComp } from './componentes/StatsComp';
import { PosicionLocal } from '../mapa/Posicion';
import { Flag } from '../types/types';
import { VisionComp } from './componentes/VisionComp';
import AIComp from './componentes/AIComp';
import { MovimientoComp } from './componentes/MovimientoComp';
import { InventarioComp } from './componentes/InventarioComp';
import type { Modificador } from './stats/tipos';
import type { EfectoActivo } from './efectos/Efectos';
import type { Actividad } from './actividades/Actividades';

export default class Entidad {
	/** Id de la definición (`pared_tierra`): identifica a la entidad. El nombre visible (`nombreComp`) solo se muestra. */
	public id: string;
	public tipo: Tipo;
	public posicion: PosicionLocal;
	public flags: Set<Flag>;
	/**
	 * Id del terreno en el que se convierte esta entidad al excavarla (por ejemplo, una pared en su piso).
	 * Se valida al cargar los datos; puede no estar en `IdEntidad`.
	 */
	public pisoEquivalente?: string;
	/** Una puerta cerrada: el id del terreno en que se convierte al abrirla (ver `Acciones.abrir`). */
	public abrir?: string;
	/** Una puerta abierta: el id del terreno en que se convierte al cerrarla (ver `Acciones.cerrar`). */
	public cerrar?: string;
	/** Un terreno: cuánto más tarda el próximo turno de quien entra en él (sin el campo, 1). */
	public costoMovimiento?: number;
	/** Un terreno: arde (ver `entidades/fuego/Fuego.ts`). */
	public inflamable?: DatosInflamable;
	/**
	 * Un terreno o un contenedor: cerrado con llave (specs `specs/archivo/cerraduras-y-barreras.md` y `specs/archivo/contenedores.md`; ver
	 * `acciones/Cerraduras.ts`).
	 */
	public cerradura?: DatosCerradura;
	/** Una puerta cerrada que se cierra con llave: el id del terreno con `cerradura` en que se convierte. */
	public cerrarConLlave?: string;
	/** Un terreno: trabado, se destraba solo del lado de la tranca (ver `acciones/puertas.ts`). */
	public tranca?: DatosTranca;
	/** Un terreno: se rompe a golpes (ver `entidades/romper.ts`). */
	public romper?: DatosRomper;
	/** Una feature: un mecanismo que cambia los terrenos de alrededor (ver `acciones/Accionar.ts`). */
	public mecanismo?: DatosMecanismo;
	/** Un terreno o una feature: se desarma (spec `specs/archivo/construccion-y-muebles.md`; ver `construccion/desarmar.ts`). */
	public desarmar?: DatosDesarmar;
	/** Una feature: una cama, en la que dormir descansa más (ver `Necesidades.eficaciaDelDescanso`). */
	public cama?: DatosCama;
	/** Una feature: un contenedor, con los items de su tile adentro (ver `contenedores.ts`). */
	public contenedor?: DatosContenedor;
	/**
	 * Un terreno, una feature o un item (un cadáver): un recurso que se recolecta (ver `recoleccion.ts`, specs
	 * `specs/archivo/herramientas-y-recoleccion.md` y `specs/archivo/fauna-y-caza.md`).
	 */
	public recoleccion?: DatosRecoleccion;
	/**
	 * Un item o una feature: da luz (spec `specs/archivo/luz-y-fuego.md`). Una feature, siempre; un item (`DatosLuzItem`),
	 * encendido y equipado (ver `luces.ts`).
	 */
	public luzComp?: DatosLuzItem | DatosLuzFeature;
	/** Un actor: el id de su facción (ver `Facciones`). */
	public faccion?: string;
	/** Un actor: el id del item que deja al morir (ver `acciones/Morir.ts`). Dato de la definición. */
	public cadaver?: string;
	/** Un item: su peso en kg (el de una unidad). */
	public peso?: number;
	/** Un item: si varias unidades forman una pila (ver `Item.cantidad`). */
	public apilable?: boolean;
	/** Un item: los segundos de juego que tarda en pudrirse (ver `Item.vence`). */
	public perecedero?: number;
	/** Un item: se empuña en la mano principal (ver `equipo.ts`). */
	public armaComp?: DatosArma;
	/** Un item: se lleva puesto en su ranura (ver `equipo.ts`). */
	public armaduraComp?: DatosArmadura;
	/** Un item: se come, se bebe o se usa, y se gasta (ver `acciones/Usar.ts`). */
	public usoComp?: DatosUso;
	/** Un item: se arroja bien, con este daño (ver `distancia.ts`). */
	public arrojadizoComp?: DatosArrojadizo;
	/** Un item: sirve de herramienta, con estas cualidades y su nivel (ver `herramientas.ts`). */
	public cualidades?: DatosCualidades;
	/** Un item: se lee y enseña recetas (un libro, un patrón; ver `lectura.ts`). */
	public lecturaComp?: DatosLectura;
	/** Un actor: los modificadores de sus stats, estado de la instancia (se leen con `Stats`). */
	public modificadores?: Modificador[];
	/** Un actor: los efectos que tiene, estado de la instancia (se manejan con `Efectos`). */
	public efectos?: EfectoActivo[];
	/** Un actor: la acción de varios turnos que está haciendo o que dejó pausada (ver `Actividades`). */
	public actividad?: Actividad;
	/** Un actor: la experiencia de cada skill que practicó, por id (sin la skill, 0). Estado de la instancia (ver `Skills`). */
	public skills?: Record<string, number>;
	/**
	 * Un actor: el id de su raza (`razas.json`), o ninguna. Estado de la instancia: lo que da se lee de los datos (ver
	 * `razas/razas.ts`, spec `specs/archivo/razas.md`).
	 */
	public raza?: string;
	/** Un actor: las necesidades que tiene (ids de `necesidades.json`, ver `Necesidades`). Dato de la definición. */
	public necesidades?: readonly string[];
	/**
	 * Un actor con `necesidades`: cuánto le falta de cada una, por id, en minutos de juego. Estado de la instancia (ver
	 * `Necesidades`).
	 */
	public carencias?: Record<string, number>;
	/** Un actor: las recetas que conoce desde que se crea (ids de `recetas.json`). Dato de la definición. */
	public recetasIniciales?: readonly string[];
	/**
	 * Un actor: las recetas que aprendió (leyendo), en orden. Estado de la instancia (ver `crafteo/conocimiento.ts`, spec
	 * `specs/archivo/aprender-recetas.md`): las iniciales y las de la práctica se deducen.
	 */
	public recetasAprendidas?: string[];
	/**
	 * Solo en la vista de lectura de un ataque arrojado (`vistaDelAtaque` en `distancia.ts`): con ella, la skill del
	 * ataque es la de arrojar y no la del arma de la mano. No es estado ni se guarda.
	 */
	public arrojando?: true;
	/**
	 * Solo en la vista de lectura de una receta (`vistaDelCrafteo` en `crafteo/crafteo.ts`): la skill de la receta, que es la
	 * única de crafteo que aplica (spec `specs/archivo/recetas-y-crafteo.md`, RCD-3). No es estado ni se guarda.
	 */
	public crafteando?: string;

	// COMPONENTES: los datos de cada uno se tipan con los esquemas (`datos/esquemas/componentes.ts`), más el estado
	// de partida de la instancia (`componentes/`).
	public nombreComp: DatosNombre;
	public renderComp?: DatosRender;
	public statsComp?: StatsComp;
	public visionComp?: VisionComp;
	/** Un actor: su ataque y su armadura naturales (solo datos; se leen con `Stats` y `combate.ts`). */
	public combateComp?: DatosCombate;
	public aiComp?: AIComp;
	public movimientoComp?: MovimientoComp;
	public inventarioComp?: InventarioComp;

	public constructor (id?: string, tipo?: Tipo) {
		this.id = id;
		this.tipo = tipo;
		this.flags = new Set();
	}
}
