import { NOMBRES_DE_ENCUMBRANCE, penalidadDeEncumbrance } from '../../../entidades/encumbrance';
import type Entidad from '../../../entidades/Entidad';
import { nivelDeEncumbrance, pesoCargado } from '../../../entidades/inventario';
import { Stats } from '../../../entidades/stats/stats';
import type { TextoConTitulo } from '../../../store/store';
import { describirStat } from './describirStat';

/** Lo que lleva y su encumbrance, como los muestra la interfaz (STMI-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). */

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

/** El nombre de su encumbrance (`encumbered`), o nada hasta el 100 % del peso máximo. */
export function nombreDelEncumbrance(actor: Entidad): string | undefined {
	const nivel = nivelDeEncumbrance(actor);
	return nivel === 'normal' ? undefined : NOMBRES_DE_ENCUMBRANCE[nivel];
}

/** Lo que le cuesta (`-10 speed, and everything that tires you costs 25 % more stamina.`), o nada sin encumbrance. */
export function penalidadPorLaCarga(actor: Entidad): string | undefined {
	const nivel = nivelDeEncumbrance(actor);
	if (nivel === 'normal') return undefined;
	const { velocidad, gasto } = penalidadDeEncumbrance(nivel);
	return `${ velocidad } speed, and everything that tires you costs ${ Math.round(gasto * 100) } % more stamina${ nivel === 'sobrecargado' ? '. You can\'t run' : '' }.`;
}

/** Para el `title` de lo que lleva: de dónde sale el peso máximo y, con encumbrance, qué le cuesta. */
export function explicacionDeLaCarga(actor: Entidad): string {
	const penalidad = penalidadPorLaCarga(actor);
	const explicacion = describirStat(actor, 'pesoMaximo');
	return penalidad ? `${ explicacion }. You're ${ nombreDelEncumbrance(actor) }: ${ penalidad }` : explicacion;
}

/** `Load 12 / 30 kg`; pasado el peso máximo, con el nivel: `Load 34 / 30 kg (encumbered)`. */
export function cargaParaElSidebar(actor: Entidad): TextoConTitulo {
	const nombre = nombreDelEncumbrance(actor);
	return {
		texto: `Load ${ redondear(pesoCargado(actor)) } / ${ Stats.valor(actor, 'pesoMaximo') } kg${ nombre ? ` (${ nombre })` : '' }`,
		titulo: explicacionDeLaCarga(actor),
	};
}
