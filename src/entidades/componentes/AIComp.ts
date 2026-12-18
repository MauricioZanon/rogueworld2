import { DatosIA } from '../../datos/esquemas/componentes';
import { PosicionLocal } from '../../mapa/Posicion';
import AIState from '../AI-states/AIState';
import { AIStateFactory } from '../AI-states/AIStateFactory';

/**
 * Los estados de una IA: los tres de los datos y `flee`, al que pasa un actor con poca vida (siempre un `huir`, spec
 * `specs/archivo/14-ia-ampliada.md`).
 */
export type Estado = 'idle' | 'combat' | 'searching' | 'flee';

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
	/** Datos: con la vida en esta fracción de la máxima o menos, en combate, huye (ver `debeHuir`). */
	public readonly huyeConVida?: number;
	/** Datos: a cuántos tiles avisa a sus aliados al entrar en combate (ver `avisar`). */
	public readonly radioDeAviso?: number;
	/** Datos: a cuántos tiles huye de quien no es su aliado (ver `amenazasALaVista`). */
	public readonly distanciaDeHuida?: number;
	/**
	 * Los `idInstancia` de quienes lo atacaron sin ser sus enemigos (spec `specs/archivo/18-fauna-y-caza.md`, CAZ-3): mientras los
	 * recuerde, son enemigos (`sonEnemigos`). Los olvida al volver a `idle`. Estado: se guarda.
	 */
	public agresores?: number[];
	/**
	 * Cuánto notó al jugador, de 0 a `SOSPECHA_MAXIMA` (100: lo descubrió; spec `specs/archivo/39-sigilo.md`, SIGN-1; ver `sigilo.ts`). Estado: se
	 * guarda si no es 0.
	 */
	public sospecha = 0;
	/** Dónde vio u oyó al jugador por última vez mientras lo notaba: adonde va a investigar (SIGR-3). Estado: se guarda. */
	public pista?: PosicionLocal;
	/** Un aldeano: dónde duerme, su cama (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, RUT-1). Estado: se guarda. */
	public hogar?: PosicionLocal;
	/** Un aldeano: dónde pasa el día (RUT-1). Estado: se guarda. */
	public trabajo?: PosicionLocal;
	/** Datos: el nombre de su estado tranquilo (`rutina`, `randomWalk`...). */
	public readonly idle: string;

	/** Los estados que no existen usan el estado `idle` en su lugar. */
	public constructor (infoEstados: DatosIA) {
		this.idle = infoEstados.idle;
		this.estados.idle = AIStateFactory.getState(infoEstados.idle);
		this.estados.combat = AIStateFactory.getState(infoEstados.combat) ?? this.estados.idle;
		this.estados.searching = AIStateFactory.getState(infoEstados.searching) ?? this.estados.idle;
		this.estados.flee = AIStateFactory.getState('huir');
		this.huyeConVida = infoEstados.huyeConVida;
		this.radioDeAviso = infoEstados.radioDeAviso;
		this.distanciaDeHuida = infoEstados.distanciaDeHuida;
	}

}
