import type { DatosEfecto } from '../../datos/esquemas/efectos';
import { DatosNecesidad, DatosUmbral } from '../../datos/esquemas/necesidades';
import { estaTechado } from '../../mapa/habitaciones';
import Mapa from '../../mapa/Mapa';
import { Eventos } from '../../utils/eventos/Eventos';
// `Morir` y no `Acciones`: el `EventManager` importa este archivo, y un ciclo con `Acciones` dejaría algo en `undefined`.
import Morir from '../acciones/Morir';
import { duerme } from '../actividades/durmiendo';
import { esInvulnerable } from '../debug/interruptores';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import { razaDe } from '../razas/razas';
import { sensacionTermica } from '../temperatura/temperatura';
import { ritmoPorTraits } from '../traits/traits';
import { RegistroDeNecesidades } from './RegistroDeNecesidades';

/** Al aire libre (en la superficie), dormir repone el cansancio a este ritmo (DOR-2). */
export const EFICACIA_AL_AIRE_LIBRE = 0.75;

const MS_POR_MINUTO = 60_000;

/**
 * Las necesidades (spec `specs/archivo/15-necesidades.md`): hambre, sed y cansancio. El estado es cuánto le falta al actor de
 * cada una (`actor.carencias`, en minutos de juego), que crece con el reloj (el `EventManager` llama a `avanzar` con el
 * costo de cada acción) y baja al comer, beber o dormir. Cada umbral aplica su efecto (permanente: lo quita la
 * necesidad al cambiar de umbral) y, en el extremo, el actor muere. El umbral en que está se deduce del efecto que
 * tiene: no hay más estado que guardar.
 */
export namespace Necesidades {

	/** Los datos de la necesidad. Lanza `Necesidad desconocida: <id>` si no existe. */
	export function obtener(id: string): DatosNecesidad {
		return RegistroDeNecesidades.obtener(id);
	}

	/** Las necesidades que tiene el actor, en el orden de los datos: las de su definición, sin las que su raza no tiene. */
	export function de(actor: Entidad): DatosNecesidad[] {
		const propias = actor.necesidades ?? [];
		return RegistroDeNecesidades.todas().filter(({ id }) => propias.includes(id) && ritmo(actor, id) > 0);
	}

	/**
	 * Lo que multiplican su raza (RAN-1 de `specs/archivo/26-razas.md`), sus traits (TRA-3 de `specs/archivo/27-traits.md`) y sus efectos (HRV-5 de
	 * `specs/archivo/55-agricultura-y-conservacion.md`) el ritmo al que crece la necesidad: 1 si ninguno dice nada; 0 si no la tiene.
	 */
	export function ritmo(actor: Entidad, id: string): number {
		return (razaDe(actor)?.necesidades?.[id] ?? 1) * ritmoPorTraits(actor, id) * porLosEfectos(actor, (efecto) => efecto.necesidades?.[id]);
	}

	/** Lo que multiplican entre todos los efectos que tiene el actor. */
	function porLosEfectos(actor: Entidad, factorDe: (efecto: DatosEfecto) => number | undefined): number {
		return Efectos.activos(actor).reduce((total, activo) => total * (factorDe(Efectos.obtener(activo.id)) ?? 1), 1);
	}

	/** Las carencias con que empieza un actor nuevo (el `inicial` de cada una), o `undefined` si no tiene necesidades. */
	export function iniciales(actor: Entidad): Record<string, number> | undefined {
		const necesidades = de(actor);
		if (necesidades.length === 0) return undefined;
		return Object.fromEntries(necesidades.map(({ id, inicial }) => [id, inicial]));
	}

	/**
	 * El factor de lo que baja durmiendo donde está el actor (CAMA-1 de `specs/archivo/23-construccion-y-muebles.md`): el `cama.descanso`
	 * de la feature de su tile, si es una cama; si no, 1 bajo un techo o bajo tierra, y `EFICACIA_AL_AIRE_LIBRE` a la intemperie. Por el `descanso` de sus
	 * efectos (enfermo del estómago se duerme mal, HRV-5 de `specs/archivo/55-agricultura-y-conservacion.md`).
	 */
	export function eficaciaDelDescanso(actor: Entidad): number {
		const porEfectos = porLosEfectos(actor, ({ descanso }) => descanso);
		if (!actor.posicion) return porEfectos;
		const tile = Mapa.obtenerTile(actor.posicion);
		const cama = tile.feature?.cama;
		if (cama) return cama.descanso * porEfectos;
		return (estaTechado(tile) ? 1 : EFICACIA_AL_AIRE_LIBRE) * porEfectos;
	}

	/** Cuánto le falta de la necesidad, en minutos, o `undefined` si no la tiene. */
	export function carencia(actor: Entidad, id: string): number | undefined {
		return actor.carencias?.[id];
	}

	/** El número del umbral en que está la carencia (1 el primero), o 0 si no alcanza ninguno o no la tiene. */
	export function nivel(actor: Entidad, id: string): number {
		const valor = carencia(actor, id);
		if (valor === undefined) return 0;
		return obtener(id).umbrales.filter(({ desde }) => valor >= desde).length;
	}

	/** El umbral en que está, o `null`. */
	export function umbral(actor: Entidad, id: string): DatosUmbral | null {
		const numero = nivel(actor, id);
		return numero > 0 ? obtener(id).umbrales[numero - 1] : null;
	}

	/** Si el efecto es el de un umbral de alguna necesidad (la vista no lo repite en la lista de efectos). */
	export function esEfectoDeNecesidad(idEfecto: string): boolean {
		return RegistroDeNecesidades.todas().some(({ umbrales }) => umbrales.some(({ efecto }) => efecto === idEfecto));
	}

	/**
	 * Cuánto cambia ahora la carencia por minuto de juego (despierto o, con `durmiendo`, dormido): lo que crece, por el
	 * `ritmo` de la raza y los traits; lo que baja durmiendo, por `eficaciaDelDescanso`. Una necesidad de temperatura
	 * (TEMP-4 de `specs/archivo/31-clima-y-temperatura.md`) cambia según la sensación térmica: con `d` los grados más allá de su límite,
	 * crece `d × porGrado` si `d` > 0 y, si no, baja `recuperacion + (−d) × porGrado`.
	 */
	export function cambioPorMinuto(actor: Entidad, id: string, durmiendo = duerme(actor)): number {
		const necesidad = obtener(id);
		const { temperatura } = necesidad;
		let cambio: number;
		if (temperatura) {
			const sensacion = sensacionTermica(actor);
			const grados = temperatura.sentido === 'frio' ? temperatura.limite - sensacion : sensacion - temperatura.limite;
			cambio = grados > 0 ? grados * temperatura.porGrado : -(temperatura.recuperacion + (-grados * temperatura.porGrado));
			return cambio > 0 ? cambio * ritmo(actor, id) : cambio;
		}
		cambio = (durmiendo ? necesidad.porMinutoDurmiendo : necesidad.porMinuto) ?? 0;
		return cambio * (cambio < 0 ? eficaciaDelDescanso(actor) : ritmo(actor, id));
	}

	/**
	 * Los minutos de juego que le quedan hasta morir de la necesidad si nada cambia (despierto), o `undefined` si no la
	 * tiene. Si no crece, `Infinity`.
	 */
	export function minutosParaMorir(actor: Entidad, id: string): number | undefined {
		const valor = carencia(actor, id);
		if (valor === undefined) return undefined;
		const cambio = cambioPorMinuto(actor, id, false);
		if (cambio <= 0) return Infinity;
		return Math.max(0, (obtener(id).muerte.en - valor) / cambio);
	}

	/**
	 * Hace pasar `milisegundos` de juego para las necesidades del actor (NECA-2): cada una cambia `cambioPorMinuto` (crece
	 * `porMinuto` o, si duerme, cambia `porMinutoDurmiendo`; las de temperatura, según la sensación térmica), sin bajar de 0. Después actualiza los umbrales y, si alguna llegó a su `muerte.en`, lo mata (NECA-4): sale del mapa y de la
	 * cola, y se emite `muerte` con la causa.
	 */
	export function avanzar(actor: Entidad, milisegundos: number): void {
		const carencias = actor.carencias;
		// El jugador invulnerable del menú de debug (DBGJ-3 de `specs/archivo/menu-de-debug.md`) no tiene hambre, sed ni cansancio que crezcan.
		if (!carencias || esInvulnerable(actor)) return;
		const minutos = milisegundos / MS_POR_MINUTO;
		const durmiendo = duerme(actor);
		for (const necesidad of de(actor)) {
			const cambio = cambioPorMinuto(actor, necesidad.id, durmiendo);
			carencias[necesidad.id] = Math.max(0, (carencias[necesidad.id] ?? necesidad.inicial) + (cambio * minutos));
		}
		for (const necesidad of de(actor)) {
			actualizarUmbral(actor, necesidad);
			if (carencias[necesidad.id] >= necesidad.muerte.en && morir(actor, necesidad)) return;
		}
	}

	/** Baja la carencia de la necesidad esos minutos, sin bajar de 0, y actualiza su umbral (NECA-5). Sin ella, nada. */
	export function aliviar(actor: Entidad, id: string, minutos: number): void {
		const valor = carencia(actor, id);
		if (valor === undefined) return;
		actor.carencias[id] = Math.max(0, valor - minutos);
		actualizarUmbral(actor, obtener(id));
	}

	/**
	 * Pone la carencia de la necesidad en esos minutos (al menos 0) y actualiza su umbral, que aplica o quita su efecto en el
	 * acto (DBGJ-7 de `specs/archivo/menu-de-debug.md`). No lo mata: si llega a la `muerte.en`, lo hace el próximo `avanzar`. Sin la
	 * necesidad, nada.
	 */
	export function fijar(actor: Entidad, id: string, minutos: number): void {
		if (carencia(actor, id) === undefined) return;
		actor.carencias[id] = Math.max(0, minutos);
		actualizarUmbral(actor, obtener(id));
	}

	/**
	 * Si el efecto que tiene no es el del umbral en que está, lo cambia (NECA-3): quita el anterior, aplica el nuevo y
	 * emite `necesidad`.
	 */
	function actualizarUmbral(actor: Entidad, necesidad: DatosNecesidad): void {
		const actual = umbral(actor, necesidad.id);
		const indiceActual = actual ? necesidad.umbrales.indexOf(actual) : -1;
		const indiceAnterior = necesidad.umbrales.findIndex(({ efecto }) => Efectos.tiene(actor, efecto));
		if (indiceActual === indiceAnterior) return;
		if (indiceAnterior >= 0) Efectos.quitar(actor, necesidad.umbrales[indiceAnterior].efecto);
		if (actual) Efectos.aplicar(actor, actual.efecto);
		Eventos.emitir('necesidad', { actor, necesidad, umbral: actual, empeoro: indiceActual > indiceAnterior });
	}

	/** Lo mata de la necesidad, si estaba vivo. Devuelve si murió. */
	function morir(actor: Entidad, necesidad: DatosNecesidad): boolean {
		if (actor.aiComp && !actor.aiComp.estaActivo) return false;
		const salud = actor.statsComp?.salud;
		if (salud) salud.actual = 0;
		const tile = Mapa.obtenerTile(actor.posicion);
		Morir(actor);
		Eventos.emitir('muerte', { objetivo: actor, tile, causa: necesidad.muerte.causa });
		return true;
	}

}
