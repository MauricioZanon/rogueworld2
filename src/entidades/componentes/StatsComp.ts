import { DatosSalud, DatosStats, DatosStatsBase } from '../../datos/esquemas/componentes';

export type BaseStats = DatosStatsBase;

/**
 * La salud de los datos (la regeneración) más la actual, que es estado de la partida: empieza en la máxima, que es un
 * stat derivado (`Stats.valor(actor, 'saludMaxima')`).
 */
export type HPStats = Omit<DatosSalud, 'actual' | 'max'> & {
	actual: number,
};

/** Los stats de los datos, con la salud de la instancia. */
export type StatsComp = Omit<DatosStats, 'salud'> & {
	salud?: HPStats,
};
