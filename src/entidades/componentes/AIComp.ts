import { DatosIA } from '../../datos/esquemas/componentes';
import { PosicionLocal } from '../../mapa/Posicion';
import { GANADO, SEGUIDOR } from '../AI-states/estados';
import AIState from '../AI-states/AIState';
import { AIStateFactory } from '../AI-states/AIStateFactory';
import type Entidad from '../Entidad';

/**
 * Los estados de una IA: los tres de los datos y `flee`, al que pasa un actor con poca vida (siempre un `huir`, spec
 * `specs/archivo/14-ia-ampliada.md`).
 */
export type Estado = 'idle' | 'combat' | 'searching' | 'flee';

export type Busqueda = {
	centro: PosicionLocal;
	turnosRestantes: number;
	/** Ya fue hasta el centro: desde ahí busca al azar (IAS-2 de `specs/archivo/51-ia-tactica.md`). */
	llego?: boolean;
};

/** Un combate en manada (spec `specs/archivo/51-ia-tactica.md`, punto 2). */
export type EnManada = {
	/** Los que pelearon en este combate, con él: la manada huye cuando cae la mitad. */
	miembros: Set<Entidad>;
	/** Espera a los suyos dando vueltas alrededor del enemigo. */
	acecha: boolean;
	/** Ya atacó (la manada se juntó, o lo atacaron): no vuelve a acechar en este combate. */
	ataca: boolean;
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
	// La táctica (spec `specs/archivo/51-ia-tactica.md`).
	/** Datos: caza en manada (ver `manada.ts`). */
	public readonly manada: boolean;
	/** Datos: sigue el rastro del jugador (ver `rastro.ts`). */
	public readonly rastrea: boolean;
	/** Datos: empieza oculto y ataca a quien le pasa al lado (ver `emboscada.ts`). */
	public readonly emboscada: boolean;
	/** Datos: cuándo anda por la superficie (ver `horario.ts`). */
	public readonly horario?: DatosIA['horario'];
	/** Datos: no gasta stamina (ver `stamina.ts`). */
	public readonly incansable: boolean;
	/** Un emboscador que nadie descubrió (IAE-1): el jugador no lo ve. Estado: se guarda. */
	public oculto: boolean;
	/** Lo que hace con su manada en este combate (ver `manada.ts`). Lo deduce de lo que ve: no se guarda. */
	public enManada?: EnManada;
	/** Ya encontró el rastro del jugador alguna vez (IAU-2: se avisa una sola vez). No se guarda. */
	public encontroElRastro = false;
	/** Adónde va a esconderse fuera de su horario, o `null` si no hay dónde (ver `horario.ts`). No se guarda. */
	public refugio?: PosicionLocal | null;
	/** El nombre de su estado tranquilo (`rutina`, `randomWalk`...): el de los datos o, mientras sigue a alguien, `seguidor`. */
	public idle: string;
	/** Mientras sigue a alguien: los estados de sus datos, a los que vuelve. */
	private propios?: { idle: string, estados: ColeccionEstados };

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
		this.manada = !!infoEstados.manada;
		this.rastrea = !!infoEstados.rastrea;
		this.emboscada = !!infoEstados.emboscada;
		this.horario = infoEstados.horario;
		this.incansable = !!infoEstados.incansable;
		this.oculto = this.emboscada;
	}

	/**
	 * Empieza a seguir a alguien (SEO-1 de `specs/archivo/66-seguidores.md`): tranquilo, hace lo que le ordenan; pelea, busca y huye con los estados de sus
	 * datos, sin alejarse de su jefe (`ConCorreaAI`). Un animal de corral (`esGanado`) nunca pelea: se queda donde lo dejan, sigue a su dueño o huye.
	 */
	public empezarASeguir({ esGanado = false } = {}): void {
		if (this.propios) return;
		this.propios = { idle: this.idle, estados: { ...this.estados } };
		this.oculto = false;
		if (esGanado) {
			const { flee } = this.propios.estados;
			this.idle = GANADO;
			this.estados = { idle: AIStateFactory.getState(GANADO), combat: flee, searching: flee, flee };
			return;
		}
		this.idle = SEGUIDOR;
		this.estados = {
			idle: AIStateFactory.getState(SEGUIDOR),
			combat: AIStateFactory.conCorrea(this.propios.estados.combat),
			searching: AIStateFactory.conCorrea(this.propios.estados.searching),
			flee: this.propios.estados.flee,
		};
	}

	/** Deja de seguir a alguien: vuelve a la IA de sus datos. */
	public dejarDeSeguir(): void {
		if (!this.propios) return;
		this.idle = this.propios.idle;
		this.estados = this.propios.estados;
		this.propios = undefined;
	}

}
