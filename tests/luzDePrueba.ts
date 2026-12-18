import { usarLuzNatural } from '../src/utils/FOV/luz';

/**
 * Para los tests que arman su mapa bajo tierra (donde todo es pared salvo lo que se excava) y no son de la luz: todos
 * los niveles con luz de día, como antes de que existiera la oscuridad (spec `specs/archivo/16-luz-y-fuego.md`). Registra los
 * `beforeEach` y `afterEach` del archivo o del `describe` en que se llama.
 */
export function conTodoIluminado(): void {
	beforeEach(() => {
		usarLuzNatural(() => 1);
	});
	afterEach(() => {
		usarLuzNatural(null);
	});
}
