import { Eventos } from '../../utils/eventos/Eventos';
import Acciones from '../acciones/Acciones';
import { motivoParaNoUsar } from '../acciones/Usar';
import Entidad from '../Entidad';
import { LEALTAD_BAJA } from '../seguidores';
import { Stats } from '../stats/stats';
import { itemParaCurar, necesitaCura } from './consumibles';
import { hechizoParaCurarse } from './magiaDeLaIA';
import { cambiarEstado } from './percepcion';

/**
 * Lo que hace antes que nada un actor en combate (spec `specs/archivo/14-ia-ampliada.md`, punto 2): curarse si lo necesita y tiene con
 * qué y, si no, huir si le queda poca vida.
 */

/**
 * Si el actor debe huir (HUI-2): tiene `huyeConVida` y su vida es mayor que 0 y no más de esa fracción de la máxima. Un jefe nunca (CRJ-1 de
 * `specs/archivo/61-criaturas.md`).
 */
export function debeHuir(actor: Entidad): boolean {
	if (actor.jefe) return false;
	const umbral = umbralDeHuida(actor);
	const salud = actor.statsComp?.salud;
	if (!umbral || !salud) return false;
	return salud.actual > 0 && salud.actual <= umbral * Stats.valor(actor, 'saludMaxima');
}

/** Con qué fracción de la vida huye una persona que sigue a alguien, si sus datos no dicen otra cosa (SEO-6 de `specs/archivo/66-seguidores.md`). */
export const HUYE_UN_SEGUIDOR = 0.25;
/** Y la de un seguidor con la lealtad baja (SEL-4). */
export const HUYE_UN_DESLEAL = 0.5;

function umbralDeHuida(actor: Entidad): number | undefined {
	const deSusDatos = actor.aiComp?.huyeConVida;
	if (!actor.seguidor) return deSusDatos;
	const umbral = deSusDatos ?? (actor.flags.has('ANIMAL') ? undefined : HUYE_UN_SEGUIDOR);
	return actor.seguidor.lealtad < LEALTAD_BAJA ? Math.max(umbral ?? 0, HUYE_UN_DESLEAL) : umbral;
}

/**
 * Si el actor necesita curarse y lleva algo que le sirve, lo usa (HUI-6) y devuelve si consumió el turno; si no tiene un item
 * que le sirva, se lanza un hechizo que lo cure (MAGN-3 de `specs/archivo/38-contenido-magico.md`); si no, `null`.
 */
export function curarse(actor: Entidad): boolean | null {
	if (!necesitaCura(actor)) return null;
	const item = itemParaCurar(actor, actor);
	if (item && !motivoParaNoUsar(actor, item)) return Acciones.usar(actor, item);
	const hechizo = hechizoParaCurarse(actor);
	return hechizo ? Acciones.lanzar(actor, { hechizo: hechizo.id }) : null;
}

/**
 * Al empezar el turno de un estado de combate (HUI-4): se cura si puede y, si no, huye si debe (pasa a `flee`, avisa con
 * `huida` y actúa con él). Devuelve lo que hizo, o `null` si no hizo nada y el estado sigue con lo suyo.
 */
export function reaccionar(actor: Entidad): boolean | null {
	const curo = curarse(actor);
	if (curo !== null) return curo;
	if (!debeHuir(actor)) return null;
	Eventos.emitir('huida', { actor });
	return cambiarEstado(actor, 'flee');
}
