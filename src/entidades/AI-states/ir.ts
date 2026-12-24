import { Direcciones } from '../../mapa/Direcciones';
import { PosicionLocal, distanciaEntre } from '../../mapa/Posicion';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { siguientePaso } from './MeleeCombatAI';

/** Un paso hacia el destino (abriendo las puertas del camino); si ya llegó, si no hay camino o alguien lo tapa, espera. */
export function ir(entidad: Entidad, destino: PosicionLocal): boolean {
	if (distanciaEntre(entidad.posicion, destino) === 0) {
		return Acciones.esperar(entidad);
	}
	const paso = siguientePaso(entidad, destino);
	if (!paso || paso.actor) {
		return Acciones.esperar(entidad);
	}
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion)) || Acciones.esperar(entidad);
}
