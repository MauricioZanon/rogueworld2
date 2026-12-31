import type Entidad from './Entidad';
import { claseDe, seguidoresDe } from './registroDeSeguidores';
import type { Modificador } from './stats/tipos';

/** Cuánto `sigilo` le resta al jefe cada uno que va con él (SEO-7 de `specs/archivo/66-seguidores.md`): un grupo se nota más. */
export const SIGILO_POR_SEGUIDOR = Object.freeze({ persona: -8, animal: -3 });

/** Los modificadores del `sigilo` por los que lo siguen: no se guardan. El que tiene la orden `esperar` no cuenta: no va con él. */
export function modificadoresPorElGrupo(jefe: Entidad): Modificador[] {
	return seguidoresDe(jefe).filter(({ seguidor }) => seguidor?.orden !== 'esperar').map((seguidor) => ({
		fuente: 'seguidor', nombre: `${ seguidor.nombreComp?.nombre ?? seguidor.id } with you`, stat: 'sigilo', tipo: 'suma', valor: SIGILO_POR_SEGUIDOR[claseDe(seguidor)],
	}));
}
