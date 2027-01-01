import { distanciaEntre } from '../../mapa/Posicion';
import { EventManager } from '../../utils/event-manager/eventManager';
import { alcanceDeLaVista, puedeVer } from '../../utils/FOV/FOV';
import Acciones from '../acciones/Acciones';
import { Estado } from '../componentes/AIComp';
import Entidad from '../Entidad';
import { Facciones, sonEnemigos } from '../Facciones';
import { distanciaDeHuidaAnte } from '../domar';
import { avisar } from './aviso';
import { UMBRAL_DE_SOSPECHA, loDescubrio, olvidarAlJugador } from '../sigilo';
import { leToca, urgencia } from './grupo';

/**
 * A más distancia que esta (en tiles, Chebyshev), `puedeVer` dice siempre que no. Se mira antes que lo demás: casi todos los actores de la cola
 * están más lejos, y saber si dos son enemigos cuesta mucho más que una resta.
 */
function alcancePosible(entidad: Entidad): number {
	return entidad.visionComp ? alcanceDeLaVista(entidad) + 0.5 : -1;
}

/**
 * El enemigo más cercano que la entidad ve (ver `puedeVer` y `sonEnemigos`), o `null`. Busca entre los actores de la
 * cola de turnos, que son todos los que tienen IA: recorrerlos es mucho más barato que recorrer los tiles del rango.
 * A igual distancia, el que actúa antes. Al jugador, solo si lo descubrió (`loDescubrio`, SIGN-4 de `specs/archivo/39-sigilo.md`).
 */
export function enemigoALaVista(entidad: Entidad): Entidad | null {
	// Quien sigue a alguien, al que le toca según su orden (SEO-2 a SEO-5 de `specs/archivo/66-seguidores.md`).
	if (entidad.seguidor) return enemigosALaVista(entidad)[0] ?? null;
	let masCercano: Entidad | null = null;
	let distanciaMinima = Infinity;
	const alcance = alcancePosible(entidad);
	for (const otro of EventManager.obtenerCola()) {
		if (!otro.posicion) continue;
		const distancia = distanciaEntre(entidad.posicion, otro.posicion);
		if (distancia > alcance || distancia >= distanciaMinima) continue;
		if (sonEnemigos(entidad, otro) && loDescubrio(entidad, otro) && puedeVer(entidad, otro)) {
			masCercano = otro;
			distanciaMinima = distancia;
		}
	}
	return masCercano;
}

/**
 * Todos los enemigos que la entidad ve, del más cercano al más lejano (HUI-1 de `specs/archivo/14-ia-ampliada.md`); a igual distancia,
 * en el orden de la cola. Al jugador, solo si lo descubrió (SIGN-4).
 */
export function enemigosALaVista(entidad: Entidad): Entidad[] {
	const alcance = alcancePosible(entidad);
	return EventManager.obtenerCola()
		.filter((otro) => otro.posicion && distanciaEntre(entidad.posicion, otro.posicion) <= alcance && sonEnemigos(entidad, otro) && loDescubrio(entidad, otro) && leToca(entidad, otro) && puedeVer(entidad, otro))
		.map((otro, orden) => ({ otro, orden, distancia: distanciaEntre(entidad.posicion, otro.posicion), urgencia: urgencia(entidad, otro) }))
		.sort((a, b) => (a.urgencia - b.urgencia) || (a.distancia - b.distancia) || (a.orden - b.orden))
		.map(({ otro }) => otro);
}

/**
 * Lo que la entidad ve y la hace huir (FAI-1 de `specs/archivo/18-fauna-y-caza.md`): sus enemigos y, si es asustadiza
 * (`aiComp.distanciaDeHuida`), los actores que no son sus aliados a esa distancia o menos. Del más cercano al más
 * lejano; a igual distancia, en el orden de la cola. Al jugador, solo si lo descubrió (SIGN-4). Uno que se amansa se deja acercar por quien lo
 * alimenta, y el ganado manso le huye a los enemigos de su dueño (`distanciaDeHuidaAnte`, DOM-5 de `specs/archivo/68-domar-y-criar.md`).
 */
export function amenazasALaVista(entidad: Entidad): Entidad[] {
	const alcance = alcancePosible(entidad);
	return EventManager.obtenerCola()
		.filter((otro) => otro !== entidad && otro.posicion && distanciaEntre(entidad.posicion, otro.posicion) <= alcance && loDescubrio(entidad, otro))
		.map((otro, orden) => ({ otro, orden, distancia: distanciaEntre(entidad.posicion, otro.posicion) }))
		.filter(({ otro, distancia }) => (
			sonEnemigos(entidad, otro)
			|| (distancia <= distanciaDeHuidaAnte(entidad, otro) && Facciones.entre(entidad, otro) !== 'aliado')
		) && puedeVer(entidad, otro))
		.sort((a, b) => (a.distancia - b.distancia) || (a.orden - b.orden))
		.map(({ otro }) => otro);
}

/**
 * Pasa la entidad al estado `nuevo` y actúa con él en este mismo turno: un goblin que ve a un enemigo ya da el primer
 * paso hacia él. Si el estado nuevo es el mismo objeto que el actual (por ejemplo, un estado inexistente que usa el
 * de `idle`, ver `AIComp`), espera en lugar de volver a llamarlo. Volver a `idle` olvida a los agresores (CAZ-4 de
 * `specs/archivo/18-fauna-y-caza.md`) y al jugador: la sospecha vuelve a 0 y borra la pista; pasar de `combat` a `searching` la deja en
 * `UMBRAL_DE_SOSPECHA`: alerta, pero sin descubrirlo en el acto (SIGN-5 de `specs/archivo/39-sigilo.md`).
 */
export function cambiarEstado(entidad: Entidad, nuevo: Estado): boolean {
	const ia = entidad.aiComp;
	const anterior = ia.estados[ia.estadoActual];
	const estadoAnterior = ia.estadoActual;
	ia.estadoActual = nuevo;
	if (nuevo === 'idle') {
		ia.agresores = undefined;
		ia.enManada = undefined;
		olvidarAlJugador(entidad);
	} else if (nuevo === 'searching' && estadoAnterior === 'combat') {
		ia.sospecha = UMBRAL_DE_SOSPECHA;
		ia.pista = undefined;
	}
	const estado = ia.estados[nuevo];
	return estado === anterior ? Acciones.esperar(entidad) : estado.actuar(entidad);
}

/**
 * La entidad vio a un enemigo estando tranquila (`idle` o `searching`): avisa a sus aliados (AVI-2 de
 * `specs/archivo/14-ia-ampliada.md`) y pasa a `combat`, actuando con él en este turno.
 */
export function entrarEnCombate(entidad: Entidad, enemigo: Entidad): boolean {
	avisar(entidad, enemigo);
	return cambiarEstado(entidad, 'combat');
}
