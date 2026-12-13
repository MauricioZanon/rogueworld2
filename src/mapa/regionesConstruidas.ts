import { claveDeRegion, RegionPos } from './locaciones/regiones';

/**
 * Las regiones cuya locación ya se construyó (spec `specs/archivo/locaciones-procedurales.md`, LOCG-2), también las que no tienen, en el
 * orden en que se construyeron: no se vuelven a construir, ni al cargar la partida. Solo guarda el estado: la lógica está en
 * `mapa/locaciones/locaciones.ts`. Sin dependencias (salvo las regiones), para que `Mapa.reiniciar` lo vacíe sin ciclos.
 */
export namespace RegionesConstruidas {

	const construidas = new Map<string, RegionPos>();

	export function estaConstruida(region: RegionPos): boolean {
		return construidas.has(claveDeRegion(region));
	}

	export function marcar({ rx, ry }: RegionPos): void {
		construidas.set(claveDeRegion({ rx, ry }), { rx, ry });
	}

	/** Las construidas, en orden, como copias. */
	export function todas(): RegionPos[] {
		return [...construidas.values()].map((region) => ({ ...region }));
	}

	export function reiniciar(): void {
		construidas.clear();
	}

}
