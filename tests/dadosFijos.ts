import { Dados } from '../src/entidades/combate';
import { PARTE_TORSO } from '../src/entidades/RegistroDeCuerpos';

/**
 * Dados fijos para `resolverAtaque` / `Acciones.atacar`: acierta si `acierto` es menor que la chance (por defecto,
 * siempre), la tirada de daño es `tirada` y es crítico si `critico` es menor que la chance (por defecto, nunca). Sin
 * `herida`, los golpes no hieren (HERC-2 de `specs/archivo/19-heridas-y-enfermedades.md`); con ella, cada entrada de `alGolpear` hiere
 * si es menor que su chance. Pega en `parte` (por defecto, el torso; PCG-4 de `specs/archivo/50-partes-del-cuerpo.md`) si el defensor la tiene.
 */
export function dadosFijos({ acierto = 0, tirada = 3, critico = 0.99, herida, parte = PARTE_TORSO }: {
	acierto?: number, tirada?: number, critico?: number, herida?: number, parte?: string,
} = {}): Dados {
	return { acierto: () => acierto, daño: () => tirada, parte: () => parte, critico: () => critico, ...(herida === undefined ? {} : { herida: () => herida }) };
}
