import type { VerboDeUso } from '../../datos/esquemas/componentes';
import type { DatosEfecto } from '../../datos/esquemas/efectos';
import type { DatosSkill } from '../../datos/esquemas/skills';
import type { DefinicionDeActividad } from '../../entidades/actividades/Actividades';
import type { TipoDeAtaque } from '../../entidades/combate';
import Entidad from '../../entidades/Entidad';
import type Item from '../../entidades/Item';
import type { Ranura } from '../../entidades/ranuras';
import Tile from '../../mapa/Tile';

/** Los eventos de juego y los datos que lleva cada uno. */
export type EventosDeJuego = {
	/**
	 * Un actor atacó a otro (ver `combate.ts`): si acertó, el daño que hizo (0 si la armadura lo absorbió entero), si
	 * fue crítico y cuánto absorbió la armadura, y si lo mató (después se emite `muerte`). `tipo` dice si fue un golpe,
	 * un disparo o un item arrojado; en los dos últimos, `proyectil` es la unidad disparada o arrojada.
	 */
	ataque: {
		atacante: Entidad; objetivo: Entidad; tile: Tile;
		acerto: boolean; critico: boolean; daño: number; absorbido: number; mata: boolean;
		tipo: TipoDeAtaque; proyectil?: Item;
	};
	/**
	 * Un actor arrojó una unidad de un item de su inventario al tile (ver `acciones/Arrojar.ts`): `item` es la pila del
	 * tile en que quedó y `objetivo`, el actor al que se la arrojó, si había uno (el ataque se avisa con `ataque`).
	 */
	arrojar: { actor: Entidad; item: Item; tile: Tile; objetivo?: Entidad };
	/**
	 * Murió un actor, que ya no está en el mapa ni en la cola de turnos: lo mató `atacante` o, sin atacante, la
	 * `causa` (el nombre del efecto que lo mató, como "envenenado").
	 */
	muerte: { atacante?: Entidad; objetivo: Entidad; tile: Tile; causa?: string };
	/** El actor recibió un efecto, o se le renovó (ver `Efectos.aplicar`). */
	efectoAplicado: { actor: Entidad; efecto: DatosEfecto };
	/** Al actor se le terminó un efecto: venció o se lo quitaron. */
	efectoTerminado: { actor: Entidad; efecto: DatosEfecto };
	/** Un actor recogió `cantidad` unidades de un item del tile: `item` es la pila de su inventario en que quedaron. */
	recoger: { actor: Entidad; item: Item; cantidad: number; tile: Tile };
	/** Un actor soltó `cantidad` unidades de un item de su inventario: `item` es la pila del tile en que quedaron. */
	soltar: { actor: Entidad; item: Item; cantidad: number; tile: Tile };
	/** Un actor se puso un item de su inventario en `ranura`; `quitados` es lo que se quitó para eso (volvió al inventario). */
	equipar: { actor: Entidad; item: Item; ranura: Ranura; quitados: Item[] };
	/** Un actor se quitó el item que tenía en `ranura`: volvió a su inventario. */
	desequipar: { actor: Entidad; item: Item; ranura: Ranura };
	/**
	 * Un actor comió, bebió o usó (`verbo`) una unidad de un item de su inventario: `item` es la unidad gastada, y
	 * `curado`, la vida que recuperó de verdad (sin pasar de la máxima). Los efectos que aplica o quita avisan después.
	 */
	usar: { actor: Entidad; item: Item; verbo: VerboDeUso; curado: number };
	/** Una skill del actor subió de nivel al practicarla (ver `Skills.practicar`): `nivel` es el nuevo. */
	skillSubio: { actor: Entidad; skill: DatosSkill; nivel: number };
	/**
	 * El actor dejó de seguir su camino porque apareció un enemigo a la vista (`enemigo`, el nuevo más cercano) o
	 * porque recibió daño (sin `enemigo`). No se emite cuando el camino se descarta por un obstáculo.
	 */
	caminoInterrumpido: { actor: Entidad; enemigo?: Entidad };
	/** El actor terminó una actividad (ver `Actividades`): ya no la tiene. */
	actividadTerminada: { actor: Entidad; actividad: DefinicionDeActividad };
	/**
	 * La actividad del actor quedó pausada: `motivo` es la frase de la pausa (`ves un goblin`, `pierdes vida`), con el
	 * enemigo nuevo a la vista si fue por eso, o `porElJugador` si la detuvo él (con Escape o haciendo otra cosa).
	 */
	actividadInterrumpida: { actor: Entidad; actividad: DefinicionDeActividad; motivo: string; enemigo?: Entidad; porElJugador?: true };
};

export type TipoEvento = keyof EventosDeJuego;
type Oyente<T extends TipoEvento> = (datos: EventosDeJuego[T]) => void;

/**
 * Bus de eventos: la lógica de juego avisa lo que pasa sin conocer a la vista (la consola, los sonidos...),
 * y la vista se suscribe a lo que le interesa.
 */
export class Eventos {

	private static oyentes: { [T in TipoEvento]?: Set<Oyente<T>> } = {};

	/** Devuelve la función que quita la suscripción. */
	public static suscribir<T extends TipoEvento>(tipo: T, oyente: Oyente<T>): () => void {
		const oyentes: Set<Oyente<T>> = Eventos.oyentes[tipo] ?? new Set();
		Eventos.oyentes[tipo] = oyentes as (typeof Eventos.oyentes)[T];
		oyentes.add(oyente);
		return () => {
			oyentes.delete(oyente);
		};
	}

	public static emitir<T extends TipoEvento>(tipo: T, datos: EventosDeJuego[T]): void {
		// Copia: un oyente puede desuscribirse mientras se recorre.
		const oyentes: Set<Oyente<T>> = Eventos.oyentes[tipo] ?? new Set();
		[...oyentes].forEach((oyente) => oyente(datos));
	}

	/** Quita todos los oyentes. */
	public static reiniciar(): void {
		Eventos.oyentes = {};
	}

}
