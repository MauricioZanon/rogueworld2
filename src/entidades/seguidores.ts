import type { ClaseDeSeguidor, DatosContrato } from '../datos/esquemas/componentes';
import { distanciaEntre, type PosicionLocal } from '../mapa/Posicion';
import { diaDeCobro } from '../utils/tiempo/calendario';
import { Tiempo } from '../utils/tiempo/Tiempo';
import { Eventos } from '../utils/eventos/Eventos';
import type Entidad from './Entidad';
import { sonEnemigos } from './Facciones';
import { nombreDe } from './monturas';
import { nuevoEstadoDelGanado } from './ganado';
import { anotarSeguidor, borrarSeguidor, claseDe, esGanado, jefeDe, seguidoresDe } from './registroDeSeguidores';
import { IDS_SKILLS } from './skills/RegistroDeSkills';
import { Skills } from './skills/Skills';
import { Stats } from './stats/stats';
import { mandarALaAldea } from './volverALaAldea';

export { claseDe, jefeDe, seguidoresDe, sonDelMismoGrupo } from './registroDeSeguidores';

/**
 * Los seguidores (spec `specs/archivo/66-seguidores.md`): el vínculo de un actor con su jefe, los cupos, las órdenes y la lealtad. Un seguidor es un
 * actor común con `actor.seguidor`. Sin dependencias de `Acciones` ni del `EventManager`: las acciones están en `acciones/Seguidores.ts`, lo que
 * cobra y come, en `sustento.ts`, y lo que hace en su turno, en `AI-states/SeguidorAI.ts`.
 */

export const ORDENES = ['seguir', 'esperar', 'proteger', 'atacar'] as const;
export type Orden = typeof ORDENES[number];

/** El vínculo de un seguidor con su jefe (SEG-2). */
export type Seguidor = {
	/** El `idInstancia` de su jefe. */
	de: number,
	orden: Orden,
	/** `esperar`: dónde. */
	lugar?: PosicionLocal,
	/** `atacar`: el `idInstancia` de a quién. */
	objetivo?: number,
	/** `atacar`: a qué orden vuelve cuando su objetivo muere o se pierde (SEO-5). */
	anterior?: Exclude<Orden, 'atacar'>,
	/** De 0 a 100: en 0 se va (SEL-4). */
	lealtad: number,
	/** Desde cuándo lo sigue, en ms de juego. */
	desde: number,
	/** El último día de cobro (`diaDeCobro`) que se le cobró, bien o mal. */
	dia: number,
	/** El último que pagó el jefe, si cobra, y el último en que comió. */
	pagadoHasta?: number,
	comidoHasta: number,
	/** Los `idInstancia` de lo que tenía al llegar: no lo da (SEL-5). */
	suyos: number[],
	/** Ya se avisó que está malherido (SEI-4). */
	malherido?: true,
};

export const LEALTAD_MAXIMA = 100;
/** Por debajo de esta lealtad huye con la mitad de la vida (SEL-4). */
export const LEALTAD_BAJA = 25;
/** Lo que pierde con un golpe de su jefe (SEL-3). */
export const LEALTAD_POR_UN_GOLPE = -15;
/** Lo que gana al vencer juntos a un jefe con nombre. */
export const LEALTAD_POR_VENCER_A_UN_JEFE = 10;

/** Lo que practican `speechcraft` (SEG-8) y `animal_handling` (SEG-9). */
export const PRACTICA_POR_TRATO = 5;
export const PRACTICA_POR_ENCARGO = 30;
export const PRACTICA_POR_CONTRATAR = 40;
export const PRACTICA_POR_GANARSE_UN_ANIMAL = 40;
export const PRACTICA_POR_PERSONA = 20;
export const PRACTICA_POR_ANIMAL = 20;

/** Lo de quien no tiene `contrato` en los datos (solo el menú de debug lo puede unir): no cobra. */
const CONTRATO_POR_DEFECTO = Object.freeze({ precio: 0, salario: 0, lealtad: 50 });
const SIN_LUGAR: Readonly<Record<ClaseDeSeguidor, string>> = Object.freeze({
	persona: 'You can\'t lead any more people.',
	animal: 'You can\'t handle any more animals.',
});

export function contratoDe(actor: Entidad): DatosContrato {
	return actor.contrato ?? { ...CONTRATO_POR_DEFECTO, clase: claseDe(actor) };
}

/** Cuántos de esa clase puede llevar (SEG-8, SEG-9). */
export function cupoDe(jefe: Entidad, clase: ClaseDeSeguidor): number {
	return Stats.valor(jefe, clase === 'animal' ? 'cupoDeAnimales' : 'cupoDePersonas');
}

/** Los de esa clase que lo siguen. */
export function seguidoresDeClase(jefe: Entidad, clase: ClaseDeSeguidor): Entidad[] {
	return seguidoresDe(jefe).filter((seguidor) => claseDe(seguidor) === clase);
}

/** Por qué no puede sumar a otro de esa clase (SEG-5), o `undefined`. Si un cupo bajó, los que ya están se quedan (SEG-10). */
export function motivoPorElCupo(jefe: Entidad, clase: ClaseDeSeguidor): string | undefined {
	return seguidoresDeClase(jefe, clase).length >= cupoDe(jefe, clase) ? SIN_LUGAR[clase] : undefined;
}

/** Por qué el actor no puede unirse a ese jefe (SEG-5), o `undefined`. */
export function motivoParaNoUnirse(actor: Entidad, jefe: Entidad): string | undefined {
	if (actor === jefe || !actor.aiComp || actor.flags.has('JUGADOR') || actor.montura) return `The ${ nombreDe(actor) } can't follow you.`;
	const suJefe = jefeDe(actor);
	if (suJefe) return suJefe === jefe ? 'They already follow you.' : 'They follow someone else.';
	if (sonEnemigos(actor, jefe)) return `The ${ nombreDe(actor) } is hostile to you.`;
	return motivoPorElCupo(jefe, claseDe(actor));
}

function idDe(actor: Entidad): number {
	return (actor as { idInstancia?: number }).idInstancia;
}

/**
 * Crea el vínculo (SEG-5): desde ahora está del lado de su jefe, con la orden `seguir` y la IA de un seguidor. El día en que se une ya está pago
 * y comido. Lo practica el jefe. Emite `seguidorSeUnio`. No mira si puede (`motivoParaNoUnirse`).
 */
export function vincular(actor: Entidad, jefe: Entidad): void {
	if (esGanado(actor)) {
		vincularGanado(actor, jefe);
		return;
	}
	const contrato = contratoDe(actor);
	const dia = diaDeCobro();
	const items = [...(actor.inventarioComp?.items ?? []), ...Object.values(actor.inventarioComp?.equipo ?? {})];
	actor.seguidor = {
		de: idDe(jefe), orden: 'seguir', lealtad: contrato.lealtad, desde: Tiempo.obtenerTranscurrido(), dia, comidoHasta: dia,
		...(contrato.salario > 0 ? { pagadoHasta: dia } : {}), suyos: items.filter((item) => !!item).map(({ idInstancia }) => idInstancia),
	};
	delete actor.atado;
	delete actor.vuelve;
	anotarSeguidor(actor, jefe);
	empezarTranquilo(actor);
	const [skill, puntos] = contrato.clase === 'animal'
		? [IDS_SKILLS.animales, PRACTICA_POR_GANARSE_UN_ANIMAL] as const
		: [IDS_SKILLS.trato, PRACTICA_POR_CONTRATAR] as const;
	Skills.practicar(jefe, skill, puntos);
	Eventos.emitir('seguidorSeUnio', { actor, jefe });
}

/** Con la IA de quien sigue a alguien, y sin acordarse de nadie. */
function empezarTranquilo(actor: Entidad): void {
	const ia = actor.aiComp;
	ia.empezarASeguir({ esGanado: esGanado(actor) });
	ia.estadoActual = 'idle';
	ia.agresores = undefined;
	ia.ultimaPosicionVista = undefined;
	ia.busqueda = undefined;
	ia.pista = undefined;
	ia.sospecha = 0;
}

/**
 * El vínculo de un animal de corral manso (`specs/archivo/68-domar-y-criar.md`): es de su dueño, con toda la confianza, y se queda donde está. No
 * cobra, no come de lo que lleva él ni ocupa un cupo. Ya no es de la zona que lo crió. No emite nada: avisa quien lo amansa o lo vende.
 */
function vincularGanado(actor: Entidad, jefe: Entidad): void {
	const dia = diaDeCobro();
	const ahora = Tiempo.obtenerTranscurrido();
	actor.seguidor = {
		de: idDe(jefe), orden: 'esperar', ...(actor.posicion ? { lugar: { ...actor.posicion } } : {}), lealtad: LEALTAD_MAXIMA, desde: ahora, dia, comidoHasta: dia, suyos: [],
	};
	actor.confianza = { ...actor.confianza, de: idDe(jefe), valor: LEALTAD_MAXIMA, vistoEn: ahora };
	actor.corral = nuevoEstadoDelGanado(ahora);
	delete actor.origen;
	anotarSeguidor(actor, jefe);
	empezarTranquilo(actor);
}

/** Por qué dejó de seguir: lo despidió su jefe, perdió la lealtad o murió. */
export type MotivoDeSeparacion = 'despedido' | 'lealtad' | 'muerte';

/**
 * Rompe el vínculo (SEG-5, SEG-7, SEL-4): vuelve a su facción y a la IA de sus datos y, si vive y es de una aldea, vuelve a una (SEG-11). Emite
 * `seguidorMurio` o `seguidorSeFue`.
 */
export function desvincular(actor: Entidad, motivo: MotivoDeSeparacion): void {
	const jefe = jefeDe(actor);
	if (!actor.seguidor || !jefe) return;
	borrarSeguidor(actor);
	delete actor.seguidor;
	actor.aiComp.dejarDeSeguir();
	// El ganado no era un compañero: no hay a quién avisar ni adónde volver.
	if (esGanado(actor)) {
		delete actor.corral;
		if (motivo !== 'muerte') actor.aiComp.estadoActual = 'idle';
		return;
	}
	if (motivo === 'muerte') {
		Eventos.emitir('seguidorMurio', { actor, jefe });
		return;
	}
	actor.aiComp.estadoActual = 'idle';
	actor.aiComp.ultimaPosicionVista = undefined;
	actor.aiComp.busqueda = undefined;
	mandarALaAldea(actor);
	Eventos.emitir('seguidorSeFue', { actor, jefe, motivo });
}

/** Le suma (o le resta) lealtad, de 0 a `LEALTAD_MAXIMA`. En 0 se va (SEL-4). */
export function cambiarLealtad(actor: Entidad, cuanto: number): void {
	if (!actor.seguidor) return;
	actor.seguidor.lealtad = Math.max(0, Math.min(LEALTAD_MAXIMA, actor.seguidor.lealtad + cuanto));
	if (actor.seguidor.lealtad === 0) desvincular(actor, 'lealtad');
}

/**
 * Le da una orden (SEO-2 a SEO-5), sin gastar el turno de nadie: `esperar`, donde está o en `lugar`; `atacar`, a `objetivo` (sin él, no hace
 * nada). Deja lo que estaba haciendo. Devuelve si la dio.
 */
export function ordenar(actor: Entidad, orden: Orden, { lugar, objetivo }: { lugar?: PosicionLocal, objetivo?: Entidad } = {}): boolean {
	const vinculo = actor.seguidor;
	if (!vinculo || (orden === 'atacar' && !objetivo)) return false;
	// Al terminar de atacar vuelve a lo que hacía; `proteger` tampoco se pierde.
	const anterior = vinculo.orden === 'atacar' ? vinculo.anterior : vinculo.orden;
	vinculo.orden = orden;
	if (orden === 'atacar') {
		vinculo.objetivo = idDe(objetivo);
		vinculo.anterior = anterior;
		actor.aiComp.ultimaPosicionVista = objetivo.posicion && { ...objetivo.posicion };
	} else {
		delete vinculo.objetivo;
		delete vinculo.anterior;
	}
	if (orden === 'esperar') vinculo.lugar = { ...(lugar ?? actor.posicion) };
	else if (orden !== 'atacar' || anterior !== 'esperar') delete vinculo.lugar;
	if (actor.aiComp.estadoActual !== 'flee') {
		actor.aiComp.estadoActual = 'idle';
		if (orden !== 'atacar') actor.aiComp.ultimaPosicionVista = undefined;
	}
	return true;
}

/** Hasta cuántos tiles se oye una orden: es gritar dos palabras. */
export const ALCANCE_DE_UNA_ORDEN = 20;

/** Por qué el jefe no le puede dar órdenes, o `undefined`: no lo sigue o está tan lejos que no lo oye. */
export function motivoParaNoOrdenar(jefe: Entidad, actor: Entidad): string | undefined {
	if (jefeDe(actor) !== jefe) return `The ${ nombreDe(actor) } doesn't follow you.`;
	const loOye = !!actor.posicion && !!jefe.posicion && distanciaEntre(jefe.posicion, actor.posicion) <= ALCANCE_DE_UNA_ORDEN;
	return loOye ? undefined : `${ comoSeLlama(actor) } is too far away to hear you.`;
}

/** Los seguidores que oyen una orden de su jefe. */
export function losQueOyen(jefe: Entidad): Entidad[] {
	return seguidoresDe(jefe).filter((actor) => !motivoParaNoOrdenar(jefe, actor));
}

/** Se quedó atrás (SEM-2, SEM-5): espera donde está a que vuelvan. Avisa con `seguidorSeQueda`. Si ya esperaba, nada. */
export function quedarseEsperando(actor: Entidad): void {
	const jefe = jefeDe(actor);
	if (!jefe || actor.seguidor?.orden === 'esperar') return;
	ordenar(actor, 'esperar');
	Eventos.emitir('seguidorSeQueda', { actor, jefe });
}

/** Terminó de atacar (SEO-5): vuelve a la orden de antes. */
export function dejarDeAtacar(actor: Entidad): void {
	const vinculo = actor.seguidor;
	if (vinculo?.orden === 'atacar') ordenar(actor, vinculo.anterior ?? 'seguir', { lugar: vinculo.lugar });
}

/** Con qué parte de la vida se avisa que está malherido, y con cuál deja de estarlo. */
const MALHERIDO = 0.25;
const REPUESTO = 0.5;

/** Avisa con `seguidorMalherido` cuando le queda poca vida (SEI-4), una vez hasta que se repone. La llama el `EventManager` en su turno. */
export function revisarSuVida(actor: Entidad): void {
	const vinculo = actor.seguidor;
	const jefe = jefeDe(actor);
	const salud = actor.statsComp?.salud;
	if (!vinculo || !jefe || !salud) return;
	const parte = salud.actual / Stats.valor(actor, 'saludMaxima');
	if (parte > REPUESTO) delete vinculo.malherido;
	if (parte > MALHERIDO || vinculo.malherido) return;
	vinculo.malherido = true;
	Eventos.emitir('seguidorMalherido', { actor, jefe });
}

/** El que venció a un jefe con nombre: ganan lealtad los que lo siguen (SEL-3), o su grupo si lo venció un seguidor. */
export function celebrar(vencedor: Entidad): void {
	seguidoresDe(jefeDe(vencedor) ?? vencedor).forEach((seguidor) => cambiarLealtad(seguidor, LEALTAD_POR_VENCER_A_UN_JEFE));
}

/** El jugador comerció con esa persona o le cobró un encargo: practica el trato (SEG-8). El comercio, una vez por día con cada una. */
export function practicarElTrato(jugador: Entidad, otro: Entidad, dia: number): void {
	if (otro.ultimoTrato === dia) return;
	otro.ultimoTrato = dia;
	Skills.practicar(jugador, IDS_SKILLS.trato, PRACTICA_POR_TRATO);
}

/** Cómo se lo nombra: su nombre propio o `Your hound`; en medio de una frase, `your hound`. */
export function comoSeLlama(actor: Entidad, { enMedio = false } = {}): string {
	return actor.nombrePropio ?? `${ enMedio ? 'your' : 'Your' } ${ nombreDe(actor) }`;
}
