import { Direccion, ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../../mapa/Direcciones';

/** El nombre de cada dirección para el jugador y su abreviatura: `north`, `N`. */
export const NOMBRES_DE_DIRECCIONES: ReadonlyMap<Direccion, [string, string]> = new Map([
	[NORTE, ['north', 'N']], [NORESTE, ['northeast', 'NE']], [ESTE, ['east', 'E']], [SUDESTE, ['southeast', 'SE']],
	[SUR, ['south', 'S']], [SUDOESTE, ['southwest', 'SW']], [OESTE, ['west', 'W']], [NOROESTE, ['northwest', 'NW']],
]);
