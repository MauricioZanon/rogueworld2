import { DatosNecesidad } from '../../../datos/esquemas/necesidades';
import { Efectos } from '../../../entidades/efectos/Efectos';
import Entidad from '../../../entidades/Entidad';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { calorDeLaHabitacion, partesDeLaSensacion } from '../../../entidades/temperatura/temperatura';
import { bajoTecho } from '../../../mapa/habitaciones';
import { temperaturaDelAire, tipoDelCieloEn, TipoDeTiempo } from '../../../mapa/meteorologia/meteorologia';
import { ClimaMostrado } from '../../../store/store';
import { fechaDelJuego, textoDeLaFecha } from '../../../utils/tiempo/calendario';
import { cuantoFalta } from './describirNecesidades';

/**
 * La fecha, el tiempo y el abrigo del jugador como los muestra el sidebar (CLII-1 de `specs/archivo/31-clima-y-temperatura.md`). Las
 * temperaturas van redondeadas a enteros: el sidebar se actualiza solo cuando cambia el texto. Bajo un techo, el tiempo que hace afuera y
 * `(sheltered)`, con la temperatura de adentro, y en una habitación cerrada con un fuego, `Warm room` (REFI-1 de
 * `specs/archivo/56-refugio-y-base.md`).
 */
export function climaParaElSidebar(actor: Entidad): ClimaMostrado | null {
	if (!actor.posicion) return null;
	const tipo = tipoDelCieloEn(actor.posicion);
	const adentro = !!tipo && bajoTecho(actor.posicion);
	const calor = calorDeLaHabitacion(actor);
	const aire = temperaturaDelAire(actor.posicion);
	return {
		fecha: textoDeLaFecha(fechaDelJuego()),
		tiempo: `Weather: ${ tipo ? mayuscula(tipo.nombre) : 'Underground' }${ adentro ? ' (sheltered)' : '' }, ${ grados(aire) }`,
		tituloTiempo: tituloDelTiempo(tipo, adentro),
		...(calor > 0 ? { habitacion: 'Warm room', tituloHabitacion: `The fire warms the whole closed room: ${ conSigno(calor) } °C.` } : {}),
		...abrigoParaElSidebar(actor),
	};
}

function tituloDelTiempo(tipo: Readonly<TipoDeTiempo> | null, adentro: boolean): string {
	if (!tipo) return 'No weather reaches below the surface.';
	return adentro ? 'You\'re under a roof: the weather doesn\'t reach you.' : queHaceElTiempo(tipo);
}

/** Lo que hace el tiempo, en frases para el `title`: `You can see only 15 tiles. Fires go out. You get wet.` */
export function queHaceElTiempo(tipo: Readonly<TipoDeTiempo>): string {
	const frases: string[] = [];
	if (Number.isFinite(tipo.alcance)) frases.push(`You can see only ${ tipo.alcance } tiles.`);
	if (tipo.luz < 1) frases.push(`Sunlight is ${ Math.round((1 - tipo.luz) * 100) }% dimmer.`);
	if (tipo.apagaElFuego) frases.push('Fires go out and won\'t start.');
	if (tipo.moja) frases.push('You get wet.');
	if (tipo.movimiento > 1) frases.push(`Moving takes ${ tipo.movimiento } times longer.`);
	if (tipo.enfria > 0) frases.push(`It feels ${ tipo.enfria } °C colder.`);
	return frases.length > 0 ? frases.join(' ') : 'Nothing out of the ordinary.';
}

type AbrigoMostrado = Pick<ClimaMostrado, 'abrigo' | 'tituloAbrigo' | 'nivel' | 'grave'>;

/**
 * La línea del abrigo: el umbral de frío o de calor en que está (`Warmth: ! Hypothermic (feels -8 °C)`) o, sin umbral,
 * `Cold`, `Hot` o `Comfortable` según la sensación; en el `title`, de dónde sale la sensación y cuánto falta para el
 * umbral siguiente. Sin las necesidades de temperatura, nada.
 */
function abrigoParaElSidebar(actor: Entidad): AbrigoMostrado | Record<string, never> {
	const deTemperatura = Necesidades.de(actor).filter(({ temperatura }) => temperatura);
	if (deTemperatura.length === 0) return {};
	const { aire, abrigo, techo, fuego } = partesDeLaSensacion(actor);
	const sensacion = aire + abrigo + techo + fuego;
	const peor = [...deTemperatura].sort((a, b) => Necesidades.nivel(actor, b.id) - Necesidades.nivel(actor, a.id)
		|| (Necesidades.carencia(actor, b.id) ?? 0) - (Necesidades.carencia(actor, a.id) ?? 0))[0];
	const nivel = Necesidades.nivel(actor, peor.id);
	const umbral = Necesidades.umbral(actor, peor.id);
	const estado = umbral ? mayuscula(Efectos.obtener(umbral.efecto).nombre) : sinUmbral(deTemperatura, sensacion);
	const partes = `Air ${ grados(aire) }, warmth ${ conSigno(abrigo) }${ techo ? `, roof ${ conSigno(techo) }` : '' }, fire ${ conSigno(fuego) }.`;
	const titulo = [partes, ...deTemperatura.map((necesidad) => queLePasa(actor, necesidad))].filter(Boolean).join(' ');
	return {
		abrigo: `Warmth: ${ nivel >= 2 ? '! ' : '' }${ estado } (feels ${ grados(sensacion) })`,
		tituloAbrigo: titulo,
		nivel,
		grave: nivel >= 2,
	};
}

/** Sin umbral: `Cold` bajo el límite del frío, `Hot` sobre el del calor, si no `Comfortable`. */
function sinUmbral(necesidades: DatosNecesidad[], sensacion: number): string {
	for (const { temperatura } of necesidades) {
		if (temperatura?.sentido === 'frio' && sensacion < temperatura.limite) return 'Cold';
		if (temperatura?.sentido === 'calor' && sensacion > temperatura.limite) return 'Hot';
	}
	return 'Comfortable';
}

/** Qué le pasa con esa necesidad: cuánto falta para el umbral siguiente, o que se está recuperando. */
function queLePasa(actor: Entidad, necesidad: DatosNecesidad): string | null {
	const falta = cuantoFalta(actor, necesidad.id);
	if (falta) return falta;
	if ((Necesidades.carencia(actor, necesidad.id) ?? 0) > 0) {
		return necesidad.temperatura?.sentido === 'frio' ? 'You are warming up.' : 'You are cooling down.';
	}
	return null;
}

function grados(valor: number): string {
	return `${ Math.round(valor) + 0 } °C`;
}

function conSigno(valor: number): string {
	const redondeado = Math.round(valor) + 0;
	return redondeado > 0 ? `+${ redondeado }` : `${ redondeado }`;
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}
