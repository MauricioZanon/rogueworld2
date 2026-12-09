import { Tipo } from './Tipos';
import { DatosArma, DatosArmadura, DatosArrojadizo, DatosCombate, DatosNombre, DatosRender, DatosUso } from '../datos/esquemas/componentes';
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
	/** Un actor: el id de su facción (ver `Facciones`). */
	public faccion?: string;
	/** Un item: su peso en kg (el de una unidad). */
	public peso?: number;
	/** Un item: si varias unidades forman una pila (ver `Item.cantidad`). */
	public apilable?: boolean;
	/** Un item: se empuña en la mano principal (ver `equipo.ts`). */
	public armaComp?: DatosArma;
	/** Un item: se lleva puesto en su ranura (ver `equipo.ts`). */
	public armaduraComp?: DatosArmadura;
	/** Un item: se come, se bebe o se usa, y se gasta (ver `acciones/Usar.ts`). */
	public usoComp?: DatosUso;
	/** Un item: se arroja bien, con este daño (ver `distancia.ts`). */
	public arrojadizoComp?: DatosArrojadizo;
	/** Un actor: los modificadores de sus stats, estado de la instancia (se leen con `Stats`). */
	public modificadores?: Modificador[];
	/** Un actor: los efectos que tiene, estado de la instancia (se manejan con `Efectos`). */
	public efectos?: EfectoActivo[];
	/** Un actor: la acción de varios turnos que está haciendo o que dejó pausada (ver `Actividades`). */
	public actividad?: Actividad;
	/** Un actor: la experiencia de cada skill que practicó, por id (sin la skill, 0). Estado de la instancia (ver `Skills`). */
	public skills?: Record<string, number>;
	/**
	 * Solo en la vista de lectura de un ataque arrojado (`vistaDelAtaque` en `distancia.ts`): con ella, la skill del
	 * ataque es la de arrojar y no la del arma de la mano. No es estado ni se guarda.
	 */
	public arrojando?: true;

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
