import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { puedeVer } from '../../utils/FOV/FOV';
import Acciones from '../acciones/Acciones';
import { corre, corriendoSiPuede } from '../correr';
import { motivoParaNoDisparar } from '../distancia';
import Entidad from '../Entidad';
import { equipoMejor } from '../equiparseSolo';
import { sonEnemigos } from '../Facciones';
import { dejarDeAtacar } from '../seguidores';
import { jefeDe } from '../registroDeSeguidores';
import AIState from './AIState';
import { DISTANCIA_AL_SEGUIR, RADIO_DE_PROTECCION, correaDe, estaLejos, leSirveCambiar, objetivoDe } from './grupo';
import { finDelTramo } from './ir';
import MeleeCombatAI, { siguientePaso } from './MeleeCombatAI';
import { cambiarEstado, enemigoALaVista, entrarEnCombate } from './percepcion';
import { curarse, reaccionar } from './reflejos';
import { pasoLibreHacia } from './tactica';

/**
 * El estado tranquilo de quien sigue a alguien (`seguidor`, SEO-1 a SEO-5 de `specs/archivo/66-seguidores.md`). En su turno: enfrenta al enemigo que
 * le toca (`leToca`), se cura con lo que lleva, se pone lo mejor que tiene (SEL-6) y hace lo que le ordenaron: ir detrás de su jefe,
 * quedarse en su lugar o ir a atacar a alguien.
 */
export default class SeguidorAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		const jefe = jefeDe(entidad);
		if (!jefe?.posicion || !entidad.seguidor) return Acciones.esperar(entidad);
		if (entidad.seguidor.orden === 'atacar') {
			if (sabeDondeEsta(entidad)) return cambiarEstado(entidad, 'combat');
			dejarDeAtacar(entidad);
		}
		const enemigo = estaLejos(entidad) ? null : enemigoALaVista(entidad);
		if (enemigo) return entrarEnCombate(entidad, enemigo);
		const curo = curarse(entidad);
		if (curo !== null) return curo;
		const mejor = equipoMejor(entidad);
		if (mejor && Acciones.equipar(entidad, mejor)) return true;
		return hacerLoSuyo(entidad, jefe);
	}

}

/** Sin nadie a quien enfrentar: vuelve a su lugar o se acerca a su jefe; si ya está, espera sin ponerse en el medio. */
function hacerLoSuyo(entidad: Entidad, jefe: Entidad): boolean {
	const { orden, lugar } = entidad.seguidor;
	if (orden === 'esperar') {
		return lugar && distanciaEntre(entidad.posicion, lugar) > 0 ? caminar(entidad, lugar) : Acciones.esperar(entidad);
	}
	return seguirA(entidad, jefe);
}

/** Va detrás de su jefe hasta estar cerca, corriendo si él corre. */
export function seguirA(entidad: Entidad, jefe: Entidad): boolean {
	const distancia = distanciaEntre(entidad.posicion, jefe.posicion);
	if (distancia <= 1 || (distancia <= DISTANCIA_AL_SEGUIR && puedeVer(entidad, jefe))) return Acciones.esperar(entidad);
	return corre(jefe) ? corriendoSiPuede(entidad, () => caminar(entidad, jefe.posicion)) : caminar(entidad, jefe.posicion);
}

/**
 * Un paso hacia ahí, abriendo las puertas del camino. Si alguien le cierra el paso, cambia con él si es un compañero y le sirve
 * (`leSirveCambiar`) o lo rodea; si no puede, espera.
 */
export function caminar(entidad: Entidad, destino: PosicionLocal): boolean {
	const tramo = finDelTramo(entidad, destino);
	const paso = siguientePaso(entidad, tramo);
	if (!paso) return Acciones.esperar(entidad);
	if (!paso.actor || leSirveCambiar(entidad, paso.actor)) return darPaso(entidad, paso) || Acciones.esperar(entidad);
	const alrededor = rodeo(entidad, tramo);
	return (!!alrededor && darPaso(entidad, alrededor)) || Acciones.esperar(entidad);
}

/** El paso hacia el lugar libre más cercano a ese destino, si lo acerca. */
function rodeo(entidad: Entidad, destino: PosicionLocal): Tile | null {
	const cuantoFalta = distanciaEntre(entidad.posicion, destino);
	const candidatos = Direcciones.TODAS
		.map((direccion) => Mapa.obtenerTile(destino, direccion))
		.filter((tile) => tile.estaLibre(entidad))
		.sort((a, b) => distanciaEntre(a.posicion, entidad.posicion) - distanciaEntre(b.posicion, entidad.posicion));
	for (const tile of candidatos.slice(0, 2)) {
		const paso = cuantoFalta > 1 ? pasoLibreHacia(entidad, tile) : null;
		if (paso) return paso;
	}
	return null;
}

function darPaso(entidad: Entidad, tile: Tile): boolean {
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, tile.posicion));
}

/** Si el que tiene que atacar a alguien lo ve (y anota dónde está) o recuerda dónde lo vio (SEO-5). */
function sabeDondeEsta(entidad: Entidad): boolean {
	const objetivo = objetivoDe(entidad);
	if (!objetivo) return false;
	if (puedeVer(entidad, objetivo)) entidad.aiComp.ultimaPosicionVista = { ...objetivo.posicion };
	return !!entidad.aiComp.ultimaPosicionVista;
}

/**
 * El estado de pelea o de búsqueda de quien sigue a alguien: hace lo del estado de sus datos (un arquero dispara, un mago lanza) sin alejarse
 * de su jefe más de lo que su orden le deja (`correaDe`). Si se alejó, o si perdió de vista al enemigo, deja la pelea y vuelve: no lo busca.
 */
export class ConCorreaAI implements AIState {

	public constructor(private readonly base: AIState) {}

	public actuar(entidad: Entidad): boolean {
		const jefe = jefeDe(entidad);
		if (!jefe || !entidad.seguidor) return this.base.actuar(entidad);
		if (entidad.seguidor.orden === 'atacar') return this.atacar(entidad);
		if (estaLejos(entidad)) {
			olvidar(entidad);
			return hacerLoSuyo(entidad, jefe);
		}
		const enemigo = enemigoALaVista(entidad);
		if (enemigo) return this.pelear(entidad, enemigo);
		const correa = correaDe(entidad);
		const recuerdo = entidad.aiComp.ultimaPosicionVista;
		const vaABuscarlo = entidad.aiComp.estadoActual === 'combat' && recuerdo && correa && distanciaEntre(recuerdo, correa.centro) <= correa.enfrenta;
		if (vaABuscarlo) return this.base.actuar(entidad);
		entidad.aiComp.ultimaPosicionVista = undefined;
		return cambiarEstado(entidad, 'idle');
	}

	/** Protegiendo y cuerpo a cuerpo, solo se acerca por donde no se aleja del jefe (SEO-4); si no, como siempre. */
	private pelear(entidad: Entidad, enemigo: Entidad): boolean {
		if (entidad.seguidor.orden !== 'proteger' || !(this.base instanceof MeleeCombatAI)) return this.base.actuar(entidad);
		const reaccion = reaccionar(entidad);
		if (reaccion !== null) return reaccion;
		if (distanciaEntre(entidad.posicion, enemigo.posicion) === 1) return darPaso(entidad, Mapa.obtenerTile(enemigo.posicion));
		const { posicion } = jefeDe(entidad);
		const lugares = Direcciones.TODAS
			.map((direccion) => Mapa.obtenerTile(enemigo.posicion, direccion))
			.filter((tile) => tile.estaLibre(entidad) && distanciaEntre(tile.posicion, posicion) <= RADIO_DE_PROTECCION)
			.sort((a, b) => distanciaEntre(a.posicion, entidad.posicion) - distanciaEntre(b.posicion, entidad.posicion));
		for (const lugar of lugares) {
			const paso = pasoLibreHacia(entidad, lugar);
			if (paso && distanciaEntre(paso.posicion, posicion) <= RADIO_DE_PROTECCION) return darPaso(entidad, paso) || Acciones.esperar(entidad);
		}
		return Acciones.esperar(entidad);
	}

	/** La orden `atacar` (SEO-5): mientras sepa dónde está, va; muerto o perdido, vuelve a la orden de antes. */
	private atacar(entidad: Entidad): boolean {
		if (entidad.aiComp.estadoActual !== 'combat' || !sabeDondeEsta(entidad)) {
			dejarDeAtacar(entidad);
			return cambiarEstado(entidad, 'idle');
		}
		const objetivo = objetivoDe(entidad);
		// Uno que todavía no es su enemigo: `bump` no lo atacaría. Con el primer golpe, lo es.
		if (sonEnemigos(entidad, objetivo) || !puedeVer(entidad, objetivo)) return this.base.actuar(entidad);
		const tile = Mapa.obtenerTile(objetivo.posicion);
		if (!motivoParaNoDisparar(entidad, tile)) return Acciones.disparar(entidad, tile);
		if (distanciaEntre(entidad.posicion, objetivo.posicion) === 1) return Acciones.atacar(entidad, tile);
		return caminar(entidad, objetivo.posicion);
	}

}

/** Deja la pelea sin actuar: el turno lo usa para volver. */
function olvidar(entidad: Entidad): void {
	const ia = entidad.aiComp;
	ia.estadoActual = 'idle';
	ia.agresores = undefined;
	ia.enManada = undefined;
	ia.ultimaPosicionVista = undefined;
	ia.busqueda = undefined;
}
