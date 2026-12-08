import { DatosIA } from '../../datos/esquemas/componentes';
import { PosicionLocal } from '../../mapa/Posicion';
import AIState from '../AI-states/AIState';
import { AIStateFactory } from '../AI-states/AIStateFactory';

export type Estado = keyof DatosIA;

export type Busqueda = {
	centro: PosicionLocal;
	turnosRestantes: number;
};

export type ColeccionEstados = {
	[key in Estado]: AIState
}

export default class AIComp {

	public estadoActual: Estado = 'idle';
	public estados = {} as ColeccionEstados;
	public estaActivo = true;
	public proximoTurno = 0;
	/**
	 * Por cuánto se multiplica el costo de la acción de este turno: lo fija la acción (`Avanzar`, con el
	 * `costoMovimiento` del terreno de destino) y el `EventManager` lo aplica al reprogramar y lo vuelve a 1.
	 */
	public multiplicadorDeCosto = 1;
	/** En combate: dónde vio al jugador por última vez. Si lo pierde de vista, va hasta ahí a buscarlo. */
	public ultimaPosicionVista?: PosicionLocal;
	/** En `searching`: alrededor de dónde busca al enemigo que perdió de vista, y cuántos turnos le quedan (ver `BuscandoAI`). */
	public busqueda?: Busqueda;

	/** Los estados que no existen usan el estado `idle` en su lugar. */
	public constructor (infoEstados: DatosIA) {
		this.estados.idle = AIStateFactory.getState(infoEstados.idle);
		this.estados.combat = AIStateFactory.getState(infoEstados.combat) ?? this.estados.idle;
		this.estados.searching = AIStateFactory.getState(infoEstados.searching) ?? this.estados.idle;
	}

}
