import Entidad from '../../entidades/Entidad';
import type Item from '../../entidades/Item';
import Tile from '../../mapa/Tile';

/** Los eventos de juego y los datos que lleva cada uno. */
export type EventosDeJuego = {
	/** Un actor golpeó a otro. Se emite antes que `muerte` si el golpe es letal. */
	daño: { atacante: Entidad; objetivo: Entidad; tile: Tile; cantidad: number };
	/** Un actor mató a otro, que ya no está en el mapa ni en la cola de turnos. */
	muerte: { atacante: Entidad; objetivo: Entidad; tile: Tile };
	/** Un actor recogió un item del tile: ya está en su inventario. */
	recoger: { actor: Entidad; item: Item; tile: Tile };
	/** Un actor soltó un item de su inventario: ya está en el tile. */
	soltar: { actor: Entidad; item: Item; tile: Tile };
	/**
	 * El actor dejó de seguir su camino porque apareció un enemigo a la vista (`enemigo`, el nuevo más cercano) o
	 * porque recibió daño (sin `enemigo`). No se emite cuando el camino se descarta por un obstáculo.
	 */
	caminoInterrumpido: { actor: Entidad; enemigo?: Entidad };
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
