import { Efectos } from '../../../entidades/efectos/Efectos';
import Entidad from '../../../entidades/Entidad';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { NecesidadMostrada } from '../../../store/store';
import { tiempoRestante } from './describirEfecto';

const MS_POR_MINUTO = 60_000;

/**
 * Las necesidades del actor como las muestra el sidebar (NECI-1 de `specs/archivo/15-necesidades.md`): el estado en texto (el
 * nombre del efecto del umbral o, sin umbral, el `normal`), el nivel (para el color) y, para el `title`, qué le pasa y
 * cuánto falta para el umbral siguiente o, en el último, para morir. El tiempo va en horas o minutos redondeados hacia
 * arriba: cambia pocas veces y el sidebar no se re-renderiza en cada paso. Las de temperatura (el frío y el calor) no: el
 * sidebar las muestra juntas, en la línea del abrigo (CLII-1 de `specs/archivo/31-clima-y-temperatura.md`, `describirClima.ts`).
 */
export function necesidadesParaElSidebar(actor: Entidad): NecesidadMostrada[] {
	return Necesidades.de(actor).filter(({ temperatura }) => !temperatura).map((necesidad) => {
		const nivel = Necesidades.nivel(actor, necesidad.id);
		const umbral = Necesidades.umbral(actor, necesidad.id);
		const efecto = umbral ? Efectos.obtener(umbral.efecto) : null;
		const falta = cuantoFalta(actor, necesidad.id);
		return {
			id: necesidad.id,
			nombre: mayuscula(necesidad.nombre),
			estado: efecto ? mayuscula(efecto.nombre) : necesidad.normal,
			nivel,
			grave: nivel >= 2,
			titulo: [efecto?.descripcion, falta].filter(Boolean).join(' '),
		};
	});
}

/**
 * Cuánto falta, despierto y si nada cambia, para el umbral siguiente de la necesidad (`You will be hungry in about 2 h.`) o,
 * en el último, para morir. Si no crece (el frío, abrigado), `null`.
 */
export function cuantoFalta(actor: Entidad, id: string): string | null {
	const necesidad = Necesidades.obtener(id);
	const cambio = Necesidades.cambioPorMinuto(actor, id, false);
	if (cambio <= 0) return null;
	const carencia = Necesidades.carencia(actor, id) ?? 0;
	const siguiente = necesidad.umbrales[Necesidades.nivel(actor, id)];
	if (siguiente) {
		const minutos = (siguiente.desde - carencia) / cambio;
		return `You will be ${ Efectos.obtener(siguiente.efecto).nombre } in about ${ tiempoRestante(minutos * MS_POR_MINUTO) }.`;
	}
	const minutos = Necesidades.minutosParaMorir(actor, id);
	return `You will die of ${ necesidad.muerte.causa } in about ${ tiempoRestante(minutos * MS_POR_MINUTO) }.`;
}

/** Lo que muestra el sidebar: `Hunger: Hungry`, y con la marca `!` en los umbrales graves (el color no es lo único). */
export function textoDeNecesidad(necesidad: NecesidadMostrada): string {
	return `${ necesidad.nombre }: ${ necesidad.grave ? '! ' : '' }${ necesidad.estado }`;
}

export function sonLasMismasNecesidades(a: NecesidadMostrada[], b: NecesidadMostrada[]): boolean {
	return a.length === b.length && a.every((necesidad, i) => necesidad.id === b[i].id && necesidad.estado === b[i].estado
		&& necesidad.nivel === b[i].nivel && necesidad.titulo === b[i].titulo);
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}
