import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionGlobal, PosicionLocal, distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { aStar } from '../../utils/path-finding/AStar';
import Acciones from '../acciones/Acciones';
import { atravesarPara } from '../acciones/atravesar';
import Entidad from '../Entidad';
import { esPeligroso } from '../transitabilidad';
import AIState from './AIState';
import { sonEnemigos } from '../Facciones';
import { cambiarEstado, enemigoALaVista } from './percepcion';
import { leSirveCambiar, tilesEnLaMira } from './grupo';
import { TURNOS_DE_BUSQUEDA } from './BuscandoAI';
import { debeAcechar, pasoDeAcecho, retirarseConLaManada } from './manada';
import { reaccionar } from './reflejos';
import { DISTANCIA_DE_RESPIRO, MAX_NODOS_PERSECUCION, aliadosEnCombate, leConvieneRetroceder, pasoParaAlejarse, pasoParaRodear, tapaAUnAliado } from './tactica';

export { MAX_NODOS_PERSECUCION };

/**
 * Combate cuerpo a cuerpo (`meleeCombat`): persigue al enemigo visible más cercano (`enemigoALaVista`) y lo ataca.
 * - Si ve uno, recuerda dónde está (`aiComp.ultimaPosicionVista`): si está adyacente lo ataca y, si no, da un paso
 *   hacia él por el camino más corto o, con aliados peleando a la vista, para rodearlo (`pelearEnGrupo`).
 * - Si no ve a ninguno, va hasta la última posición donde vio uno. Si llega (o no hay camino) y no ve a nadie, pasa
 *   a `searching`, que lo busca alrededor de ese lugar (`aiComp.busqueda`).
 * - Si caza en manada, acecha hasta que los suyos se juntan, y se retira con ellos (`manada.ts`).
 * - Si otro actor le bloquea el paso, lo ataca si es un enemigo; si no (un aliado o un neutral), espera.
 * Antes que nada se cura si lo necesita o huye si le queda poca vida (`reaccionar`, spec `specs/archivo/14-ia-ampliada.md`).
 */
export default class MeleeCombatAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		return reaccionar(entidad) ?? perseguir(entidad);
	}

}

/**
 * El turno de `meleeCombat` sin las reacciones (ADI-4): perseguir al enemigo visible más cercano y atacarlo, o ir a
 * buscarlo adonde lo vio. Los otros estados de combate lo usan cuando no pueden hacer lo suyo.
 */
export function perseguir(entidad: Entidad): boolean {
	const ia = entidad.aiComp;
	const enemigo = enemigoALaVista(entidad);
	if (enemigo) {
		ia.ultimaPosicionVista = { ...enemigo.posicion };
	}
	if (retirarseConLaManada(entidad)) return cambiarEstado(entidad, 'flee');
	if (enemigo && debeAcechar(entidad, enemigo)) {
		const alrededor = pasoDeAcecho(entidad, enemigo);
		return alrededor ? irA(entidad, alrededor) : Acciones.esperar(entidad);
	}
	const aliados = enemigo && distanciaEntre(entidad.posicion, enemigo.posicion) > 1 ? aliadosEnCombate(entidad) : [];
	if (aliados.length) return pelearEnGrupo(entidad, enemigo, aliados);
	const destino = ia.ultimaPosicionVista;
	const paso = destino && distanciaEntre(entidad.posicion, destino) > 0
		? siguientePaso(entidad, destino)
		: null;

	if (!paso) {
		if (enemigo) {
			// Lo ve pero no encuentra el camino: no lo da por perdido.
			return Acciones.esperar(entidad);
		}
		ia.busqueda = { centro: { ...(destino ?? entidad.posicion) }, turnosRestantes: TURNOS_DE_BUSQUEDA };
		ia.ultimaPosicionVista = undefined;
		return cambiarEstado(entidad, 'searching');
	}
	if (paso.actor && !sonEnemigos(entidad, paso.actor)) {
		return cambiarConElDelPaso(entidad, paso) || Acciones.esperar(entidad);
	}
	// Si en el paso hay un enemigo (el perseguido u otro), `bump` lo ataca.
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion));
}

/**
 * El paso de quien ve a su enemigo, no está a su lado y tiene aliados peleando (`specs/archivo/51-ia-tactica.md`):
 * - agitado, con un aliado al lado del enemigo, retrocede hasta `DISTANCIA_DE_RESPIRO` y espera a recuperar el aliento (IAT-1);
 * - va al tile que le conviene para rodearlo (`tileParaRodear`, IAR-2);
 * - si no llega a ninguno (el pasillo está tapado, los ocho están ocupados), se acerca por el camino más corto hasta donde puede, sin
 *   dejar sin camino a un aliado que sí llega, y espera un hueco.
 */
function pelearEnGrupo(entidad: Entidad, enemigo: Entidad, aliados: Entidad[]): boolean {
	if (leConvieneRetroceder(entidad, enemigo, aliados)) {
		const lejos = distanciaEntre(entidad.posicion, enemigo.posicion) >= DISTANCIA_DE_RESPIRO;
		const atras = lejos ? null : pasoParaAlejarse(entidad, [enemigo]);
		return atras ? irA(entidad, atras) : Acciones.esperar(entidad);
	}
	const alrededor = pasoParaRodear(entidad, enemigo, { aliados });
	if (alrededor) return irA(entidad, alrededor);
	const paso = siguientePaso(entidad, enemigo.posicion);
	if (paso?.actor && cambiarConElDelPaso(entidad, paso)) return true;
	if (!paso || (paso.actor ? !sonEnemigos(entidad, paso.actor) : tapaAUnAliado(entidad, paso, enemigo, aliados))) {
		return Acciones.esperar(entidad);
	}
	return irA(entidad, paso);
}

/** Cambia de lugar con el compañero que le cierra el paso, si no está peleando (SEM-1 de `specs/archivo/66-seguidores.md`). Devuelve si lo hizo. */
function cambiarConElDelPaso(entidad: Entidad, paso: Tile): boolean {
	return leSirveCambiar(entidad, paso.actor) && irA(entidad, paso);
}

function irA(entidad: Entidad, tile: Tile): boolean {
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, tile.posicion));
}

/**
 * El tile adyacente por el que sigue el camino más corto hacia `destino`, o `null` si no lo hay. El camino puede pasar por
 * las puertas que la entidad atraviesa (`comoAtravesar`, spec `specs/archivo/20-cerraduras-y-barreras.md`, IAB-4): `bump` las abre, les abre
 * la cerradura con la llave, las destraba o las golpea hasta romperlas. No pasa por tiles que queman, salvo el
 * destino (FUE-2 de `specs/archivo/16-luz-y-fuego.md`: ahí está el enemigo, al que ataca sin entrar).
 */
export function siguientePaso(entidad: Entidad, destino: PosicionLocal): Tile | null {
	const origen = entidad.posicion;
	if (distanciaEntre(origen, destino) === 1) {
		return Mapa.obtenerTile(destino);
	}
	const tileDestino = Mapa.obtenerTile(destino);
	const buscar = (evitar?: ReadonlySet<Tile>): PosicionGlobal[] | null => aStar(obtenerGlobal(origen), obtenerGlobal(destino), {
		maxNodos: MAX_NODOS_PERSECUCION,
		atravesar: atravesarPara(entidad),
		puedePasar: (tile) => tile === tileDestino || (!esPeligroso(entidad, tile) && !evitar?.has(tile)),
		actor: entidad,
	});
	// El paso de un arquero de su grupo, solo si no hay otro camino (SEO-8 de `specs/archivo/66-seguidores.md`).
	const mira = tilesEnLaMira(entidad);
	const camino = (mira.size > 0 && buscar(mira)) || buscar();
	return camino ? Mapa.obtenerTile(obtenerLocal(camino[0])) : null;
}
