import { Dados } from '../src/entidades/combate';

/**
 * Dados fijos para `resolverAtaque` / `Acciones.atacar`: acierta si `acierto` es menor que la chance (por defecto,
 * siempre), la tirada de daño es `tirada` y es crítico si `critico` es menor que la chance (por defecto, nunca).
 */
export function dadosFijos({ acierto = 0, tirada = 3, critico = 0.99 }: { acierto?: number, tirada?: number, critico?: number } = {}): Dados {
	return { acierto: () => acierto, daño: () => tirada, critico: () => critico };
}
