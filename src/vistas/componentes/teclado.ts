/**
 * El teclado tiene un dueño por vez (VENT-4 de `specs/archivo/02-interfaz-accesible.md`): una pila de manejadores y un único
 * `keydown` en `window` que llama solo al de arriba. El controlador del jugador es el de abajo; cada ventana captura
 * el teclado al montarse y lo suelta al desmontarse, así que mientras hay una abierta el juego no recibe ninguna tecla,
 * tampoco la que la cierra. Para los componentes, ver `useTeclado`.
 */

export type ManejadorDeTeclado = (evento: KeyboardEvent) => void;

/** Una entrada por captura (no por manejador): el mismo manejador puede estar dos veces y cada captura suelta la suya. */
type Captura = { manejador: ManejadorDeTeclado };

const pila: Captura[] = [];
let escuchando = false;

function alPresionarTecla(evento: KeyboardEvent): void {
	pila[pila.length - 1]?.manejador(evento);
}

/** Escucha `keydown` solo mientras hay alguien que lo quiera. `keydown` y no `keypress`: Escape no dispara `keypress`. */
function actualizarEscucha(): void {
	if (pila.length > 0 && !escuchando) {
		window.addEventListener('keydown', alPresionarTecla);
		escuchando = true;
	} else if (pila.length === 0 && escuchando) {
		window.removeEventListener('keydown', alPresionarTecla);
		escuchando = false;
	}
}

/**
 * Hace al manejador dueño del teclado hasta que llame a la función que devuelve; entonces el dueño vuelve a ser el
 * anterior. Con `alFondo`, queda debajo de todos (el controlador del jugador: si al montarse la pantalla ya hubiera una
 * ventana abierta, la ventana sigue siendo la dueña).
 */
export function capturarTeclado(manejador: ManejadorDeTeclado, { alFondo = false } = {}): () => void {
	const captura: Captura = { manejador };
	if (alFondo) {
		pila.unshift(captura);
	} else {
		pila.push(captura);
	}
	actualizarEscucha();
	return () => {
		const indice = pila.indexOf(captura);
		if (indice < 0) return;
		pila.splice(indice, 1);
		actualizarEscucha();
	};
}

/** Suelta todos los manejadores. Para los tests. */
export function reiniciarTeclado(): void {
	pila.length = 0;
	actualizarEscucha();
}
