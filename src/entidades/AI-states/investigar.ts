import { Direcciones } from '../../mapa/Direcciones';
import { distanciaEntre } from '../../mapa/Posicion';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { UMBRAL_DE_SOSPECHA } from '../sigilo';
import { TURNOS_DE_BUSQUEDA } from './BuscandoAI';
import { siguientePaso } from './MeleeCombatAI';
import { cambiarEstado } from './percepcion';

/**
 * Un NPC tranquilo que sospecha va a ver qué fue (SIGR-3 de `specs/archivo/39-sigilo.md`): si está en `idle`, tiene una pista y su sospecha
 * es `UMBRAL_DE_SOSPECHA` o más, da un paso hacia la pista por el camino más corto (abriendo las puertas como siempre) y devuelve
 * si consumió el turno. Al llegar (o si no hay camino) borra la pista y pasa a `searching`, buscando alrededor de ese lugar. Si
 * no tiene nada que investigar, devuelve `null` y el estado da su paso normal. Lo usan `randomWalk`, `quieto`, `rutina` y,
 * salvo en las presas, `deambular`.
 */
export function investigar(entidad: Entidad): boolean | null {
	const ia = entidad.aiComp;
	const pista = ia.pista;
	if (ia.estadoActual !== 'idle' || !pista || ia.sospecha < UMBRAL_DE_SOSPECHA) return null;
	if (distanciaEntre(entidad.posicion, pista) === 0) return llegar(entidad);
	const paso = siguientePaso(entidad, pista);
	if (!paso) return llegar(entidad);
	if (paso.actor) {
		// Alguien está parado en la pista: llegó hasta donde pudo. Si tapa el camino, espera.
		return distanciaEntre(paso.posicion, pista) === 0 ? llegar(entidad) : Acciones.esperar(entidad);
	}
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion)) || Acciones.esperar(entidad);
}

/** Llegó a la pista: la busca ahí (`searching`), actuando con ese estado en este turno. */
function llegar(entidad: Entidad): boolean {
	const ia = entidad.aiComp;
	ia.busqueda = { centro: { ...ia.pista }, turnosRestantes: TURNOS_DE_BUSQUEDA };
	ia.pista = undefined;
	return cambiarEstado(entidad, 'searching');
}
