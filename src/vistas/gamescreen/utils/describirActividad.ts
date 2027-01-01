import { Actividad, Actividades, Progreso } from '../../../entidades/actividades/Actividades';
import Entidad from '../../../entidades/Entidad';

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;

/**
 * Un tiempo transcurrido o una duración, redondeado hacia abajo en la unidad (`45 s`, `12 min`, `1 h`, `1 h 5 min`):
 * lo que ya pasó no se muestra de más.
 */
export function duracionLegible(milisegundos: number): string {
	const segundos = Math.floor(milisegundos / SEGUNDO);
	if (segundos < 60) return `${ segundos } s`;
	const minutos = Math.floor(milisegundos / MINUTO);
	if (minutos < 60) return `${ minutos } min`;
	const horas = Math.floor(minutos / 60);
	const resto = minutos % 60;
	return resto ? `${ horas } h ${ resto } min` : `${ horas } h`;
}

/**
 * La actividad de un actor descrita para el jugador: el nombre (`Resting` en curso, `Rest` pausada), el porcentaje
 * (entero), el detalle del progreso (`12 min of 30 min`) y, pausada, por qué (`you see a goblin`) y por qué no se puede
 * retomar, si no se puede.
 */
export type ActividadMostrada = {
	nombre: string;
	enCurso: boolean;
	porcentaje: number;
	detalle: string;
	pausa?: string;
	motivoParaRetomar?: string;
};

/**
 * La actividad del actor (ACTI-1), o `null` si no tiene. El sidebar ya no la muestra: cómo se ven las acciones largas y sus
 * interrupciones queda para más adelante, según el tipo de acción.
 */
export function describirActividad(actor: Entidad): ActividadMostrada | null {
	const { actividad } = actor;
	if (!actividad) return null;
	const { verbo, gerundio } = Actividades.nombres(actividad);
	const progreso = Actividades.progreso(actor);
	const detalle = [detalleDelProgreso(progreso), ...cuantasPiezas(actividad)].join(', ');
	const enCurso = actividad.pausa === undefined;
	const mostrada: ActividadMostrada = {
		nombre: enCurso ? gerundio : mayuscula(verbo),
		enCurso,
		porcentaje: Math.round(progreso.fraccion * 100),
		detalle,
	};
	if (!enCurso) {
		mostrada.pausa = actividad.pausa;
		const motivo = Actividades.motivoParaRetomar(actor);
		if (motivo) mostrada.motivoParaRetomar = motivo;
	}
	return mostrada;
}

/** Pescando, cuántas piezas van (PEI-3 de `specs/archivo/67-pesca-y-botes.md`): `2 fish so far`. */
function cuantasPiezas({ pesca }: Actividad): string[] {
	return pesca ? [`${ pesca.piezas || 'no' } fish so far`] : [];
}

function detalleDelProgreso(progreso: Progreso): string {
	switch (progreso.tipo) {
		case 'tiempo': return `${ duracionLegible(progreso.transcurrido) } of ${ duracionLegible(progreso.total) }`;
		// Hacia arriba, como la vida del sidebar.
		case 'vida': return `Health ${ Math.ceil(progreso.actual) } / ${ progreso.maxima }`;
		// Viajar (MAPV-5 de `specs/archivo/33-mapa-del-mundo.md`).
		case 'camino': return `${ progreso.restante } ${ progreso.restante === 1 ? 'step' : 'steps' } left`;
	}
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}
