import { duracionDeCrafteo } from '../crafteo/crafteo';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { completarReparacion, itemQueLleva, motivoParaNoReparar, requisitosDeReparacion } from '../reparacion';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Reparar un item que lleva, en el inventario o puesto (spec `specs/archivo/54-desgaste-y-reparacion.md`, RPR-3): `item` es su `idInstancia` y
 * `recurso`, el id de su definición (para nombrar la actividad). Como craftear, gasta los componentes al terminar
 * (`completarReparacion`, que avisa con `reparado`) y se pausa sola si le falta algo. No importa `Actividades` (sería un ciclo): solo sus
 * tipos.
 */

const NO_LO_LLEVA = 'You aren\'t carrying it.';

function motivo(actor: Entidad, { item }: OpcionesDeActividad): string | undefined {
	const elItem = itemQueLleva(actor, item);
	return elItem ? motivoParaNoReparar(actor, elItem) : NO_LO_LLEVA;
}

export const REPARAR: DefinicionDeActividad = {
	id: 'reparar',
	larga: true,
	verbo: 'repair',
	gerundio: 'Repairing',
	nombresDe: ({ recurso }) => {
		if (recurso === undefined || !Definiciones.existe(recurso)) return undefined;
		const { nombre } = Definiciones.obtener(recurso).nombreComp;
		return { verbo: `repair the ${ nombre }`, gerundio: `Repairing the ${ nombre }` };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { item }) => {
		const elItem = itemQueLleva(actor, item);
		const requisitos = elItem && requisitosDeReparacion(elItem);
		return requisitos ? duracionDeCrafteo(actor, requisitos) : undefined;
	},
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		// En el último paso pudo cambiar: si ya no se puede, no gasta nada.
		if (motivo(actor, actividad) !== undefined) return;
		completarReparacion(actor, itemQueLleva(actor, actividad.item));
	},
	silenciosaAlTerminar: true,
};
