import { Efectos } from '../../../entidades/efectos/Efectos';
import Entidad from '../../../entidades/Entidad';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { NecesidadMostrada } from '../../../store/store';
import { tiempoRestante } from './describirEfecto';

const MS_POR_MINUTO = 60_000;

/**
 * Las necesidades del actor como las muestra el sidebar (NECI-1 de `specs/archivo/necesidades.md`): el estado en texto (el
 * nombre del efecto del umbral o, sin umbral, el `normal`), el nivel (para el color) y, para el `title`, qué le pasa y
 * cuánto falta para el umbral siguiente o, en el último, para morir. El tiempo va en horas o minutos redondeados hacia
 * arriba: cambia pocas veces y el sidebar no se re-renderiza en cada paso.
 */
export function necesidadesParaElSidebar(actor: Entidad): NecesidadMostrada[] {
	return Necesidades.de(actor).map((necesidad) => {
		const nivel = Necesidades.nivel(actor, necesidad.id);
		const umbral = Necesidades.umbral(actor, necesidad.id);
		const efecto = umbral ? Efectos.obtener(umbral.efecto) : null;
		const carencia = Necesidades.carencia(actor, necesidad.id);
		const siguiente = necesidad.umbrales[nivel];
		let falta: string;
		if (siguiente) {
			const minutos = (siguiente.desde - carencia) / (necesidad.porMinuto * Necesidades.ritmo(actor, necesidad.id));
			falta = `You will be ${ Efectos.obtener(siguiente.efecto).nombre } in about ${ tiempoRestante(minutos * MS_POR_MINUTO) }.`;
		} else {
			const minutos = Necesidades.minutosParaMorir(actor, necesidad.id);
			falta = `You will die of ${ necesidad.muerte.causa } in about ${ tiempoRestante(minutos * MS_POR_MINUTO) }.`;
		}
		return {
			id: necesidad.id,
			nombre: mayuscula(necesidad.nombre),
			estado: efecto ? mayuscula(efecto.nombre) : necesidad.normal,
			nivel,
			grave: nivel >= 2,
			titulo: efecto ? `${ efecto.descripcion } ${ falta }` : falta,
		};
	});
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
