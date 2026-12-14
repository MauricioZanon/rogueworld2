/**
 * Si el build es de desarrollo (DBG-1 de `specs/archivo/menu-de-debug.md`): `npm run dev` compila con `--mode development` y webpack
 * reemplaza `process.env.NODE_ENV` por el modo; `npm run empaquetar`, en producción. Es lo único de `src/` que lo lee.
 */
let forzado: boolean | null = null;

export function esDesarrollo(): boolean {
	return forzado ?? process.env.NODE_ENV === 'development';
}

/** Para los tests: fija si es desarrollo; `null` vuelve a lo que dice el build. */
export function usarDesarrollo(valor: boolean | null): void {
	forzado = valor;
}
