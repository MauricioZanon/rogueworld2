import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { monedasDe, motivoParaNoComerciar, pagar } from '../comercio';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { lugarLibreAlLado, nombreDe } from '../monturas';
import { vincular } from '../seguidores';

/** Comprarle un animal manso a un mercader (DOM-6 de `specs/archivo/68-domar-y-criar.md`). Un turno. */

/** Por qué el actor no puede comprarle el animal `id` al mercader, o `undefined`: no comercian, no lo vende, las monedas o el lugar. */
export function motivoParaComprarGanado(actor: Entidad, mercader: Entidad, id: string): string | undefined {
	const motivo = motivoParaNoComerciar(actor, mercader);
	if (motivo) return motivo;
	if (!mercader.comercio?.ganado?.includes(id)) return `The ${ nombreDe(mercader) } doesn't sell that.`;
	const { precio } = Definiciones.obtener(id).ganado;
	const monedas = monedasDe(actor);
	if (precio > monedas) return `You need ${ precio } coins; you have ${ monedas }.`;
	return lugarLibreAlLado(actor, Definiciones.obtener(id)) ? undefined : 'There\'s no room for it here.';
}

/** Lo paga y lo deja al lado, ya suyo, esperando. Emite `ganadoComprado`. */
export function comprarGanado(actor: Entidad, mercader: Entidad, id: string): boolean {
	if (motivoParaComprarGanado(actor, mercader, id)) return false;
	const { precio } = Definiciones.obtener(id).ganado;
	const lugar = lugarLibreAlLado(actor, Definiciones.obtener(id));
	pagar(actor, mercader, precio);
	const animal = EntidadFactory.crearEntidad(id as IdEntidad);
	lugar.actor = animal;
	vincular(animal, actor);
	Eventos.emitir('ganadoComprado', { actor, mercader, animal, precio });
	return true;
}
