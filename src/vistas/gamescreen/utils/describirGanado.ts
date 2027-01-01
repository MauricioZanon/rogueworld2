import Definiciones from '../../../entidades/Definiciones';
import { CONFIANZA_MAXIMA, CONFIANZA_PARA_LA_MANO, confianzaDe, esManso } from '../../../entidades/domar';
import type Entidad from '../../../entidades/Entidad';
import { DIAS_DE_CRECER, esCria } from '../../../entidades/ganado';
import { jefeDe } from '../../../entidades/registroDeSeguidores';
import { COMEDERO, corralAlQueDa, corralDe, DIAS_DE_PRONOSTICO, diasDeForraje, ganadoDelCorral } from '../../../mapa/corrales';
import type Tile from '../../../mapa/Tile';
import { MS_POR_DIA_DE_JUEGO } from '../../../utils/tiempo/calendario';
import { Tiempo } from '../../../utils/tiempo/Tiempo';

/** Lo que se dice de un animal que se amansa y de un corral (GNI-1 y GNI-2 de `specs/archivo/68-domar-y-criar.md`), en el modo mirar y el tooltip. */

/** La confianza en palabras, de más a menos: desde cuánto. */
const CONFIANZAS: readonly [number, string][] = [[CONFIANZA_MAXIMA, 'Tame'], [60, 'Trusting'], [CONFIANZA_PARA_LA_MANO, 'Curious'], [0, 'Wary']];

export function confianzaEnPalabras(confianza: number): string {
	return CONFIANZAS.find(([desde]) => confianza >= desde)[1];
}

/** `bundles of hay, turnips or onions`. */
function enumerar(ids: readonly string[]): string {
	const nombres = ids.map((id) => Definiciones.obtener(id).nombreComp).map(({ nombre, plural }) => plural ?? nombre);
	return nombres.length < 2 ? nombres.join('') : `${ nombres.slice(0, -1).join(', ') } and ${ nombres[nombres.length - 1] }`;
}

/** Cuánto confía (`Curious about you`), qué le gusta si ya le dio de comer, y de uno suyo, si es cría, si tiene hambre y lo que tiene para dar. */
export function describirDomable(animal: Entidad, jugador: Entidad): string[] {
	const esSuyo = esManso(animal) && jefeDe(animal) === jugador;
	const palabra = confianzaEnPalabras(confianzaDe(animal, jugador));
	const lineas = [esSuyo ? `${ palabra }, and yours${ animal.seguidor.orden === 'seguir' ? ' (following you)' : '' }` : palabra];
	if (confianzaDe(animal, jugador) < CONFIANZA_MAXIMA && animal.confianza?.comioEn !== undefined) lineas.push(`It likes ${ enumerar(animal.domable.come) }.`);
	if (esCria(animal)) {
		const dias = Math.ceil(DIAS_DE_CRECER - ((Tiempo.obtenerTranscurrido() - animal.nacioEn) / MS_POR_DIA_DE_JUEGO));
		lineas.push(`A young ${ animal.ganado.cria.nombre }: ${ enDias(dias) } until it's grown.`);
	}
	if (!esSuyo) return lineas;
	const { corral: estado, produce } = animal;
	if (estado.sinComer > 0) lineas.push(`Hungry: ${ enDias(estado.sinComer) } without food.`);
	if (produce?.accion && estado.listo > 0) lineas.push(`Ready to ${ produce.accion.verbo.toLowerCase() }.`);
	return lineas;
}

function enDias(dias: number): string {
	return `${ dias } ${ dias === 1 ? 'day' : 'days' }`;
}

/**
 * El resumen del corral, en el comedero o en una puerta que da a él (GNI-2): `5 animals. Fodder for about 12 days.` y, si se pueden ir, `The pen
 * isn't closed.` En lo demás, nada.
 */
export function describirCorral(tile: Tile): string[] {
	const esComedero = tile.feature?.id === COMEDERO;
	if (!esComedero && !tile.terreno?.abrir && !tile.terreno?.cerrar) return [];
	const corral = esComedero ? corralDe(tile) : corralAlQueDa(tile);
	if (!corral) return esComedero ? [NO_ESTA_CERRADO] : [];
	const cuantos = ganadoDelCorral(corral).length;
	const lineas = [cuantos ? `${ cuantos } ${ cuantos === 1 ? 'animal' : 'animals' }. ${ textoDelForraje(diasDeForraje(corral)) }` : 'No animals in the pen.'];
	if (!corral.cerrado) lineas.push(NO_ESTA_CERRADO);
	return lineas;
}

const NO_ESTA_CERRADO = 'The pen isn\'t closed.';

function textoDelForraje(dias: number): string {
	if (dias === 0) return 'Not enough fodder for today.';
	return dias >= DIAS_DE_PRONOSTICO ? 'Plenty of fodder.' : `Fodder for about ${ enDias(dias) }.`;
}
