import type Tile from '../mapa/Tile';

/**
 * El agua de un tile (spec `specs/archivo/55-agricultura-y-conservacion.md`, HRV-1): la de su feature (el pozo) o la de su terreno (el lago, el
 * barro, el mar; también la de abajo del hielo, por un hoyo). Se bebe (`actividades/consumir.ts`) y, si no es barro, llena un frasco (`acciones/Llenar.ts`).
 */
export type Agua = {
	/** La chance (de 0 a 1) de que beberla enferme: 0, la del pozo. */
	suciedad: number;
	/** El agua del mar: no se bebe. */
	salada: boolean;
	/** Es hielo ahora (RNI-3 de `specs/archivo/53-renovacion-del-mundo.md`). */
	helada: boolean;
	/** Es agua, no barro del que se puede beber: llena un frasco. */
	llenaFrascos: boolean;
	/** El nombre del pozo, si es de una feature. */
	de?: string;
};

/** El agua del tile, o `null` si no tiene. */
export function aguaDe(tile: Tile): Agua | null {
	const { feature, terreno } = tile;
	if (feature?.flags.has('AGUA')) return { suciedad: 0, salada: false, helada: false, llenaFrascos: true, de: feature.nombreComp?.nombre };
	const esAgua = !!terreno?.flags.has('AGUA');
	if (!esAgua && terreno?.aguaSucia === undefined) return null;
	return {
		suciedad: terreno.aguaSucia ?? 0,
		salada: !!terreno.aguaSalada,
		// El terreno efectivo del agua helada, el hielo, no es agua.
		// Por un hoyo en el hielo se llega a la de abajo (HIE-5 de `specs/archivo/67-pesca-y-botes.md`).
		helada: esAgua && !tile.terrenoEfectivo?.flags.has('AGUA') && !feature?.hoyo,
		llenaFrascos: esAgua,
	};
}

/** Por qué no se bebe esa agua, la tenga quien la tenga al lado, o `undefined`. */
export function motivoPorElAgua(agua: Agua): string | undefined {
	if (agua.salada) return 'It\'s salt water.';
	return agua.helada ? 'The water is frozen.' : undefined;
}
