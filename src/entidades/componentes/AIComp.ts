import { DatosIA } from '../../datos/esquemas/componentes';
import { PosicionLocal } from '../../mapa/Posicion';
import AIState from '../AI-states/AIState';
import { AIStateFactory } from '../AI-states/AIStateFactory';

export type Estado = keyof DatosIA;

export type ColeccionEstados = {
	[key in Estado]: AIState
}

export default class AIComp {

	public estadoActual: Estado = 'idle';
	public estados = {} as ColeccionEstados;
	public estaActivo = true;
	public proximoTurno = 0;
	/** En combate: dónde vio al jugador por última vez. Si lo pierde de vista, va hasta ahí a buscarlo. */
	public ultimaPosicionVista?: PosicionLocal;

	/** Los estados que no existen usan el estado `idle` en su lugar. */
	public constructor (infoEstados: DatosIA) {
		this.estados.idle = AIStateFactory.getState(infoEstados.idle);
		this.estados.combat = AIStateFactory.getState(infoEstados.combat) ?? this.estados.idle;
		this.estados.searching = AIStateFactory.getState(infoEstados.searching) ?? this.estados.idle;
	}

}
