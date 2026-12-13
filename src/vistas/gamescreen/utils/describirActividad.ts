import { Actividades, Progreso } from '../../../entidades/actividades/Actividades';
import Entidad from '../../../entidades/Entidad';
import { ActividadMostrada } from '../../../store/store';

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
 * La actividad del actor como la muestra el sidebar (ACTI-1), o `null` si no tiene. El porcentaje va redondeado a un
 * entero: así cambia pocas veces y el panel no se re-renderiza en cada paso.
 */
export function actividadParaElSidebar(actor: Entidad): ActividadMostrada | null {
	const { actividad } = actor;
	if (!actividad) return null;
	const { verbo, gerundio } = Actividades.nombres(actividad);
	const progreso = Actividades.progreso(actor);
	const detalle = detalleDelProgreso(progreso);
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

function detalleDelProgreso(progreso: Progreso): string {
	switch (progreso.tipo) {
		case 'tiempo': return `${ duracionLegible(progreso.transcurrido) } of ${ duracionLegible(progreso.total) }`;
		// Hacia arriba, como la vida del sidebar.
		case 'vida': return `Health ${ Math.ceil(progreso.actual) } / ${ progreso.maxima }`;
		// Viajar (MAPV-5 de `specs/archivo/mapa-del-mundo.md`).
		case 'camino': return `${ progreso.restante } ${ progreso.restante === 1 ? 'step' : 'steps' } left`;
	}
}

export function sonLaMismaActividad(a: ActividadMostrada | null, b: ActividadMostrada | null): boolean {
	if (a === null || b === null) return a === b;
	return a.nombre === b.nombre && a.enCurso === b.enCurso && a.porcentaje === b.porcentaje && a.detalle === b.detalle
		&& a.pausa === b.pausa && a.motivoParaRetomar === b.motivoParaRetomar;
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}
