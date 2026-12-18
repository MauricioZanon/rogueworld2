import RNG from '../../utils/RNG/RNG';
import { RegistroDeRazas } from '../razas/RegistroDeRazas';
import { ATRIBUTOS } from '../stats/stats';
import { motivoParaElegir } from '../traits/eleccion';
import { RegistroDeTraits } from '../traits/RegistroDeTraits';
import { RegistroDeTrasfondos } from '../trasfondos/RegistroDeTrasfondos';
import { avisosDeLaCreacion } from './avisos';
import {
	Azar, EleccionDePersonaje, conAtributo, motivoContraLaCreacion, motivoParaBajar, motivoParaSubir, nombreAlAzar, puntosDeLaEleccion
} from './creacion';

/** Lo más que se reintenta para que el personaje aleatorio no tenga avisos. */
const INTENTOS = 50;
/** Lo más que se reparte, por si las reglas dejaran opciones sin fin. */
const PASOS = 40;
/** Hasta cuántos defectos y cuántos atributos bajados elige. */
const DEFECTOS_AL_AZAR = 2;
const BAJADOS_AL_AZAR = 2;

const azarDelJuego: Azar = (n) => RNG.getRandomHasta(n);

/** Uno de los elementos al azar. */
function unoDe<T>(lista: readonly T[], azar: Azar): T {
	return lista[azar(lista.length)];
}

/**
 * Un personaje aleatorio (CRC-7 de `specs/archivo/28-creacion-de-personaje.md`): una raza y un trasfondo al azar, un nombre de la raza y,
 * al azar, hasta dos defectos y dos atributos bajados, y después atributos subidos y ventajas mientras haya puntos. Siempre
 * es una elección válida y sin avisos de dificultad: si sale con avisos, lo vuelve a tirar (y, si nunca sale, uno sin
 * defectos ni atributos bajados). Con la misma secuencia de `azar`, el mismo personaje.
 */
export function personajeAleatorio(azar: Azar = azarDelJuego): EleccionDePersonaje {
	for (let intento = 0; intento < INTENTOS; intento++) {
		const eleccion = tirar(azar, true);
		if (!motivoContraLaCreacion(eleccion) && avisosDeLaCreacion(eleccion).length === 0) return eleccion;
	}
	return tirar(azar, false);
}

function tirar(azar: Azar, conDefectos: boolean): EleccionDePersonaje {
	const raza = unoDe(RegistroDeRazas.todas(), azar).id;
	let eleccion: EleccionDePersonaje = {
		raza,
		trasfondo: unoDe(RegistroDeTrasfondos.todos(), azar).id,
		atributos: {},
		traits: [],
		nombre: nombreAlAzar(raza, azar),
	};
	const elegible = (id: string): boolean => !motivoParaElegir(datosDeTraits(eleccion), id);
	if (conDefectos) {
		const defectos = azar(DEFECTOS_AL_AZAR + 1);
		for (let i = 0; i < defectos; i++) {
			const posibles = RegistroDeTraits.todos().filter((trait) => trait.costo < 0 && elegible(trait.id));
			if (posibles.length === 0) break;
			eleccion = { ...eleccion, traits: [...eleccion.traits, unoDe(posibles, azar).id] };
		}
		const bajados = azar(BAJADOS_AL_AZAR + 1);
		for (let i = 0; i < bajados; i++) {
			const posibles = ATRIBUTOS.filter((stat) => !motivoParaBajar(eleccion, stat) && (eleccion.atributos[stat] ?? 0) <= 0);
			if (posibles.length === 0) break;
			const stat = unoDe(posibles, azar);
			eleccion = conAtributo(eleccion, stat, (eleccion.atributos[stat] ?? 0) - 1);
		}
	}
	// Gasta los puntos: en cada paso, subir un atributo o tomar una ventaja que se pueda, hasta que no quede nada.
	for (let paso = 0; paso < PASOS && puntosDeLaEleccion(eleccion) > 0; paso++) {
		const ventajas = RegistroDeTraits.todos().filter((trait) => trait.costo > 0 && elegible(trait.id)).map((trait) => trait.id);
		const subibles = ATRIBUTOS.filter((stat) => (eleccion.atributos[stat] ?? 0) >= 0 && !motivoParaSubir(eleccion, stat));
		const opciones = [...ventajas.map((id) => ({ trait: id })), ...subibles.map((stat) => ({ stat }))];
		if (opciones.length === 0) break;
		const opcion = unoDe(opciones, azar);
		eleccion = 'trait' in opcion
			? { ...eleccion, traits: [...eleccion.traits, opcion.trait] }
			: conAtributo(eleccion, opcion.stat, (eleccion.atributos[opcion.stat] ?? 0) + 1);
	}
	return eleccion;
}

function datosDeTraits(eleccion: EleccionDePersonaje): { raza?: string, traits: readonly string[], atributos?: EleccionDePersonaje['atributos'] } {
	return { raza: eleccion.raza, traits: eleccion.traits ?? [], atributos: eleccion.atributos };
}
