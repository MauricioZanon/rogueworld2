import { claveDeRegion, RegionPos } from './locaciones/regiones';

/**
 * Las regiones cuya locación ya se construyó (spec `specs/archivo/30-locaciones-procedurales.md`, LOCG-2), también las que no tienen, en el
 * orden en que se construyeron: no se vuelven a construir, ni al cargar la partida. Solo guarda el estado: la lógica está en
 * `mapa/locaciones/locaciones.ts`. Sin dependencias (salvo las regiones), para que `Mapa.reiniciar` lo vacíe sin ciclos.
 */
export namespace RegionesConstruidas {

	/**
	 * Una región construida y con qué variante (VAR-3 de `specs/archivo/47-variantes-de-locaciones.md`): su id, `null` si es normal o no tiene locación,
	 * y sin el campo si la construyó una partida de antes de las variantes.
	 */
	export type RegionConstruida = RegionPos & { variante?: string | null };

	const construidas = new Map<string, RegionConstruida>();

	export function estaConstruida(region: RegionPos): boolean {
		return construidas.has(claveDeRegion(region));
	}

	export function marcar({ rx, ry }: RegionPos, variante?: string | null): void {
		construidas.set(claveDeRegion({ rx, ry }), { rx, ry, ...(variante === undefined ? {} : { variante }) });
	}

	/** Con qué variante se construyó: `undefined` si no se construyó o si no se sabe (una partida de antes). */
	export function varianteDe(region: RegionPos): string | null | undefined {
		return construidas.get(claveDeRegion(region))?.variante;
	}

	/** Las construidas, en orden, como copias. */
	export function todas(): RegionConstruida[] {
		return [...construidas.values()].map((region) => ({ ...region }));
	}

	export function reiniciar(): void {
		construidas.clear();
	}

}
