import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import { EventManager } from '../../utils/event-manager/eventManager';
import { puedeVer } from '../../utils/FOV/FOV';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { sonEnemigos } from '../Facciones';
import { estaOculto, hayLuzEn, revelar } from './emboscada';

/**
 * El turno de un emboscador oculto (IAE-3 de `specs/archivo/51-ia-tactica.md`): no se mueve; si un enemigo está a su lado, lo ataca por sorpresa (el
 * golpe a traición de `specs/archivo/39-sigilo.md`, al revés: no lo esquiva y es crítico), queda a la vista y pasa a `combat`. Devuelve si
 * consumió el turno, o `null` si no está oculto (o lo delata una luz en su tile) y el estado da su paso normal. Lo llaman, antes que nada,
 * los estados tranquilos de los animales y los monstruos: `quieto`, `deambular` y `randomWalk`.
 */
export function emboscar(entidad: Entidad): boolean | null {
	if (estaOculto(entidad) && hayLuzEn(Mapa.obtenerTile(entidad.posicion))) revelar(entidad, 'luz');
	if (!estaOculto(entidad)) return null;
	const presa = EventManager.obtenerCola().find((otro) => (
		otro.posicion && distanciaEntre(entidad.posicion, otro.posicion) === 1 && sonEnemigos(entidad, otro) && puedeVer(entidad, otro)
	));
	if (!presa) return Acciones.esperar(entidad);
	const ia = entidad.aiComp;
	ia.estadoActual = 'combat';
	ia.ultimaPosicionVista = { ...presa.posicion };
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, presa.posicion)) || Acciones.esperar(entidad);
}
