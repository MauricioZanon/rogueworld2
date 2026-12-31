import { Direcciones } from '../../mapa/Direcciones';
import { distanciaEntre as distancia } from '../../mapa/Posicion';
import { comoAtravesar } from '../acciones/puertas';
import { puedeCambiarDeLugar } from '../acciones/CambiarDeLugar';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { esPeligroso, puedePisar } from '../transitabilidad';
import { Vigilancia } from '../componentes/MovimientoComp';
import { Eventos } from '../../utils/eventos/Eventos';
import { Interrupcion, buscarInterrupcion, observar, rezagadoNuevo } from '../vigilancia';
import AIState from './AIState';

export default class PlayerAI implements AIState {

	/**
	 * Da el próximo paso de `movimientoComp.path`. Descarta el camino sin atacar ni consumir el turno (el
	 * `EventManager` vuelve a esperar el input) si el paso no es adyacente, está ocupado por un actor o es
	 * intransitable, o si desde el turno anterior apareció un enemigo a la vista o el jugador recibió daño. Si el paso
	 * es una puerta cerrada que puede abrir (o abrirle la cerradura con su llave, o destrabarla de su lado), lo hace
	 * (consume el turno) y da el paso en los turnos siguientes. Si lo
	 * interrumpe un enemigo, el daño o un fuego en el próximo paso (que no es el destino), emite `caminoInterrumpido`
	 * con el motivo.
	 */
	public actuar(entidad: Entidad): boolean {
		const path = entidad.movimientoComp.path;
		const { interrupcion, rezagado } = this.buscarInterrupcion(entidad);
		if (interrupcion) {
			Eventos.emitir('caminoInterrumpido', { actor: entidad, ...interrupcion });
			return this.descartarCamino(entidad);
		}
		// Uno de los que lo siguen quedó lejos (SEM-4 de `specs/archivo/66-seguidores.md`).
		if (rezagado) {
			Eventos.emitir('caminoInterrumpido', { actor: entidad, rezagado });
			return this.descartarCamino(entidad);
		}
		// Un paso igual a la posición actual no es un movimiento.
		while (path.length && distancia(entidad.posicion, path[0].posicion) === 0) {
			path.shift();
		}
		if (!path.length) {
			// El camino terminaba en el propio tile: el jugador espera un turno.
			return Acciones.esperar(entidad);
		}

		const siguiente = path[0];
		if (distancia(entidad.posicion, siguiente.posicion) !== 1 || (siguiente.actorVisible && !puedeCambiarDeLugar(entidad, siguiente))) {
			return this.descartarCamino(entidad);
		}
		const forma = comoAtravesar(entidad, siguiente);
		if (forma && forma !== 'romper') {
			// Abrir la puerta, su cerradura o su tranca consume el turno (`bump` lo hace); el paso queda para después (IAB-4 de
			// `specs/archivo/20-cerraduras-y-barreras.md`).
			const direccion = Direcciones.obtenerDireccionDesde(entidad.posicion, siguiente.posicion);
			return Acciones.bump(entidad, direccion) || this.descartarCamino(entidad);
		}
		if (!puedePisar(entidad, siguiente.terrenoEfectivo)) {
			return this.descartarCamino(entidad);
		}
		// El fuego se propagó al camino: no lo cruza sin que el jugador lo decida (FUE-4 de `specs/archivo/16-luz-y-fuego.md`).
		if (esPeligroso(entidad, siguiente) && path.length > 1) {
			Eventos.emitir('caminoInterrumpido', { actor: entidad, fuego: true });
			return this.descartarCamino(entidad);
		}
		path.shift();
		const direccion = Direcciones.obtenerDireccionDesde(entidad.posicion, siguiente.posicion);
		return Acciones.bump(entidad, direccion) || this.descartarCamino(entidad);
	}

	private descartarCamino(entidad: Entidad): false {
		entidad.movimientoComp.path = [];
		entidad.movimientoComp.vigilancia = undefined;
		return false;
	}

	/**
	 * Compara lo que ve el jugador ahora con lo que veía al empezar su turno anterior en este mismo camino, y lo
	 * guarda para el próximo (ver `vigilancia.ts`). Un enemigo que ya estaba a la vista al hacer clic no interrumpe.
	 * En el primer turno de un camino solo se guarda.
	 */
	private buscarInterrupcion(entidad: Entidad): { interrupcion: Interrupcion | null, rezagado?: Entidad } {
		const movimiento = entidad.movimientoComp;
		const anterior = movimiento.vigilancia?.path === movimiento.path ? movimiento.vigilancia : undefined;
		const actual: Vigilancia = { path: movimiento.path, ...observar(entidad) };
		movimiento.vigilancia = actual;
		return { interrupcion: buscarInterrupcion(entidad, anterior, actual), rezagado: rezagadoNuevo(anterior, actual) };
	}

}