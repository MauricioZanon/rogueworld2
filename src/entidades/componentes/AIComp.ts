import { DatosIA } from '../../datos/esquemas/componentes';
import AIState from '../AI-states/AIState';
import { AIStateFactory } from '../AI-states/AIStateFactory';

type Estado = keyof DatosIA;

export type ColeccionEstados = {
	[key in Estado]: AIState
}

export default class AIComp {

	public estadoActual: Estado = 'idle';
	public estados = {} as ColeccionEstados;
	public estaActivo = true;
	public proximoTurno = 0;

	/** Los estados que no existen usan el estado `idle` en su lugar. */
	public constructor (infoEstados: DatosIA) {
		this.estados.idle = AIStateFactory.getState(infoEstados.idle);
		this.estados.combat = AIStateFactory.getState(infoEstados.combat) ?? this.estados.idle;
		this.estados.searching = AIStateFactory.getState(infoEstados.searching) ?? this.estados.idle;
	}

}
