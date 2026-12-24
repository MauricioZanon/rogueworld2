import { claveDeRegion, copiaDeRegion, RegionPos } from './locaciones/regiones';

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
	export type RegionConstruida = RegionPos & {
		variante?: string | null,
		/** El nivel con que se construyó su locación (NVM-2 de `specs/archivo/57-niveles-del-mundo.md`). Sin el campo, no tiene o la construyó una partida de antes. */
		nivel?: number,
	};

	const construidas = new Map<string, RegionConstruida>();

	export function estaConstruida(region: RegionPos): boolean {
		return construidas.has(claveDeRegion(region));
	}

	export function marcar(region: RegionPos, variante?: string | null, nivel?: number): void {
		construidas.set(claveDeRegion(region), { ...copiaDeRegion(region), ...(variante === undefined ? {} : { variante }), ...(nivel === undefined ? {} : { nivel }) });
	}

	/** Con qué variante se construyó: `undefined` si no se construyó o si no se sabe (una partida de antes). */
	export function varianteDe(region: RegionPos): string | null | undefined {
		return construidas.get(claveDeRegion(region))?.variante;
	}

	/** Con qué nivel se construyó: `undefined` si no se construyó, si no tiene locación o si no se sabe (una partida de antes). */
	export function nivelDe(region: RegionPos): number | undefined {
		return construidas.get(claveDeRegion(region))?.nivel;
	}

	/** Las construidas, en orden, como copias. */
	export function todas(): RegionConstruida[] {
		return [...construidas.values()].map((region) => ({ ...region }));
	}

	export function reiniciar(): void {
		construidas.clear();
	}

}
