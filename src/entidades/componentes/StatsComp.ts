import { DatosSalud, DatosStats, DatosStatsBase } from '../../datos/esquemas/componentes';

export type BaseStats = DatosStatsBase;

/** La salud de los datos más la actual, que es estado de la partida (la inicializa `crearEntidad` con `max`). */
export type HPStats = Omit<DatosSalud, 'actual'> & {
	actual: number,
};

/** Los stats de los datos, con la salud de la instancia. */
export type StatsComp = Omit<DatosStats, 'salud'> & {
	salud?: HPStats,
};
