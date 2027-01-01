import Acciones from '../../../entidades/acciones/Acciones';
import {
	ACCIONES_SIN_TURNO, IdAccion, accionBase, accionDeRecolectar, accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion
} from '../../../entidades/acciones/accionesPosibles';
import { motivoParaNoEmbarcar } from '../../../entidades/botes';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { aguaDe, motivoPorElAgua } from '../../../entidades/agua';
import { motivoParaNoCerrar } from '../../../entidades/acciones/Cerrar';
import { caidosEn } from '../../../mapa/caidos';
import { motivoParaNoIncendiar } from '../../../entidades/acciones/Incendiar';
import { Fuego } from '../../../entidades/fuego/Fuego';
import { luzParaAlternar } from '../../../entidades/luces';
import { estuvoEnLoProfundo } from '../../../entidades/mapaDelMundo/conocimiento';
import { recursoDe, recursoParaMinar } from '../../../entidades/recoleccion';
import { seConstruye } from '../../../entidades/crafteo/crafteo';
import { contenedorDe } from '../../../entidades/contenedores';
import { desarmableDe } from '../../../entidades/construccion/desarmar';
import { RegistroDeRecetas } from '../../../entidades/crafteo/RegistroDeRecetas';
import Entidad from '../../../entidades/Entidad';
import { cambiarCorrer, corre, motivoParaNoCorrer } from '../../../entidades/correr';
import { andaSigiloso, cambiarSigilo, motivoParaNoAndarSigiloso } from '../../../entidades/sigilo';
import { jefeDe } from '../../../entidades/seguidores';
import { esMontura, esSuya, motivoParaNoLlevar } from '../../../entidades/monturas';
import { esPeligroso, peligroPara, puedePisar, terrenoDañino } from '../../../entidades/transitabilidad';
import { trampaDe } from '../../../entidades/trampas';
import { Direccion, Direcciones } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal, distanciaEntre } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { describirParaElJugador } from '../utils/describirTile';
import { MensajeConsola } from '../utils/MensajeConsola';
import { lanzarConfirmado, mandarAtacar, recordarObjetivo } from './apuntar';
import { empezarAConstruir } from './construir';
import { abrirContenedores } from './controlContenedores';
import { AtaqueAConfirmar, pedirConfirmacionDeAtaque } from './confirmarAtaque';
import { abrirConversacion } from './conversacion';
import { queSeVe } from '../utils/queSeVe';
import { teclaVisible } from './teclas';
import type { ObjetivoDeEspera } from '../../../entidades/actividades/esperar';

/**
 * Lo que pide el jugador, sea con una tecla, un botón o un menú. Las acciones pasan por
 * `EventManager.accionDelJugador`, que las ignora si no es su turno; si una no se puede, la consola dice por qué.
 */

/** La confirmación de la primera vez que se baja al segundo subsuelo (SUD-3 de `specs/archivo/63-subsuelo-profundo.md`). */
export const PREGUNTA_BAJAR_AL_PROFUNDO = 'The darkness below is deeper than any you have known. Go down?';

/** El motivo de todo lo que no se puede hacer con la partida terminada (el menú contextual, los botones). */
export const PARTIDA_TERMINADA = 'The game is over.';

/**
 * Hace la acción del jugador sobre el tile (ver `accionesPosibles`) o, si no se puede, dice por qué en la consola,
 * sin consumir el turno. Fuera del turno del jugador no hace nada. Caminar y descansar no consumen el turno: asignan el
 * camino o empiezan la actividad, que el jugador sigue en sus próximos turnos.
 */
export function intentar(tile: Tile, id: IdAccion, { confirmado = false }: { confirmado?: boolean } = {}): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { motivo, aviso } = buscarAccion(useStore.getState().player, tile, id);
	if (motivo) {
		avisar(motivo);
		return;
	}
	// Atacar a un neutral pide confirmación (ALDI-5 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
	if (aviso && !confirmado && (id === 'atacar' || id === 'disparar' || id === 'ordenAtacar')) {
		pedirConfirmacionDeAtaque(id, tile.posicion, aviso);
		return;
	}
	// Beber agua que puede enfermar pide confirmación siempre (AGRU-3 de `specs/archivo/55-agricultura-y-conservacion.md`).
	if (id === 'beber' && !confirmado && aguaDe(tile)?.suciedad > 0) {
		useStore.getState().setVentana({ tipo: 'beberAguaSucia', posicion: { ...tile.posicion } });
		return;
	}
	// La primera vez que baja al subsuelo profundo, lo confirma (SUD-3 de `specs/archivo/63-subsuelo-profundo.md`).
	if (id === 'bajar' && !confirmado && tile.posicion.cz > 0 && !estuvoEnLoProfundo(useStore.getState().player)) {
		useStore.getState().setVentana({ tipo: 'bajarAlProfundo', posicion: { ...tile.posicion } });
		return;
	}
	// Hablar abre la conversación (ALDI-1): no es un turno.
	if (id === 'hablar') {
		abrirConversacion(tile.posicion);
		return;
	}
	// Abrir un cofre abre la pantalla para pasar items (CTN-7 de `specs/archivo/24-contenedores.md`): no es un turno.
	if (id === 'abrirContenedor') {
		abrirContenedores(tile.posicion);
		return;
	}
	// Pescar pregunta cuánto (PEI-3 de `specs/archivo/67-pesca-y-botes.md`).
	if (id === 'pescar') {
		useStore.getState().setVentana({ tipo: 'pescar', posicion: { ...tile.posicion } });
		return;
	}
	// Pasarse cosas con un seguidor, la misma pantalla (SEL-5 de `specs/archivo/66-seguidores.md`).
	if (id === 'intercambiar') {
		abrirContenedores(tile.posicion);
		return;
	}
	// El clic o el menú también eligen el objetivo del modo apuntar (APU-3).
	if (id === 'disparar' && tile.actorVisible) recordarObjetivo(tile.actorVisible);
	EventManager.accionDelJugador((jugador) => ejecutarAccion(jugador, tile, id) && !ACCIONES_SIN_TURNO.includes(accionBase(id)));
}

/**
 * Empieza a descansar (ACTI-4): un rato (`duracion`, en milisegundos de juego) o, sin duración, hasta curarse. No
 * consume el turno: los pasos los da el `EventManager`. Si no se puede, dice por qué en la consola.
 */
export function descansar(duracion?: number): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const opciones = duracion === undefined ? {} : { duracion };
	const motivo = Actividades.motivoParaEmpezar(useStore.getState().player, 'descansar', opciones);
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.empezar(jugador, 'descansar', opciones);
		return false;
	});
}

/** Lo que dice la consola al empezar a esperar (PLW-3 de `specs/archivo/52-partidas-largas.md`). */
export function textoDeLaEspera(objetivo: ObjetivoDeEspera, duracion?: number): string {
	switch (objetivo) {
		case 'amanecer': return 'You wait until dawn.';
		case 'anochecer': return 'You wait until dusk.';
		case 'algo': return 'You wait until something happens.';
		default: return `You wait for ${ textoDeHoras(duracion ?? 0) }.`;
	}
}

/** `1 hour`, `3 hours`, `30 minutes`. */
export function textoDeHoras(milisegundos: number): string {
	const minutos = Math.round(milisegundos / 60_000);
	if (minutos < 60) return `${ minutos } ${ minutos === 1 ? 'minute' : 'minutes' }`;
	const horas = Math.round(minutos / 60);
	return `${ horas } ${ horas === 1 ? 'hour' : 'hours' }`;
}

/**
 * Empieza a esperar (PLW-1, PLW-3): hasta ese objetivo o, con `horas`, ese rato (`duracion`, en milisegundos de juego). No
 * consume el turno: los pasos los da el `EventManager`. Dice en la consola hasta cuándo espera o, si no se puede, por qué.
 */
export function esperarUnRato(objetivo: ObjetivoDeEspera, duracion?: number): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const opciones = { objetivo, ...(duracion === undefined ? {} : { duracion }) };
	const motivo = Actividades.motivoParaEmpezar(useStore.getState().player, 'esperar', opciones);
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.empezar(jugador, 'esperar', opciones);
		return false;
	});
	avisar(textoDeLaEspera(objetivo, duracion));
}

/**
 * Empieza a pescar en esa agua ese rato (PEI-3 de `specs/archivo/67-pesca-y-botes.md`). No consume el turno: los pasos los da el `EventManager`. Si no se
 * puede, dice por qué en la consola.
 */
export function pescarUnRato(origen: PosicionLocal, duracion: number): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const opciones = { origen, duracion };
	const motivo = Actividades.motivoParaEmpezar(useStore.getState().player, 'pescar', opciones);
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.empezar(jugador, 'pescar', opciones);
		return false;
	});
	avisar(`You fish for ${ textoDeHoras(duracion) }.`);
}

/**
 * Se duerme (NECI-3 de `specs/archivo/15-necesidades.md`): una actividad, hasta descansar. No consume el turno. Si no se puede
 * (poco cansancio, un enemigo a la vista), dice por qué en la consola.
 */
export function dormir(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const motivo = Actividades.motivoParaEmpezar(useStore.getState().player, 'dormir');
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.empezar(jugador, 'dormir');
		return false;
	});
}

/**
 * Bebe del agua (NECI-3): la del tile del jugador o, si no tiene, la del primer tile de al lado con agua. Sin agua
 * cerca, lo dice en la consola; si no puede beber (no tiene sed), también.
 */
export function beberAgua(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const agua = aguaCerca(useStore.getState().player);
	if (!agua) {
		avisar(SIN_AGUA_CERCA);
		return;
	}
	intentar(agua, 'beber');
}

/** La pregunta antes de beber agua que puede enfermar (AGRU-3 de `specs/archivo/55-agricultura-y-conservacion.md`). */
export const PREGUNTA_AGUA_SUCIA = 'The water might make you sick. Drink anyway?';

/** Lo que pasa al aceptarla: bebe. */
export function beberAguaSucia(posicion: PosicionLocal): void {
	intentar(Mapa.obtenerTile(posicion), 'beber', { confirmado: true });
}

export const SIN_AGUA_CERCA = 'There\'s no water nearby.';

/**
 * El tile con agua de donde bebe el comando beber, entre el del jugador y los de al lado: el del agua más limpia (HRV-2 de
 * `specs/archivo/55-agricultura-y-conservacion.md`) y, entre iguales, el del jugador o el primero. La que no se bebe (salada, helada), solo si no
 * hay otra: el motivo lo dice.
 */
export function aguaCerca(jugador: Entidad): Tile | null {
	const vecinos = Direcciones.TODAS.map((direccion) => Mapa.obtenerTile(jugador.posicion, direccion));
	const conAgua = [Mapa.obtenerTile(jugador.posicion), ...vecinos].filter((tile) => aguaDe(tile));
	const riesgo = (tile: Tile): number => {
		const agua = aguaDe(tile);
		return motivoPorElAgua(agua) ? Infinity : agua.suciedad;
	};
	return conAgua.reduce<Tile | null>((mejor, tile) => (mejor && riesgo(mejor) <= riesgo(tile) ? mejor : tile), null);
}

/**
 * Empieza o deja de andar sigiloso (SIGI-1 de `specs/archivo/39-sigilo.md`). No es una acción: no consume el turno ni pasa por
 * `accionDelJugador`, así que no corta el camino ni la actividad en curso. Con la partida terminada no hace nada.
 */
export function alternarSigilo(): void {
	const { player } = useStore.getState();
	if (!player || EventManager.partidaTerminada()) return;
	const sigiloso = andaSigiloso(player);
	const motivo = sigiloso ? undefined : motivoParaNoAndarSigiloso(player);
	if (motivo) {
		avisar(motivo);
		return;
	}
	cambiarSigilo(player, !sigiloso);
}

/**
 * Empieza o deja de correr (STMI-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`), como `alternarSigilo`: no consume el turno. Si no puede,
 * la consola dice por qué.
 */
export function alternarCorrer(): void {
	const { player } = useStore.getState();
	if (!player || EventManager.partidaTerminada()) return;
	const motivo = corre(player) ? undefined : motivoParaNoCorrer(player);
	if (motivo) {
		avisar(motivo);
		return;
	}
	cambiarCorrer(player, !corre(player));
}

/** Detiene la actividad en curso del jugador (Escape): queda pausada. No consume el turno. */
export function detenerActividad(): void {
	Actividades.detener(useStore.getState().player);
}

/** Retoma la actividad pausada del jugador o, si no se puede, dice por qué en la consola. */
export function retomarActividad(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const motivo = Actividades.motivoParaRetomar(useStore.getState().player);
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.retomar(jugador);
		return false;
	});
}

/**
 * El clic izquierdo en un tile (MOUSE-1): hace su acción por defecto (`accionPorDefecto`). Si no hay ninguna, dice en
 * la consola por qué no se puede la primera, salvo en un tile que el jugador nunca vio (ahí no hay nada que explicar).
 * Fuera del turno del jugador no hace nada.
 */
export function hacerAccionPorDefecto(tile: Tile): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player } = useStore.getState();
	if (queSeVe(tile, player.visionComp ?? { rango: 0 }).tipo === 'desconocido') return;
	const acciones = accionesPosibles(player, tile);
	const accion = accionPorDefecto(acciones);
	// Un cofre de al lado que no se abre (cerrado con llave) lo dice, en vez de caminar hasta él (CTI-1 de
	// `specs/archivo/24-contenedores.md`).
	const abrir = acciones.find(({ id }) => id === 'abrirContenedor');
	if (accion?.id === 'caminar' && abrir?.motivo && distanciaEntre(player.posicion, tile.posicion) === 1) {
		avisar(abrir.motivo);
		return;
	}
	if (accion) {
		if (accion.id === 'caminar') caminarHasta(tile);
		else intentar(tile, accion.id);
		return;
	}
	const bloqueada = acciones.find((posible) => posible.motivo);
	if (bloqueada) avisar(bloqueada.motivo);
}

/**
 * Caminar hasta el tile, con el clic o desde el menú contextual: hasta un fuego que se ve (o un peligro dañino) pide confirmación
 * (LUZI-4 de `specs/archivo/16-luz-y-fuego.md` y TRAU-3 de `specs/archivo/36-transitabilidad-por-actor.md`).
 */
export function caminarHasta(tile: Tile): void {
	const { player, setVentana } = useStore.getState();
	const sePuede = EventManager.esTurnoDelJugador() && !buscarAccion(player, tile, 'caminar').motivo;
	if (sePuede && seVePeligroso(player, tile)) {
		setVentana({ tipo: 'entrarAlFuego', accion: 'caminar', posicion: { ...tile.posicion } });
		return;
	}
	intentar(tile, 'caminar');
}

/**
 * El comando recoger (`g`): recoge la pila de arriba del tile del jugador o, si está en un cofre, lo abre (CTI-1 de
 * `specs/archivo/24-contenedores.md`).
 */
export function recogerAqui(): void {
	const tile = tileDelJugador();
	intentar(tile, contenedorDe(tile) ? 'abrirContenedor' : 'recoger');
}

/** `intentar` sobre el tile del jugador (recoger, subir, bajar, esperar). */
export function intentarAqui(id: IdAccion): void {
	intentar(tileDelJugador(), id);
}

/**
 * Un paso hacia esa dirección (`bump`: ataca, abre o avanza). Si no se pudo porque hay alguien que no es un
 * enemigo, dice por qué. Contra una pared no dice nada: pasa a cada rato y llenaría la consola.
 */
export function moverse(direccion: Direccion): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player } = useStore.getState();
	const destino = Mapa.obtenerTile(player.posicion, direccion);
	// Un paso al fuego o a un peligro dañino pide confirmación (LUZI-4 de `specs/archivo/16-luz-y-fuego.md`, TRAU-3 de
	// `specs/archivo/36-transitabilidad-por-actor.md`): `bump` entraría y lo dañaría. No dentro del mismo peligro (BMI-3), ni si hay un bote
	// al que subir (BOT-2 de `specs/archivo/67-pesca-y-botes.md`).
	if (pideConfirmarEntrada(player, destino) && destino.estaLibre(player) && motivoParaNoEmbarcar(player, destino)) {
		useStore.getState().setVentana({ tipo: 'entrarAlFuego', accion: 'mover', posicion: { ...destino.posicion } });
		return;
	}
	// Moverse contra la montura propia la monta (MONM-7 de `specs/archivo/43-monturas-y-carros.md`).
	if (destino.actorVisible && esMontura(destino.actorVisible) && esSuya(destino.actorVisible, player) && player.visionComp?.tilesVisibles?.has(destino)) {
		intentar(destino, 'montar');
		return;
	}
	// A un cautivo o a un sabueso atado se lo suelta o se le da de comer (SEC-4, SEC-5 de `specs/archivo/66-seguidores.md`).
	if (destino.actorVisible && player.visionComp?.tilesVisibles?.has(destino)) {
		// Y a un animal que se amansa, si ahora come de la mano (GNI-1 de `specs/archivo/68-domar-y-criar.md`).
		const { domable } = destino.actorVisible;
		const conEl = accionesPosibles(player, destino).find(({ id, motivo }) => (
			id === 'liberar' || (id === 'alimentar' && (!domable || (!motivo && jefeDe(destino.actorVisible) !== player)))
		));
		if (conEl) {
			intentar(destino, conEl.id);
			return;
		}
	}
	// Moverse contra alguien con quien se habla abre la conversación (ALDI-1 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
	if (destino.actorVisible && jefeDe(destino.actorVisible) !== player && player.visionComp?.tilesVisibles?.has(destino)
		&& !buscarAccion(player, destino, 'hablar').motivo) {
		abrirConversacion(destino.posicion);
		return;
	}
	if (EventManager.accionDelJugador((jugador) => Acciones.bump(jugador, direccion))) return;
	const motivo = motivoParaNoPasar(player, destino);
	if (motivo) avisar(motivo);
}

/**
 * Por qué moverse contra el tile no hizo nada, si vale la pena decirlo: un actor al que no se ataca, una puerta con
 * llave sin la llave o una trabada del otro lado (BARI-1 de `specs/archivo/20-cerraduras-y-barreras.md`). Contra una pared, nada.
 */
function motivoParaNoPasar(jugador: Entidad, destino: Tile): string | undefined {
	if (destino.actorVisible) {
		// Con quien no se puede hablar ahora (duerme), el porqué (ALDI-1 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
		const hablar = accionesPosibles(jugador, destino).find(({ id }) => id === 'hablar');
		if (hablar?.motivo) return hablar.motivo;
		// A un neutral no se lo ataca al moverse (REP-3): está en el medio.
		const atacar = buscarAccion(jugador, destino, 'atacar');
		return atacar.motivo ?? (atacar.aviso ? `The ${ destino.actorVisible.nombreComp?.nombre ?? destino.actorVisible.id } is in the way.` : undefined);
	}
	// Montado o con un carro, adonde no puede llevarlos (MONI-2 de `specs/archivo/43-monturas-y-carros.md`).
	const llevar = motivoParaNoLlevar(jugador, destino);
	if (llevar) return llevar;
	if (destino.terreno?.cerradura) return buscarAccion(jugador, destino, 'abrirConLlave').motivo;
	// El agua profunda sin nadar (TRAU-1 de `specs/archivo/36-transitabilidad-por-actor.md`).
	if (destino.terreno?.paso && !puedePisar(jugador, destino.terreno)) return destino.terreno.paso.motivo;
	if (destino.terreno?.tranca) return buscarAccion(jugador, destino, 'destrabar').motivo;
	return undefined;
}

/**
 * Cierra la única puerta abierta adyacente al jugador que se puede cerrar. Si hay varias, pide la dirección (con
 * `accionPendiente`, ver `PlayerViewController`); si no hay ninguna, lo avisa en la consola, con el motivo si hay una
 * que no se puede cerrar (por ejemplo, con items).
 */
export function cerrarPuerta(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player, setAccionPendiente } = useStore.getState();
	const { puertas, motivo } = puertasParaCerrar(player);
	if (puertas.length === 0) {
		avisar(motivo);
	} else if (puertas.length === 1) {
		EventManager.accionDelJugador((jugador) => Acciones.cerrar(jugador, puertas[0]));
	} else {
		setAccionPendiente({ accion: 'cerrar', pregunta: 'Close which door?' });
	}
}

/**
 * Las puertas abiertas adyacentes al jugador que puede cerrar y, si no hay ninguna, por qué: el motivo de la primera
 * que no se puede cerrar (por ejemplo, con items) o que no hay ninguna. Lo usan la tecla y el botón de cerrar.
 */
export function puertasParaCerrar(jugador: Entidad): { puertas: Tile[]; motivo?: string } {
	const abiertas = Mapa.obtenerTilesAdyacentes(jugador.posicion).filter((tile) => tile.terreno?.cerrar);
	const puertas = abiertas.filter((tile) => !motivoParaNoCerrar(jugador, tile));
	if (puertas.length) return { puertas };
	return { puertas, motivo: abiertas.length ? motivoParaNoCerrar(jugador, abiertas[0]) : 'There\'s no open door next to you.' };
}

/**
 * Lo que pasa al aceptar la confirmación de entrar al fuego (LUZI-4): el paso con el teclado (`mover`, al tile de al
 * lado) o el camino del clic (`caminar`) hasta ese tile.
 */
export function entrarAlFuego(accion: 'mover' | 'caminar', posicion: PosicionLocal): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const tile = Mapa.obtenerTile(posicion);
	if (accion === 'caminar') {
		intentar(tile, 'caminar');
		return;
	}
	const direccion = Direcciones.obtenerDireccionDesde(useStore.getState().player.posicion, posicion);
	if (direccion) EventManager.accionDelJugador((jugador) => Acciones.bump(jugador, direccion));
}

/** Lo que pasa al aceptar la confirmación de `pedirConfirmacionDeAtaque` (ALDI-5): el ataque, sin volver a preguntar. */
export function atacarConfirmado(accion: AtaqueAConfirmar, posicion: PosicionLocal, indice?: number, hechizo?: string): void {
	if (accion === 'lanzar') {
		if (hechizo) lanzarConfirmado(hechizo, posicion);
		return;
	}
	if (accion === 'ordenAtacar') {
		mandarAtacar(posicion, indice, { confirmado: true });
		return;
	}
	const tile = Mapa.obtenerTile(posicion);
	if (accion === 'arrojar') {
		const item = useStore.getState().player.inventarioComp?.items[indice ?? -1];
		if (!item || !EventManager.esTurnoDelJugador()) return;
		if (tile.actorVisible) recordarObjetivo(tile.actorVisible);
		EventManager.accionDelJugador((jugador) => Acciones.arrojar(jugador, item, tile));
		return;
	}
	intentar(tile, accion, { confirmado: true });
}

/**
 * Si el jugador sabe que el tile es peligroso para él: lo ve o, si es el terreno lo que lo daña, lo recuerda (un fuego recordado
 * puede haberse apagado o prendido desde que lo vio).
 */
function seVePeligroso(jugador: Entidad, tile: Tile): boolean {
	return (!!jugador.visionComp?.tilesVisibles?.has(tile) || terrenoDañino(jugador, tile)) && pideConfirmarEntrada(jugador, tile);
}

/**
 * Si entrar al tile pide confirmación: es peligroso para el jugador (TRAU-3 de `specs/archivo/36-transitabilidad-por-actor.md`), salvo que
 * ya esté en un tile con el mismo peligro (BMI-3 de `specs/archivo/37-barreras-magicas.md`: cruzar un pasaje inundado no pregunta en cada paso).
 * El fuego y una trampa (el pozo con estacas) preguntan siempre.
 */
function pideConfirmarEntrada(jugador: Entidad, tile: Tile): boolean {
	if (!esPeligroso(jugador, tile)) return false;
	if (tile.quema() || trampaDe(tile) || !jugador.posicion) return true;
	const peligro = peligroPara(jugador, tile);
	return peligroPara(jugador, Mapa.obtenerTile(jugador.posicion))?.efecto !== peligro?.efecto;
}

/** Lo que dice el fuego al entrar. */
export const PREGUNTA_ENTRAR_AL_FUEGO = 'Walk into the fire?';

/**
 * La pregunta de la confirmación de entrar al tile (TRAU-3 de `specs/archivo/36-transitabilidad-por-actor.md`): la del fuego o, con un
 * peligro dañino, su aviso (`The fumes are toxic. Step in anyway?`).
 */
export function preguntaParaEntrar(posicion: PosicionLocal): string {
	const tile = Mapa.obtenerTile(posicion);
	const peligro = tile.quema() ? undefined : trampaDe(tile) ?? peligroPara(useStore.getState().player, tile);
	return peligro ? `${ peligro.aviso } Step in anyway?` : PREGUNTA_ENTRAR_AL_FUEGO;
}

/**
 * Enciende o apaga la luz del jugador (LUZI-2 de `specs/archivo/16-luz-y-fuego.md`, ver `luzParaAlternar`) o, si no puede, dice
 * por qué en la consola.
 */
export function alternarLuz(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const alternar = luzParaAlternar(useStore.getState().player);
	if (alternar.accion === 'ninguna') {
		avisar(alternar.motivo);
		return;
	}
	const { accion, item } = alternar;
	EventManager.accionDelJugador((jugador) => (accion === 'apagar' ? Acciones.apagar(jugador, item) : Acciones.encender(jugador, item)));
}

/**
 * Prende fuego al único tile de al lado que puede arder (LUZI-3 de `specs/archivo/16-luz-y-fuego.md`). Si hay varios, pide la
 * dirección (con `accionPendiente`); si no hay ninguno o no tiene con qué, lo dice en la consola.
 */
export function prenderFuego(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player, setAccionPendiente } = useStore.getState();
	const { tiles, motivo } = tilesParaIncendiar(player);
	if (tiles.length === 0) {
		avisar(motivo);
	} else if (tiles.length === 1) {
		EventManager.accionDelJugador((jugador) => Acciones.incendiar(jugador, tiles[0]));
	} else {
		setAccionPendiente({ accion: 'incendiar', pregunta: 'Set fire in which direction?' });
	}
}

/** Los tiles de al lado del jugador a los que puede prenderles fuego y, si no hay ninguno, por qué. */
export function tilesParaIncendiar(jugador: Entidad): { tiles: Tile[]; motivo?: string } {
	const inflamables = Mapa.obtenerTilesAdyacentes(jugador.posicion).filter((tile) => Fuego.puedeArder(tile) || caidosEn(tile).length);
	const tiles = inflamables.filter((tile) => !motivoParaNoIncendiar(jugador, tile));
	if (tiles.length) return { tiles };
	return { tiles, motivo: inflamables.length ? motivoParaNoIncendiar(jugador, inflamables[0]) : 'There\'s nothing to burn next to you.' };
}

/**
 * Recolecta el único recurso que puede del tile del jugador o de los de al lado (RECI-1 de
 * `specs/archivo/17-herramientas-y-recoleccion.md`). Si hay varios, pide la dirección (con `accionPendiente`; la tecla de esperar elige el
 * propio tile); si no hay ninguno, dice por qué en la consola. Empezar no consume el turno: es una actividad.
 */
export function recolectarCerca(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player, setAccionPendiente } = useStore.getState();
	const { tiles, motivo } = tilesParaRecolectar(player);
	if (tiles.length === 0) {
		avisar(motivo);
	} else if (tiles.length === 1) {
		intentar(tiles[0], 'recolectar');
	} else {
		setAccionPendiente({ accion: 'recolectar', pregunta: `Gather in which direction? (${ teclaVisible('esperar') }: here)` });
	}
}

const NO_SE_MINA = 'You can\'t mine there.';

/** `Mine` en el menú de acciones (MEN-5 de `specs/mejoras-menores.md`): pide la dirección siempre, con `accionPendiente`. */
export function pedirDondeMinar(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	useStore.getState().setAccionPendiente({ accion: 'minar', pregunta: 'Mine in which direction?' });
}

/** Mina el tile de al lado en esa dirección (MEN-5) o, si no se puede, dice por qué en la consola. Es la actividad de recolectar. */
export function minarHacia(direccion: Direccion): void {
	const { player } = useStore.getState();
	const tile = Mapa.obtenerTile(player.posicion, direccion);
	const recurso = player.visionComp?.tilesVisibles?.has(tile) ? recursoParaMinar(tile) : null;
	if (recurso) intentar(tile, accionDeRecolectar(recurso));
	else avisar(NO_SE_MINA);
}

/**
 * Los tiles que el jugador ve, el suyo y los de al lado, con un recurso que puede recolectar y, si no hay ninguno, por
 * qué: el motivo del primero que tiene un recurso o que no hay nada. Lo usan la tecla y el botón de recolectar.
 */
export function tilesParaRecolectar(jugador: Entidad): { tiles: Tile[]; motivo?: string } {
	const visibles = jugador.visionComp?.tilesVisibles;
	const conRecurso = [Mapa.obtenerTile(jugador.posicion), ...Mapa.obtenerTilesAdyacentes(jugador.posicion)]
		.filter((tile) => visibles?.has(tile) && recursoDe(tile));
	const sePuede = conRecurso.filter((tile) => !buscarAccion(jugador, tile, 'recolectar').motivo);
	// Arar solo cuenta si no hay otra cosa: si no, la tecla preguntaría la dirección en todos lados (AGR-1 de
	// `specs/archivo/55-agricultura-y-conservacion.md`).
	const soloSeAra = (tile: Tile): boolean => !!recursoDe(tile).recoleccion.superficie;
	const deVerdad = sePuede.filter((tile) => !soloSeAra(tile));
	const bloqueado = conRecurso.find((tile) => !soloSeAra(tile));
	if (deVerdad.length) return { tiles: deVerdad };
	if (bloqueado) return { tiles: [], motivo: buscarAccion(jugador, bloqueado, 'recolectar').motivo };
	return sePuede.length ? { tiles: sePuede } : { tiles: [], motivo: 'There\'s nothing to gather here.' };
}

/**
 * Desarma lo único que puede desarmar en el tile del jugador o en los de al lado (CONI-5 de `specs/archivo/23-construccion-y-muebles.md`). Si
 * hay varios, pide la dirección (con `accionPendiente`; la tecla de esperar elige el propio tile); si no hay ninguno,
 * dice por qué en la consola. Empezar no consume el turno: es una actividad.
 */
export function desarmarCerca(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player, setAccionPendiente } = useStore.getState();
	const { tiles, motivo } = tilesParaDesarmar(player);
	if (tiles.length === 0) {
		avisar(motivo);
	} else if (tiles.length === 1) {
		intentar(tiles[0], 'desarmar');
	} else {
		setAccionPendiente({ accion: 'desarmar', pregunta: `Take apart in which direction? (${ teclaVisible('esperar') }: here)` });
	}
}

/**
 * Los tiles que el jugador ve, el suyo y los de al lado, con algo que puede desarmar y, si no hay ninguno, por qué: el
 * motivo del primero que tiene algo que se desarma o que no hay nada.
 */
export function tilesParaDesarmar(jugador: Entidad): { tiles: Tile[]; motivo?: string } {
	const visibles = jugador.visionComp?.tilesVisibles;
	const desarmables = [Mapa.obtenerTile(jugador.posicion), ...Mapa.obtenerTilesAdyacentes(jugador.posicion)]
		.filter((tile) => visibles?.has(tile) && desarmableDe(tile));
	const tiles = desarmables.filter((tile) => !buscarAccion(jugador, tile, 'desarmar').motivo);
	if (tiles.length) return { tiles };
	return { tiles, motivo: desarmables.length ? buscarAccion(jugador, desarmables[0], 'desarmar').motivo : 'There\'s nothing to take apart here.' };
}

/**
 * Empieza a craftear la receta (CRI-3 de `specs/archivo/21-recetas-y-crafteo.md`): una actividad, que no consume el turno. Si se
 * construye (un muro, un mueble, la fogata) y no se eligió dónde, entra en el modo construir (CONI-2 de
 * `specs/archivo/23-construccion-y-muebles.md`), que pide el lugar con una vista previa. Si no se puede, dice por qué en la consola.
 */
export function craftear(idReceta: string, origen?: PosicionLocal): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player } = useStore.getState();
	if (!origen && RegistroDeRecetas.existe(idReceta) && seConstruye(RegistroDeRecetas.obtener(idReceta))) {
		empezarAConstruir(idReceta);
		return;
	}
	const opciones = { receta: idReceta, ...(origen ? { origen } : {}) };
	const motivo = Actividades.motivoParaEmpezar(player, 'craftear', opciones);
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.empezar(jugador, 'craftear', opciones);
		return false;
	});
}

/** Pone el cursor del modo mirar en esa posición (y entra en el modo si no estaba) con lo que el jugador sabe del tile. */
export function mirar(posicion: PosicionLocal): void {
	const { player, setMirada } = useStore.getState();
	setMirada({ posicion: { ...posicion }, descripcion: describirParaElJugador(posicion, player) });
}

export function tileDelJugador(): Tile {
	return Mapa.obtenerTile(useStore.getState().player.posicion);
}

export function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}
