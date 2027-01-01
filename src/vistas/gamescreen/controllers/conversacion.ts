import Acciones from '../../../entidades/acciones/Acciones';
import { motivoParaComprarGanado } from '../../../entidades/acciones/ComprarGanado';
import { motivoParaComprarMontura, precioDeMontura } from '../../../entidades/acciones/Montar';
import { motivoParaNoComerciar, monedasDe } from '../../../entidades/comercio';
import { motivoParaNoHablar, nombreConOficio, saludoDe } from '../../../entidades/conversacion';
import type Entidad from '../../../entidades/Entidad';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { loQueHaceLaReceta } from '../../../entidades/crafteo/crafteo';
import Definiciones from '../../../entidades/Definiciones';
import { Leccion, TipoDeLeccion, idDeLeccion, leccionDe, leccionesDe, motivoParaNoAprender, motivoParaNoAprenderDe } from '../../../entidades/maestros';
import { motivoParaNoAlquilar } from '../../../entidades/posada';
import { presentacionDe } from '../../../entidades/mapaDelMundo/variantes';
import { escucharRumor } from '../../../entidades/rumores';
import { esUnLiberado, motivoParaNoContratar, seContrata } from '../../../entidades/reclutar';
import { motivoParaNoUnirse } from '../../../entidades/seguidores';
import { motivoParaNoAbrirSello } from '../../../entidades/sellos';
import { reponer } from '../../../entidades/reposicion';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Opcion } from '../../componentes/ListaDeOpciones';
import { describirHechizo, nombreDelHechizo } from '../utils/describirHechizo';
import { MensajeConsola } from '../utils/MensajeConsola';
import { abrirComercio } from './controlComercio';
import { cobrarEnConversacion, daTrabajo, opcionesParaCobrar } from './controlEncargos';
import { turnoEnVentana } from './turnoEnVentana';

/**
 * La conversación con un NPC (ALDI-2 de `specs/archivo/32-aldeas-npc-y-comercio.md`) y lo que enseña (ALDI-4): ventanas que leen al NPC del
 * tile y al jugador al dibujarse (el juego está en pausa mientras están abiertas).
 */

/**
 * `montura:<id>`: comprar esa montura (MONI-3 de `specs/archivo/43-monturas-y-carros.md`). `ganado:<id>`: comprar ese animal (DOM-6 de
 * `specs/archivo/68-domar-y-criar.md`). `cobrar:<id>`: cobrar ese encargo (ENI-1 de `specs/archivo/59-encargos.md`).
 */
export type IdOpcionDeConversacion = 'comerciar' | 'aprender' | 'alquilar' | 'sello' | 'contratar' | 'unirse' | 'aCasa' | 'trabajo' | 'noticias' | 'adios' | `montura:${ string }` | `ganado:${ string }` | `cobrar:${ string }`;

/** Las letras de las opciones para comprar monturas y ganado, en orden: no repiten las de las demás opciones. */
const LETRAS_DE_MONTURAS = 'bcdefhijk';

/** El NPC del tile en esa posición, si hay uno. */
export function npcEn(posicion: PosicionLocal): Entidad | null {
	return Mapa.obtenerTile(posicion).actor ?? null;
}

/**
 * Abre la conversación con el NPC en esa posición (la acción `hablar`, ALDI-1). Con la partida terminada o si ya no se
 * puede hablar con él, la consola dice por qué.
 */
export function abrirConversacion(posicion: PosicionLocal): void {
	if (EventManager.partidaTerminada()) return;
	const { player, setVentana } = useStore.getState();
	const npc = npcEn(posicion);
	const motivo = npc ? motivoParaNoHablar(player, npc) : 'There\'s nobody there.';
	if (motivo) {
		avisar(motivo);
		return;
	}
	// Un mercader repone su mercadería al abrir la conversación, si pasó una semana (RNM-2 de `specs/archivo/53-renovacion-del-mundo.md`).
	reponer(npc);
	setVentana({ tipo: 'conversacion', posicion: { ...posicion } });
}

export function cerrarConversacion(): void {
	useStore.getState().setVentana(null);
}

/** El título de la conversación, el comercio y las lecciones: `Aldric, the merchant`. */
export function tituloDelNPC(posicion: PosicionLocal): string {
	const npc = npcEn(posicion);
	return npc ? nombreConOficio(npc) : '';
}

/** Lo que dice el NPC al abrir la conversación (entre comillas) o, si se le preguntó algo, su respuesta. */
export function loQueDice(posicion: PosicionLocal, respuesta?: string): string {
	const npc = npcEn(posicion);
	return `"${ respuesta ?? (npc ? saludoDe(npc) : '') }"`;
}

/**
 * Las opciones de la conversación (ALDI-2): `Trade` (si comercia), `Learn` (si enseña), una por cada montura y cada animal que vende (`Buy a horse
 * (225 c)`, MONI-3 de `specs/archivo/43-monturas-y-carros.md`), una por cada encargo que paga su aldea (`Hand over 10 hides`, ENI-1 de `specs/archivo/59-encargos.md`), `Any work?` si es
 * de una aldea, `Any news?` y `Goodbye`, con el motivo si no se puede.
 */
export function opcionesDeConversacion(posicion: PosicionLocal): Opcion[] {
	const { player } = useStore.getState();
	const npc = npcEn(posicion);
	const opciones: Opcion[] = [];
	if (npc?.comercio) opciones.push({ id: 'comerciar', letra: 't', texto: 'Trade', motivo: motivoParaNoComerciar(player, npc) });
	if (npc?.maestro) opciones.push({ id: 'aprender', letra: 'l', texto: 'Learn', motivo: motivoParaNoAprender(player, npc) });
	(npc?.comercio?.monturas ?? []).forEach((id, i) => {
		const nombre = Definiciones.obtener(id).nombreComp?.nombre ?? id;
		opciones.push({
			id: `montura:${ id }`, letra: LETRAS_DE_MONTURAS[i], texto: `Buy a ${ nombre } (${ precioDeMontura(npc, id) } c)`,
			motivo: motivoParaComprarMontura(player, npc, id),
		});
	});
	(npc?.comercio?.ganado ?? []).forEach((id, i) => {
		const { nombreComp, ganado } = Definiciones.obtener(id);
		opciones.push({
			id: `ganado:${ id }`, letra: LETRAS_DE_MONTURAS[(npc.comercio.monturas?.length ?? 0) + i], texto: `Buy a ${ nombreComp.nombre } (${ ganado.precio } c)`,
			motivo: motivoParaComprarGanado(player, npc, id),
		});
	});
	// La cama de la posada y los sellos del hechicero (LPB-4 y LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`).
	if (npc?.posada) {
		opciones.push({ id: 'alquilar', letra: 'r', texto: `Rent a bed for the night (${ npc.posada.precio } c)`, motivo: motivoParaNoAlquilar(player, npc) });
	}
	if (npc?.abreSellos) opciones.push({ id: 'sello', letra: 'o', texto: 'Ask to open the sealed room', motivo: motivoParaNoAbrirSello(player, npc) });
	// El que se contrata y el cautivo libre (SEC-3, SEC-5 de `specs/archivo/66-seguidores.md`).
	if (npc && seContrata(npc)) {
		const { precio, salario } = npc.contrato;
		opciones.push({ id: 'contratar', letra: 'h', texto: `Hire (${ precio } c, then ${ salario } c a day)`, motivo: motivoParaNoContratar(player, npc) });
	}
	if (npc && esUnLiberado(npc)) {
		opciones.push({ id: 'unirse', letra: 'c', texto: 'Come with me', motivo: motivoParaNoUnirse(npc, player) }, { id: 'aCasa', letra: 'm', texto: 'Go home' });
	}
	if (npc) opciones.push(...opcionesParaCobrar(npc));
	if (daTrabajo(npc) && !npc.contrato) opciones.push({ id: 'trabajo', letra: 'w', texto: 'Any work?' });
	opciones.push({ id: 'noticias', letra: 'n', texto: 'Any news?' });
	opciones.push({ id: 'adios', letra: 'g', texto: 'Goodbye' });
	return opciones;
}

/** Lo que pasa al elegir una opción de la conversación con el NPC en esa posición. */
export function elegirEnConversacion(posicion: PosicionLocal, id: IdOpcionDeConversacion): void {
	const { setVentana } = useStore.getState();
	const npc = npcEn(posicion);
	if (!npc || id === 'adios') {
		cerrarConversacion();
		return;
	}
	if (id.startsWith('montura:')) {
		comprarMontura(posicion, id.slice('montura:'.length));
	} else if (id.startsWith('ganado:')) {
		const animal = id.slice('ganado:'.length);
		tratarEnConversacion(posicion, (jugador, mercader) => motivoParaComprarGanado(jugador, mercader, animal), (jugador) => Acciones.comprarGanado(jugador, npc, animal));
	} else if (id.startsWith('cobrar:')) {
		cobrarEnConversacion(posicion, id.slice('cobrar:'.length));
	} else if (id === 'alquilar') {
		tratarEnConversacion(posicion, motivoParaNoAlquilar, (jugador) => Acciones.alquilarCama(jugador, npc));
	} else if (id === 'sello') {
		tratarEnConversacion(posicion, motivoParaNoAbrirSello, (jugador) => Acciones.abrirSello(jugador, npc));
	} else if (id === 'contratar') {
		tratarEnConversacion(posicion, motivoParaNoContratar, (jugador) => Acciones.contratar(jugador, npc));
	} else if (id === 'unirse') {
		tratarEnConversacion(posicion, (jugador, otro) => motivoParaNoUnirse(otro, jugador), (jugador) => Acciones.unirse(npc, jugador));
	} else if (id === 'aCasa') {
		tratarEnConversacion(posicion, () => undefined, (jugador) => Acciones.mandarACasa(jugador, npc));
		cerrarConversacion();
	} else if (id === 'trabajo') {
		setVentana({ tipo: 'trabajo', posicion: { ...posicion } });
	} else if (id === 'comerciar') {
		abrirComercio(posicion);
	} else if (id === 'aprender') {
		setVentana({ tipo: 'lecciones', posicion: { ...posicion } });
	} else {
		// El rumor queda anotado en el mapa del jugador (MAPI-6 de `specs/archivo/33-mapa-del-mundo.md`).
		const { texto, locacion, nueva } = escucharRumor(useStore.getState().player, npc);
		setVentana({ tipo: 'conversacion', posicion: { ...posicion }, respuesta: texto });
		if (nueva) avisar(`You mark the ${ presentacionDe(locacion, useStore.getState().player).nombre } on your map.`);
	}
}

/**
 * Le compra la montura al NPC en esa posición (MONI-3 de `specs/archivo/43-monturas-y-carros.md`): un turno con la ventana abierta. Si no se puede,
 * la consola dice por qué.
 */
function comprarMontura(posicion: PosicionLocal, id: string): void {
	const npc = npcEn(posicion);
	tratarEnConversacion(
		posicion, (jugador, mercader) => motivoParaComprarMontura(jugador, mercader, id), (jugador) => Acciones.comprarMontura(jugador, npc, id)
	);
}

/** Hace algo con el NPC en esa posición: un turno con la conversación abierta o, si no se puede, la consola dice por qué. */
function tratarEnConversacion(
	posicion: PosicionLocal, motivoParaNoHacerlo: (jugador: Entidad, npc: Entidad) => string | undefined, hacer: (jugador: Entidad) => boolean
): void {
	const npc = npcEn(posicion);
	if (!npc || !EventManager.esTurnoDelJugador()) return;
	const motivo = motivoParaNoHacerlo(useStore.getState().player, npc);
	if (motivo) {
		avisar(motivo);
		return;
	}
	turnoEnVentana(hacer, {
		cerrar: cerrarConversacion,
		refrescar: () => useStore.getState().setVentana({ tipo: 'conversacion', posicion: { ...posicion } }),
	});
}

/** Vuelve de las lecciones, del comercio o de los encargos a la conversación con el NPC en esa posición. */
export function volverALaConversacion(posicion: PosicionLocal): void {
	if (npcEn(posicion)) {
		useStore.getState().setVentana({ tipo: 'conversacion', posicion: { ...posicion } });
	} else {
		cerrarConversacion();
	}
}

/** `30 min`, `1 h 30 min`. */
export function textoDeDuracion(milisegundos: number): string {
	const minutos = Math.round(milisegundos / 60_000);
	if (minutos < 60) return `${ minutos } min`;
	const horas = Math.floor(minutos / 60);
	const resto = minutos % 60;
	return resto ? `${ horas } h ${ resto } min` : `${ horas } h`;
}

function textoDeLeccion(leccion: Leccion): string {
	if (leccion.tipo === 'receta') {
		return `Recipe: ${ loQueHaceLaReceta({ ...leccion.receta, resultado: { id: leccion.receta.resultado.id } }) } (${ leccion.precio } c)`;
	}
	if (leccion.tipo === 'hechizo') return `Spell: ${ leccion.hechizo.nombre } (${ leccion.precio } c)`;
	return `${ leccion.skill.nombre } ${ leccion.nivel } (${ leccion.precio } c, ${ textoDeDuracion(leccion.duracion) })`;
}

const GRUPOS_DE_LECCIONES: Record<TipoDeLeccion, string> = { receta: 'Recipes', skill: 'Skills', hechizo: 'Spells' };

/** Lo que se ve al lado de una lección resaltada. */
function detalleDeLeccion(leccion: Leccion): string[] {
	if (leccion.tipo === 'receta') return ['Learn it now.'];
	if (leccion.tipo === 'hechizo') {
		const { player } = useStore.getState();
		return [`${ nombreDelHechizo(leccion.hechizo) }: learn it now.`, ...describirHechizo(player, leccion.hechizo)];
	}
	return [leccion.skill.descripcion, `A lesson: you practice for ${ textoDeDuracion(leccion.duracion) }.`];
}

/**
 * Las opciones de la ventana de lecciones (ALDI-4, APHI-4 de `specs/archivo/35-aprender-hechizos.md`): las recetas (`Recipe: nails (20 c)`), las
 * skills (`smithing 2 (30 c, 1 h)`) y los hechizos (`Spell: mend wounds (40 c)`) que enseña el NPC en esa posición, con el motivo
 * si no se puede, en el orden de `leccionesDe`.
 */
export function opcionesDeLecciones(posicion: PosicionLocal): Opcion[] {
	const { player } = useStore.getState();
	const npc = npcEn(posicion);
	if (!npc) return [];
	return leccionesDe(npc, player).map((leccion, i): Opcion => ({
		id: `${ leccion.tipo }:${ idDeLeccion(leccion) }`,
		letra: 'abcdefghijklmnopqrstuvwxyz'[i],
		grupo: GRUPOS_DE_LECCIONES[leccion.tipo],
		texto: textoDeLeccion(leccion),
		motivo: leccion.motivo,
		detalle: detalleDeLeccion(leccion),
	}));
}

/** Las monedas del jugador, para el pie de las lecciones y el comercio: `You have 52 coins.` */
export function textoDeMonedas(): string {
	const monedas = monedasDe(useStore.getState().player);
	return `You have ${ monedas } ${ monedas === 1 ? 'coin' : 'coins' }.`;
}

/**
 * Aprende lo elegido en la ventana de lecciones (`receta:<id>`, `hechizo:<id>` o `skill:<id>`): una receta o un hechizo en el acto
 * (la ventana sigue abierta) o una lección, que es una actividad: cierra la ventana y el jugador empieza a practicar. Si no se
 * puede, la consola dice por qué.
 */
export function aprenderDe(posicion: PosicionLocal, id: string): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player } = useStore.getState();
	const npc = npcEn(posicion);
	if (!npc) return;
	const [tipo, cual] = id.split(':');
	if (tipo === 'receta' || tipo === 'hechizo') {
		const motivo = motivoParaNoAprenderDe(player, npc, tipo, cual);
		if (motivo) {
			avisar(motivo);
			return;
		}
		// Aprender una receta o un hechizo es un turno, con la ventana abierta.
		turnoEnVentana((jugador) => (tipo === 'receta' ? Acciones.aprenderReceta(jugador, npc, cual) : Acciones.aprenderHechizo(jugador, npc, cual)), {
			cerrar: cerrarConversacion,
			refrescar: () => useStore.getState().setVentana({ tipo: 'lecciones', posicion: { ...posicion } }),
		});
		return;
	}
	const leccion = leccionDe(npc, player, 'skill', cual);
	const motivo = leccion?.motivo ?? (leccion?.tipo === 'skill'
		? Actividades.motivoParaEmpezar(player, 'leccion', { recurso: cual, nivel: leccion.nivel })
		: 'They don\'t teach that.');
	if (motivo) {
		avisar(motivo);
		return;
	}
	cerrarConversacion();
	EventManager.accionDelJugador((jugador) => {
		Acciones.tomarLeccion(jugador, npc, cual);
		return false;
	});
}

function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}
