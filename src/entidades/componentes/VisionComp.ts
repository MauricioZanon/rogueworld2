import { DatosVision } from '../../datos/esquemas/componentes';
import Tile from '../../mapa/Tile';
import type { MemoriaDeTiles, ResumenDeMemoria } from '../vision/memoria';

/** El rango viene de los datos; el resto es estado de la partida, que no está hasta que se calcula el FOV. */
export type VisionComp = DatosVision & {
	/**
	 * Lo que ve: los tiles del campo visual que están iluminados o a su `visionEnLaOscuridad` (spec `specs/archivo/16-luz-y-fuego.md`,
	 * LUZ-3). Se reemplaza por un `Set` nuevo cada vez que se recalcula el FOV.
	 */
	tilesVisibles?: Set<Tile>,

	/** El campo visual: los tiles a su rango que no tapan las paredes, con luz o sin ella. Lo usan los NPC para verlo. */
	campoVisual?: Set<Tile>,

	/** El brillo (de 0 a 1) con que se ve cada tile visible: solo para dibujarlo. */
	brillo?: Map<Tile, number>,

	/** La luz natural de cada tile del campo visual, con el tiempo que hacía en él: para saber si cambió a lo lejos. */
	naturales?: Map<Tile, number>,

	/**
	 * La luz con que se calculó (la versión de `FuentesDeLuz`, la luz natural donde está y el alcance de la vista): si cambió,
	 * hay que recalcular. `minuto` es la última vez que se miró el tiempo a lo lejos.
	 */
	luzCalculada?: { version: number, natural: number, alcance?: number, minuto?: number },

	/**
	 * Los tiles que se vieron alguna vez, con el símbolo que tenían la última vez que se vieron (el item de arriba, la
	 * feature o el terreno; nunca actores). Si un tile cambia mientras no se ve, se sigue recordando como era. La crea `calcularFOV`.
	 * Es por posición (`MemoriaDeTiles`): no depende de que el chunk esté cargado (spec `specs/archivo/52-partidas-largas.md`, PLE-1).
	 */
	memoria?: MemoriaDeTiles,

	/**
	 * Los chunks explorados de los que ya no recuerda cada tile (PLE-2): los que no vio en `DIAS_PARA_RESUMIR_MEMORIA` días,
	 * y las locaciones que visitó en ellos. Sin el campo, ninguno.
	 */
	resumen?: ResumenDeMemoria,
};
