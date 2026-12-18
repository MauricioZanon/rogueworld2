import { RegistroDeRecetas } from '../src/entidades/crafteo/RegistroDeRecetas';
import type Entidad from '../src/entidades/Entidad';

/**
 * Para los tests del crafteo que no son de aprender recetas (spec `specs/archivo/21-recetas-y-crafteo.md`): el actor conoce todas,
 * como antes de que hubiera que aprenderlas (spec `specs/archivo/22-aprender-recetas.md`). No emite eventos.
 */
export function conociendoTodasLasRecetas(actor: Entidad): void {
	actor.recetasAprendidas = RegistroDeRecetas.todas().map(({ id }) => id);
}
