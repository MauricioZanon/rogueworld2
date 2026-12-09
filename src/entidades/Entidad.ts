import { Tipo } from './Tipos';
import { DatosCombate, DatosNombre, DatosRender } from '../datos/esquemas/componentes';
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
	/** Un actor: los modificadores de sus stats, estado de la instancia (se leen con `Stats`). */
	public modificadores?: Modificador[];
	/** Un actor: los efectos que tiene, estado de la instancia (se manejan con `Efectos`). */
	public efectos?: EfectoActivo[];
	/** Un actor: la acción de varios turnos que está haciendo o que dejó pausada (ver `Actividades`). */
	public actividad?: Actividad;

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
