import { Dados } from '../src/entidades/combate';

/**
 * Dados fijos para `resolverAtaque` / `Acciones.atacar`: acierta si `acierto` es menor que la chance (por defecto,
 * siempre), la tirada de daño es `tirada` y es crítico si `critico` es menor que la chance (por defecto, nunca). Sin
 * `herida`, los golpes no hieren (HERC-2 de `specs/archivo/19-heridas-y-enfermedades.md`); con ella, cada entrada de `alGolpear` hiere
 * si es menor que su chance.
 */
export function dadosFijos({ acierto = 0, tirada = 3, critico = 0.99, herida }: { acierto?: number, tirada?: number, critico?: number, herida?: number } = {}): Dados {
	return { acierto: () => acierto, daño: () => tirada, critico: () => critico, ...(herida === undefined ? {} : { herida: () => herida }) };
}
