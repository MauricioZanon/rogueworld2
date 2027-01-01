import Mapa from '../../mapa/Mapa';
import { distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import { Fuego } from '../fuego/Fuego';
import Tile from '../../mapa/Tile';
import { aStar } from '../../utils/path-finding/AStar';
import { Actividades, OpcionesDeActividad } from '../actividades/Actividades';
import { MINIMO_DE_PESCA } from '../actividades/pescar';
import { aguaDe } from '../agua';
import { boteDe, lugarParaDesembarcar, motivoParaNoDesembarcar, motivoParaNoEmbarcar } from '../botes';
import { algoParaArrojar, armaADistancia, ataqueParaApuntar, chanceADistancia, motivoParaNoDisparar } from '../distancia';
import { noPuedeEmpuñar, textoDeNoPuedeEmpuñar } from '../cuerpo';
import {
	CONFIANZA_MAXIMA, confianzaDe, esManso, motivoParaNoDarleDeComer, motivoParaNoDejarlo, motivoParaNoLlevarlo, motivoParaNoManejarlo
} from '../domar';
import Entidad from '../Entidad';
import { itemEn } from '../equipo';
import { cantidadQuePuedeCargar } from '../inventario';
import type Item from '../Item';
import { chanceDePescar, textoDeLaChance } from '../pesca';
import { esAgua } from '../../mapa/pesca/pesca';
import { motivoParaNoRecolectar, Recurso, recursosDe } from '../recoleccion';
import { contenedorDe, motivoParaNoAlcanzar } from '../contenedores';
import { desarmableDe, motivoParaNoDesarmar, nombreDelDesarmable } from '../construccion/desarmar';
import { hechizoParaElTile } from '../magia/barreras';
import { chanceDeLanzar, motivoParaLanzar } from '../magia/hechizos';
import { RegistroDeHechizos } from '../magia/RegistroDeHechizos';
import { NO_HAY_SANTUARIO, motivoParaMeditar, nombreDelSantuario, santuarioDe } from '../magia/santuarios';
import { andaSigiloso, cambiarSigilo, estaDesprevenido, motivoParaNoAndarSigiloso } from '../sigilo';
import Acciones from './Acciones';
import { textoDeRomper } from '../actividades/romper';
import { motivoParaNoRomper } from '../romper';
import { motivoParaNoAccionar } from './Accionar';
import { atravesarPara } from './atravesar';
import {
	MetodoDeForzar, motivoParaNoAbrirConLlave, motivoParaNoCerrarConLlave, motivoParaNoForzar, queTieneLaCerradura
} from './Cerraduras';
import { motivoParaNoCerrar } from './Cerrar';
import { motivoParaNoDestrabar } from './Destrabar';
import { caidosEn } from '../../mapa/caidos';
import { motivoParaNoIncendiar } from './Incendiar';
import { motivoParaNoRearmar } from './Rearmar';
import { esTrabable, motivoParaTrabar } from './Trabar';
import { frascoVacioDe, motivoParaNoLlenar } from './Llenar';
import { motivoParaNoSacarle } from './Ordenar';
import { motivoParaNoSembrar, semillasDe, TIERRA_LABRADA } from './Sembrar';
import { hablaCon, motivoParaNoHablar } from '../conversacion';
import { motivoParaNoAlimentar, motivoParaNoLiberar, seGanaConComida } from '../reclutar';
import { comoSeLlama, jefeDe, losQueOyen, motivoParaNoOrdenar, ordenar } from '../seguidores';
import { puedeCambiarDeLugar } from './CambiarDeLugar';
import { motivoParaNoDespedir, motivoParaNoPasarse } from './Seguidores';
import { Direcciones } from '../../mapa/Direcciones';
import { Facciones } from '../Facciones';
import { actorQueVe } from '../AI-states/emboscada';
import { motivoParaNoAtacar, ofensaDeAtacar } from './motivoParaNoAtacar';
import { cerraduraDe, comoAtravesar, puedeAbrir } from './puertas';
import {
	carroDe, esMontura, esSuya, motivoParaDesmontar, motivoParaEngancharCarro, motivoParaMontar, motivoParaNoLlevar, motivoParaNoUsarEscaleras, nombreDe,
	tileDelCarro
} from '../monturas';
import { esPeligroso, puedePisar, terrenoDañino } from '../transitabilidad';

/**
 * Lo que el jugador puede intentar sobre un tile. `mirar` es un modo de la vista, `arrojar` necesita que el jugador
 * elija qué (el inventario), `abrirContenedor` abre la pantalla para pasar items (spec `specs/archivo/24-contenedores.md`, CTN-7)
 * y `hablar`, la conversación (ALDI-1 de `specs/archivo/32-aldeas-npc-y-comercio.md`), e `intercambiar`, la misma pantalla con lo que lleva un
 * seguidor (SEL-5 de `specs/archivo/66-seguidores.md`), y `pescar`, la ventana para elegir cuánto (PEI-3 de `specs/archivo/67-pesca-y-botes.md`): la
 * lógica no los ejecuta.
 */
export type IdAccionBase =
	| 'caminar' | 'atacar' | 'disparar' | 'arrojar' | 'abrir' | 'cerrar' | 'recoger' | 'subir' | 'bajar' | 'esperar' | 'descansar' | 'beber'
	| 'incendiar' | 'recolectar' | 'abrirConLlave' | 'cerrarConLlave' | 'destrabar' | 'forzarCerradura' | 'forzarConPalanca' | 'romper'
	| 'accionar' | 'desarmar' | 'meditar' | 'lanzarSobre' | 'abrirContenedor' | 'hablar' | 'sigilo' | 'montar' | 'desmontar' | 'engancharCarro'
	| 'soltarCarro' | 'llenar' | 'sembrar' | 'trabar' | 'rearmar' | 'cambiarDeLugar' | 'intercambiar' | 'ordenEsperar' | 'ordenSeguir' | 'ordenAtacar'
	| 'despedir' | 'liberar' | 'alimentar' | 'pescar' | 'embarcar' | 'desembarcar'
	| 'llevar' | 'dejarAqui' | 'sacar' | 'faenar' | 'mirar';

/**
 * Una acción de un tile. Las que pueden ser varias en el mismo tile dicen cuál (spec `specs/archivo/55-agricultura-y-conservacion.md`):
 * `recolectar:1` es el segundo de los recursos de lo que hay ahí (arar el pasto; `recolectar`, el primero) y `sembrar:wheat_seed`, sembrar
 * esa semilla (`sembrar`, la primera que lleva).
 */
export type IdAccion = IdAccionBase | `recolectar:${ number }` | `sembrar:${ string }`;

/** La acción sin el cuál: `recolectar` de `recolectar:1`. */
export function accionBase(id: IdAccion): IdAccionBase {
	return id.split(':')[0] as IdAccionBase;
}

/** El cuál de la acción (`1` de `recolectar:1`), o `undefined`. */
function cualDe(id: IdAccion): string | undefined {
	return id.split(':')[1];
}

/**
 * Las acciones que no consumen el turno al ejecutarse: preparan algo que el jugador hace en sus próximos turnos (el
 * camino del clic, una actividad).
 */
export const ACCIONES_SIN_TURNO: readonly IdAccionBase[] = [
	'caminar', 'descansar', 'beber', 'recolectar', 'forzarCerradura', 'forzarConPalanca', 'romper', 'desarmar', 'meditar', 'sigilo',
	'ordenEsperar', 'ordenSeguir', 'ordenAtacar', 'liberar', 'llevar', 'dejarAqui', 'sacar', 'faenar',
];

/**
 * Una acción sobre un tile, con el texto para mostrarla. Si tiene `motivo`, no se puede hacer ahora, y el motivo
 * dice por qué, en una frase para el jugador. Si tiene `aviso`, se puede pero tiene consecuencias que el jugador tiene que
 * confirmar (atacar a un neutral, REP-5 de `specs/archivo/32-aldeas-npc-y-comercio.md`): nunca es la acción por defecto.
 */
export type AccionPosible = { id: IdAccion; texto: string; motivo?: string; aviso?: string };

const LEJOS = 'It\'s too far away.';
const ENCIMA = 'You have to stand on it.';
const NO_ES_UN_SEGUIDOR = 'You have no companion there.';
const NO_ES_GANADO = 'You have no tame animal there.';

/** El motivo de `buscarAccion` para una acción que el tile no tiene. */
const NO_HAY: Record<IdAccionBase, AccionPosible> = {
	caminar: { id: 'caminar', texto: 'Walk here', motivo: 'You can\'t go there.' },
	atacar: { id: 'atacar', texto: 'Attack', motivo: 'There\'s nobody there.' },
	disparar: { id: 'disparar', texto: 'Shoot', motivo: 'There\'s nobody there.' },
	arrojar: { id: 'arrojar', texto: 'Throw something', motivo: 'There\'s nobody there.' },
	abrir: { id: 'abrir', texto: 'Open the door', motivo: 'There\'s no closed door there.' },
	cerrar: { id: 'cerrar', texto: 'Close the door', motivo: 'There\'s no open door there.' },
	recoger: { id: 'recoger', texto: 'Pick up', motivo: 'There\'s nothing to pick up here.' },
	subir: { id: 'subir', texto: 'Go up the stairs', motivo: 'There are no stairs going up here.' },
	bajar: { id: 'bajar', texto: 'Go down the stairs', motivo: 'There are no stairs going down here.' },
	esperar: { id: 'esperar', texto: 'Wait a turn', motivo: 'You can only wait where you stand.' },
	descansar: { id: 'descansar', texto: 'Rest until healed', motivo: 'You can only rest where you stand.' },
	beber: { id: 'beber', texto: 'Drink the water', motivo: 'There\'s no water there.' },
	incendiar: { id: 'incendiar', texto: 'Set fire', motivo: 'That won\'t burn.' },
	recolectar: { id: 'recolectar', texto: 'Gather', motivo: 'There\'s nothing to gather there.' },
	abrirConLlave: { id: 'abrirConLlave', texto: 'Unlock the door', motivo: 'There\'s no lock there.' },
	cerrarConLlave: { id: 'cerrarConLlave', texto: 'Lock the door', motivo: 'That door has no lock.' },
	destrabar: { id: 'destrabar', texto: 'Unbar the door', motivo: 'That door isn\'t barred.' },
	forzarCerradura: { id: 'forzarCerradura', texto: 'Pick the lock', motivo: 'There\'s no lock there.' },
	forzarConPalanca: { id: 'forzarConPalanca', texto: 'Pry the door open', motivo: 'There\'s no lock there.' },
	romper: { id: 'romper', texto: 'Break it down', motivo: 'That can\'t be broken.' },
	accionar: { id: 'accionar', texto: 'Work the mechanism', motivo: 'There\'s nothing to work there.' },
	desarmar: { id: 'desarmar', texto: 'Take apart', motivo: 'There\'s nothing to take apart there.' },
	meditar: { id: 'meditar', texto: 'Meditate', motivo: NO_HAY_SANTUARIO },
	lanzarSobre: { id: 'lanzarSobre', texto: 'Cast a spell on it', motivo: 'You have no spell that would change that.' },
	abrirContenedor: { id: 'abrirContenedor', texto: 'Open', motivo: 'There\'s nothing to open there.' },
	hablar: { id: 'hablar', texto: 'Talk', motivo: 'There\'s nobody to talk to there.' },
	sigilo: { id: 'sigilo', texto: 'Sneak', motivo: 'You can only do that where you stand.' },
	montar: { id: 'montar', texto: 'Ride', motivo: 'There\'s nothing to ride there.' },
	desmontar: { id: 'desmontar', texto: 'Dismount', motivo: 'You aren\'t riding anything.' },
	engancharCarro: { id: 'engancharCarro', texto: 'Hitch the cart', motivo: 'There\'s no cart there.' },
	soltarCarro: { id: 'soltarCarro', texto: 'Unhitch the cart', motivo: 'You aren\'t pulling a cart.' },
	llenar: { id: 'llenar', texto: 'Fill the flask', motivo: 'There\'s no water there.' },
	sembrar: { id: 'sembrar', texto: 'Sow', motivo: 'You can only sow on tilled soil.' },
	trabar: { id: 'trabar', texto: 'Bar the door', motivo: 'You can only bar a closed door.' },
	rearmar: { id: 'rearmar', texto: 'Reset the snare', motivo: 'There\'s no sprung snare there.' },
	cambiarDeLugar: { id: 'cambiarDeLugar', texto: 'Swap places', motivo: 'There\'s nobody there who would.' },
	intercambiar: { id: 'intercambiar', texto: 'Trade items', motivo: NO_ES_UN_SEGUIDOR },
	ordenEsperar: { id: 'ordenEsperar', texto: 'Wait here', motivo: NO_ES_UN_SEGUIDOR },
	ordenSeguir: { id: 'ordenSeguir', texto: 'Follow me', motivo: NO_ES_UN_SEGUIDOR },
	ordenAtacar: { id: 'ordenAtacar', texto: 'Order: attack', motivo: 'There\'s nobody there.' },
	despedir: { id: 'despedir', texto: 'Dismiss', motivo: NO_ES_UN_SEGUIDOR },
	liberar: { id: 'liberar', texto: 'Free the captive', motivo: 'There\'s nobody to free there.' },
	alimentar: { id: 'alimentar', texto: 'Feed it', motivo: 'There\'s nothing to feed there.' },
	llevar: { id: 'llevar', texto: 'Lead', motivo: NO_ES_GANADO },
	dejarAqui: { id: 'dejarAqui', texto: 'Leave here', motivo: NO_ES_GANADO },
	sacar: { id: 'sacar', texto: 'Milk or shear', motivo: NO_ES_GANADO },
	faenar: { id: 'faenar', texto: 'Slaughter', motivo: NO_ES_GANADO },
	pescar: { id: 'pescar', texto: 'Fish here', motivo: 'There\'s no water there.' },
	embarcar: { id: 'embarcar', texto: 'Board the raft', motivo: 'There\'s nothing to board there.' },
	desembarcar: { id: 'desembarcar', texto: 'Step off', motivo: 'You aren\'t on a raft.' },
	mirar: { id: 'mirar', texto: 'Look' },
};

/**
 * Las acciones que el actor puede intentar sobre el tile, en orden de prioridad, las bloqueadas con su motivo. Usa
 * solo lo que el actor sabe del tile: de uno que no ve, solo caminar (si lo recuerda) y mirar, para no revelar lo que
 * hay ahí. La usan el clic, el menú contextual, los botones y las teclas, así que nunca se contradicen.
 * - En el tile del actor: recoger, subir, bajar, esperar, descansar, andar sigiloso, en el agua, beber y llenar un frasco, en la tierra labrada,
 *   sembrar (spec `specs/archivo/55-agricultura-y-conservacion.md`) y, si tiene un recurso, recolectarlo
 *   (spec `specs/archivo/17-herramientas-y-recoleccion.md`, REC-8).
 * - En uno adyacente: atacar, abrir, cerrar, caminar, en el agua, beber (spec `specs/archivo/15-necesidades.md`, COM-4) y,
 *   si puede arder, prenderle fuego (spec `specs/archivo/16-luz-y-fuego.md`, FUE-3); si tiene un recurso, recolectarlo (antes de
 *   prenderle fuego).
 * - En uno más lejano: caminar; lo que pide estar al lado o encima (recoger, beber, recolectar) aparece bloqueado.
 * - En uno con otro actor, a cualquier distancia, después de atacar: disparar (si tiene un arma a distancia en la mano)
 *   y arrojar (spec `specs/archivo/13-ataques-a-distancia.md`, APU-1). Con un arco y un enemigo lejano, disparar es la acción por
 *   defecto.
 * - En cualquiera: mirar (al final).
 */
export function accionesPosibles(actor: Entidad, tile: Tile): AccionPosible[] {
	const distancia = distanciaEntre(actor.posicion, tile.posicion);
	const acciones: AccionPosible[] = [];
	if (!actor.visionComp?.tilesVisibles?.has(tile)) {
		if (distancia > 0) acciones.push(caminar(actor, tile));
	} else if (distancia === 0) {
		acciones.push(...enElPropioTile(actor, tile));
	} else {
		acciones.push(...enOtroTile(actor, tile, distancia));
	}
	acciones.push(NO_HAY.mirar);
	return acciones;
}

/**
 * Las que nunca son la acción por defecto: piden algo más que el clic (un modo, elegir qué arrojar) o no se hacen por
 * accidente (un clic en una pared de madera no la prende fuego; uno en una pared de piedra no se pone a minarla).
 */
const NUNCA_POR_DEFECTO: readonly IdAccionBase[] = [
	'mirar', 'arrojar', 'incendiar', 'recolectar', 'cerrarConLlave', 'forzarCerradura', 'forzarConPalanca', 'romper', 'desarmar', 'meditar',
	'lanzarSobre', 'sigilo', 'engancharCarro', 'soltarCarro', 'llenar', 'sembrar', 'trabar', 'rearmar',
	'intercambiar', 'ordenEsperar', 'ordenSeguir', 'ordenAtacar', 'despedir', 'pescar', 'llevar', 'dejarAqui', 'sacar', 'faenar',
];

/** La primera acción disponible que no sea de `NUNCA_POR_DEFECTO` ni tenga un aviso, o `null`. */
export function accionPorDefecto(acciones: AccionPosible[]): AccionPosible | null {
	return acciones.find((accion) => !accion.motivo && !accion.aviso && !NUNCA_POR_DEFECTO.includes(accionBase(accion.id))) ?? null;
}

/**
 * La acción de ese tipo en el tile (la de `accionesPosibles`) o, si el tile no la tiene, una bloqueada con un motivo
 * que dice que no hay ("No hay nada para recoger aquí."). Para las teclas: siempre hay algo que explicar.
 */
export function buscarAccion(actor: Entidad, tile: Tile, id: IdAccion): AccionPosible {
	const accion = accionesPosibles(actor, tile).find((posible) => posible.id === id);
	if (accion) return accion;
	// Sin un arma a distancia, eso es lo que falta, haya alguien o no.
	if (id === 'disparar') return { ...NO_HAY.disparar, motivo: motivoParaNoDisparar(actor, tile) ?? NO_HAY.disparar.motivo };
	return { ...NO_HAY[accionBase(id)], id };
}

/**
 * Hace la acción si está disponible. Devuelve si consumió el turno o, para las `ACCIONES_SIN_TURNO`, si asignó el
 * camino o empezó la actividad (el jugador los sigue en sus próximos turnos). Una acción bloqueada o que el tile no
 * tiene no hace nada. `mirar` no la ejecuta la lógica: devuelve `false`.
 */
export function ejecutarAccion(actor: Entidad, tile: Tile, id: IdAccion): boolean {
	if (buscarAccion(actor, tile, id).motivo) return false;
	switch (accionBase(id)) {
		case 'caminar': {
			const camino = caminoConocido(actor, tile);
			if (!camino) return false;
			actor.movimientoComp.path = camino;
			return true;
		}
		case 'atacar': return Acciones.atacar(actor, tile);
		case 'disparar': return Acciones.disparar(actor, tile);
		case 'arrojar': return false;
		case 'abrir': return Acciones.abrir(actor, tile);
		case 'cerrar': return Acciones.cerrar(actor, tile);
		case 'recoger': return Acciones.recoger(actor, tile.itemVisible, cantidadQuePuedeCargar(actor, tile.itemVisible));
		case 'subir': return Acciones.ascender(actor);
		case 'bajar': return Acciones.descender(actor);
		case 'esperar': return Acciones.esperar(actor);
		case 'descansar': return Actividades.empezar(actor, 'descansar');
		case 'beber': return Actividades.empezar(actor, 'beber', { origen: tile.posicion });
		case 'incendiar': return Acciones.incendiar(actor, tile);
		case 'recolectar': {
			const recurso = elRecurso(tile, id);
			return Actividades.empezar(actor, 'recolectar', opcionesDeRecolectar(tile, recurso));
		}
		case 'abrirConLlave': return Acciones.abrirConLlave(actor, tile);
		case 'cerrarConLlave': return Acciones.cerrarConLlave(actor, tile);
		case 'destrabar': return Acciones.destrabar(actor, tile);
		case 'forzarCerradura': return Actividades.empezar(actor, 'forzar', { origen: tile.posicion, metodo: 'ganzua' });
		case 'forzarConPalanca': return Actividades.empezar(actor, 'forzar', { origen: tile.posicion, metodo: 'palanca' });
		case 'romper': return Actividades.empezar(actor, 'romper', { origen: tile.posicion, recurso: tile.terreno.id });
		case 'accionar': return Acciones.accionar(actor, tile);
		case 'desarmar': {
			const { parte, definicion } = desarmableDe(tile);
			return Actividades.empezar(actor, 'desarmar', { origen: tile.posicion, parte, recurso: definicion.id });
		}
		case 'meditar': return Actividades.empezar(actor, 'meditar', { origen: tile.posicion, recurso: tile.feature.id });
		case 'lanzarSobre': {
			const como = hechizoParaElTile(actor, tile);
			return !!como && Acciones.lanzar(actor, como, tile);
		}
		case 'abrirContenedor': return false;
		case 'hablar': return false;
		case 'sigilo':
			cambiarSigilo(actor, !andaSigiloso(actor));
			return true;
		case 'montar': return Acciones.montar(actor, tile);
		case 'desmontar': return Acciones.desmontar(actor);
		case 'engancharCarro': return Acciones.engancharCarro(actor, tile);
		case 'soltarCarro': return Acciones.soltarCarro(actor);
		case 'llenar': return Acciones.llenar(actor, frascoVacioDe(actor), tile);
		case 'sembrar': return Acciones.sembrar(actor, laSemilla(actor, id), tile);
		case 'trabar': return Acciones.trabar(actor, tile);
		case 'rearmar': return Acciones.rearmar(actor, tile);
		case 'cambiarDeLugar': return Acciones.bump(actor, Direcciones.obtenerDireccionDesde(actor.posicion, tile.posicion));
		case 'intercambiar': return false;
		case 'ordenEsperar': return ordenar(tile.actor, 'esperar');
		case 'ordenSeguir': return ordenar(tile.actor, 'seguir');
		case 'ordenAtacar': return losQueOyen(actor).filter((seguidor) => ordenar(seguidor, 'atacar', { objetivo: tile.actor })).length > 0;
		case 'despedir': return Acciones.despedir(actor, tile.actor);
		case 'liberar': return Actividades.empezar(actor, 'liberar', { origen: tile.posicion });
		case 'alimentar': return Acciones.alimentar(actor, tile.actor);
		case 'llevar': return ordenar(tile.actor, 'seguir');
		case 'dejarAqui': return ordenar(tile.actor, 'esperar');
		case 'sacar': return Actividades.empezar(actor, 'sacar', { origen: tile.posicion });
		case 'faenar': return Actividades.empezar(actor, 'faenar', { origen: tile.posicion });
		case 'pescar': return false;
		case 'embarcar': return Acciones.embarcar(actor, tile);
		case 'desembarcar': return Acciones.desembarcar(actor, tile.actor === actor ? lugarParaDesembarcar(actor) : tile);
		case 'mirar': return false;
	}
}

function enElPropioTile(actor: Entidad, tile: Tile): AccionPosible[] {
	const acciones: AccionPosible[] = [];
	const item = tile.itemVisible;
	// Lo de adentro de un cofre no se recoge sin verlo: se abre (CTN-7 de `specs/archivo/24-contenedores.md`).
	if (contenedorDe(tile)) {
		acciones.push(abrirContenedor(actor, tile));
		acciones.push(...barreras(actor, tile));
	} else if (item) {
		acciones.push(recoger(actor, item));
	}
	if (tile.feature?.flags.has('SUBIDA')) {
		acciones.push({ ...NO_HAY.subir, motivo: motivoParaNoUsarEscalera(actor, tile, -1) });
	}
	if (tile.feature?.flags.has('BAJADA')) {
		acciones.push({ ...NO_HAY.bajar, motivo: motivoParaNoUsarEscalera(actor, tile, 1) });
	}
	acciones.push({ id: 'esperar', texto: NO_HAY.esperar.texto });
	// Después de esperar: el clic sobre uno mismo sigue siendo esperar un turno.
	acciones.push({ id: 'descansar', texto: NO_HAY.descansar.texto, motivo: Actividades.motivoParaEmpezar(actor, 'descansar') });
	acciones.push(sigilo(actor));
	// Montado, desmontar; con un carro, soltarlo (MONI-1 de `specs/archivo/43-monturas-y-carros.md`).
	if (actor.montando) acciones.push({ ...NO_HAY.desmontar, motivo: motivoParaDesmontar(actor) });
	const delCarro = tileDelCarro(actor);
	if (delCarro) acciones.push(soltarCarro(carroDe(delCarro)));
	// En un bote, bajar al primer lugar de al lado; nadando sobre uno, subir (BOT-2 de `specs/archivo/67-pesca-y-botes.md`).
	const bote = boteDe(actor);
	if (bote) acciones.push(desembarcar(bote, lugarParaDesembarcar(actor) ? undefined : 'There\'s no shore next to you.'));
	else acciones.push(...embarcar(actor, tile));
	acciones.push(...pescar(actor, tile));
	acciones.push(...delAgua(actor, tile));
	acciones.push(...recolectar(actor, tile));
	acciones.push(...sembrar(actor, tile));
	acciones.push(...accionar(actor, tile));
	acciones.push(...rearmar(actor, tile));
	acciones.push(...meditar(actor, tile));
	acciones.push(...desarmar(actor, tile));
	return acciones;
}

/** Rearmar el lazo disparado del tile (TRP-1 de `specs/archivo/56-refugio-y-base.md`), con el motivo si no se puede. */
function rearmar(actor: Entidad, tile: Tile): AccionPosible[] {
	return tile.feature?.rearma ? [{ ...NO_HAY.rearmar, motivo: motivoParaNoRearmar(actor, tile) }] : [];
}

/** Por qué no puede golpear con lo que empuña (PCC-2 de `specs/archivo/50-partes-del-cuerpo.md`), o `undefined`. */
function motivoPorElArma(actor: Entidad): string | undefined {
	const arma = itemEn(actor, 'manoPrincipal');
	return noPuedeEmpuñar(actor, arma) ? textoDeNoPuedeEmpuñar(arma) : undefined;
}

function enOtroTile(actor: Entidad, tile: Tile, distancia: number): AccionPosible[] {
	const adyacente = distancia === 1;
	const acciones: AccionPosible[] = [];
	// Un emboscador oculto no se ve: el tile parece vacío (IAE-1 de `specs/archivo/51-ia-tactica.md`).
	const otro = actorQueVe(actor, tile);
	if (otro) {
		const nombre = otro.nombreComp?.nombre ?? otro.id;
		// La montura propia se monta con el clic (MONI-1 de `specs/archivo/43-monturas-y-carros.md`).
		if (esMontura(otro) && esSuya(otro, actor)) {
			acciones.push({ id: 'montar', texto: `Ride the ${ nombre }`, motivo: motivoParaMontar(actor, otro) });
		}
		acciones.push(...conElAnimal(actor, tile, otro), ...conElSeguidor(actor, tile, otro));
		// Hablar va antes que atacar: es el clic sobre un aldeano (ALDI-1 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
		if (hablaCon(actor, otro)) {
			const motivo = motivoParaNoHablar(actor, otro);
			acciones.push({ id: 'hablar', texto: `Talk to the ${ nombre }`, ...(motivo ? { motivo } : {}) });
		}
		const motivo = adyacente ? motivoParaNoAtacar(actor, otro) ?? motivoPorElArma(actor) : LEJOS;
		const aviso = avisoDeAtacar(actor, otro);
		const conAviso = (accion: AccionPosible): AccionPosible => (aviso && !accion.motivo ? { ...accion, aviso } : accion);
		// Con un desprevenido, el golpe es a traición, y el texto lo dice (SIGI-5 de `specs/archivo/39-sigilo.md`).
		const atacarlo = estaDesprevenido(otro, actor) ? 'Sneak attack' : 'Attack';
		acciones.push(conAviso({ id: 'atacar', texto: `${ atacarlo } the ${ nombre }`, motivo }));
		if (armaADistancia(actor)) {
			acciones.push(conAviso(disparar(actor, tile, nombre)));
		}
		acciones.push(conAviso({ id: 'arrojar', texto: `Throw something at the ${ nombre }…`, motivo: motivoParaArrojarle(actor, otro) }));
		// Mandar a los seguidores contra él (SEI-2 de `specs/archivo/66-seguidores.md`).
		if (losQueOyen(actor).length > 0 && jefeDe(otro) !== actor && !motivoParaNoAtacar(actor, otro)) acciones.push(conAviso({ ...NO_HAY.ordenAtacar, motivo: undefined }));
	}
	if (tile.terreno?.abrir) {
		acciones.push({ ...NO_HAY.abrir, motivo: adyacente ? motivoParaNoAbrir(actor, tile) : LEJOS });
	}
	if (tile.terreno?.cerrar) {
		acciones.push({ ...NO_HAY.cerrar, motivo: adyacente ? motivoParaNoCerrar(actor, tile) : LEJOS });
	}
	// Antes de abrirlo: el clic sobre una balsa que flota al lado sube a ella (BOT-2 de `specs/archivo/67-pesca-y-botes.md`).
	acciones.push(...embarcar(actor, tile));
	// Un cofre al lado se abre con el clic, antes de caminar hasta él (CTN-7 de `specs/archivo/24-contenedores.md`).
	if (contenedorDe(tile)) acciones.push(abrirContenedor(actor, tile));
	acciones.push(...accionesDelCarro(actor, tile));
	acciones.push(...barreras(actor, tile));
	acciones.push(...lanzarSobre(actor, tile));
	if (adyacente) acciones.push(...accionar(actor, tile));
	// El clic en el agua de al lado que lo dañaría (la profunda, sin nadar) bebe; en la demás, o si ya está adentro, entra.
	const bebeAntes = adyacente && !!tile.terreno?.flags.has('AGUA') && terrenoDañino(actor, tile)
		&& !terrenoDañino(actor, Mapa.obtenerTile(actor.posicion));
	const agua = delAgua(actor, tile);
	if (bebeAntes) acciones.push(...agua);
	// Con alguien al lado no se camina hasta ahí: se lo ataca o se lo rodea. Lejos, el camino lleva hasta él.
	if (!adyacente || !otro) {
		acciones.push(caminar(actor, tile));
	}
	// Después de caminar: el clic en el agua de al lado sigue navegando, y en la orilla, donde el bote no va, baja.
	const bote = boteDe(actor);
	if (bote && adyacente) acciones.push(desembarcar(bote, motivoParaNoDesembarcar(actor, tile)));
	if (!adyacente && tile.itemVisible) {
		acciones.push({ id: 'recoger', texto: `Pick up ${ tile.itemVisible.nombreConCantidad() }`, motivo: ENCIMA });
	}
	if (!bebeAntes) acciones.push(...agua);
	acciones.push(...pescar(actor, tile));
	acciones.push(...recolectar(actor, tile));
	acciones.push(...sembrar(actor, tile));
	acciones.push(...romper(actor, tile));
	acciones.push(...rearmar(actor, tile));
	acciones.push(...meditar(actor, tile));
	acciones.push(...desarmar(actor, tile));
	if (!adyacente) acciones.push(...accionar(actor, tile));
	// Un cadáver del que se va a levantar alguien se quema aunque el suelo no arda (CRR-4 de `specs/archivo/61-criaturas.md`).
	const [caido] = caidosEn(tile);
	if (adyacente && (caido || Fuego.puedeArder(tile))) {
		const texto = caido ? `Burn the ${ caido.nombreComp.nombre }` : `Set fire to the ${ tile.terreno.nombreComp?.nombre ?? tile.terreno.id }`;
		acciones.push({ id: 'incendiar', texto, motivo: motivoParaNoIncendiar(actor, tile) });
	}
	return acciones;
}

/**
 * Lo que se hace con un seguidor propio (SEI-2 de `specs/archivo/66-seguidores.md`): cambiar de lugar, que es lo que hace el clic, pasarse cosas, las
 * órdenes y despedirlo; con uno que todavía no sigue a nadie, soltarlo o darle de comer (SEC-4, SEC-5).
 */
function conElSeguidor(actor: Entidad, tile: Tile, otro: Entidad): AccionPosible[] {
	const nombre = nombreDe(otro);
	const conMotivo = (accion: AccionPosible, motivo: string | undefined): AccionPosible => ({ ...accion, motivo });
	if (seGanaConComida(otro)) {
		return [conMotivo({ id: 'alimentar', texto: `Feed the ${ nombre }` }, motivoParaNoAlimentar(actor, otro))];
	}
	if (otro.atado) {
		const motivo = motivoParaNoLiberar(actor, otro) ?? Actividades.motivoParaEmpezar(actor, 'liberar', { origen: tile.posicion });
		return [conMotivo({ id: 'liberar', texto: `Free the ${ nombre }` }, motivo)];
	}
	if (jefeDe(otro) !== actor || esManso(otro)) return [];
	const alLado = distanciaEntre(actor.posicion, tile.posicion) === 1;
	const quien = comoSeLlama(otro, { enMedio: true });
	return [
		...(alLado ? [conMotivo({ id: 'cambiarDeLugar', texto: `Swap places with ${ quien }` }, puedeCambiarDeLugar(actor, tile) ? undefined : 'You can\'t swap places there.')] : []),
		conMotivo(NO_HAY.intercambiar, motivoParaNoPasarse(actor, otro)),
		conMotivo(NO_HAY.ordenEsperar, motivoParaNoOrdenar(actor, otro)),
		conMotivo(NO_HAY.ordenSeguir, motivoParaNoOrdenar(actor, otro)),
		conMotivo({ id: 'despedir', texto: `Dismiss ${ quien }` }, motivoParaNoDespedir(actor, otro)),
	];
}

/**
 * Lo que se hace con un animal que se amansa (GNI-1 de `specs/archivo/68-domar-y-criar.md`): darle de comer al que todavía no
 * confía y, con uno propio, cambiar de lugar (el clic), llevarlo o dejarlo, ordeñarlo o esquilarlo y faenarlo.
 */
function conElAnimal(actor: Entidad, tile: Tile, otro: Entidad): AccionPosible[] {
	if (!otro.domable) return [];
	const nombre = nombreDe(otro);
	const acciones: AccionPosible[] = [];
	if (confianzaDe(otro, actor) < CONFIANZA_MAXIMA) {
		acciones.push({ id: 'alimentar', texto: `Feed the ${ nombre }`, motivo: motivoParaNoDarleDeComer(actor, otro) });
	}
	if (!esManso(otro) || jefeDe(otro) !== actor) return acciones;
	if (distanciaEntre(actor.posicion, tile.posicion) === 1) {
		acciones.push({
			id: 'cambiarDeLugar', texto: `Swap places with the ${ nombre }`, motivo: puedeCambiarDeLugar(actor, tile) ? undefined : 'You can\'t swap places there.',
		});
	}
	acciones.push(otro.seguidor.orden === 'seguir'
		? { ...NO_HAY.dejarAqui, motivo: motivoParaNoDejarlo(actor, otro) }
		: { ...NO_HAY.llevar, motivo: motivoParaNoLlevarlo(actor, otro) });
	if (otro.produce?.accion) {
		acciones.push({
			id: 'sacar', texto: otro.produce.accion.verbo, motivo: motivoParaNoSacarle(actor, otro) ?? Actividades.motivoParaEmpezar(actor, 'sacar', { origen: tile.posicion }),
		});
	}
	acciones.push({ ...NO_HAY.faenar, motivo: motivoParaNoManejarlo(actor, otro) ?? Actividades.motivoParaEmpezar(actor, 'faenar', { origen: tile.posicion }) });
	return acciones;
}

/** Empezar o dejar de andar sigiloso (SIGI-1 de `specs/archivo/39-sigilo.md`): un modo, no consume el turno. */
function sigilo(actor: Entidad): AccionPosible {
	if (andaSigiloso(actor)) return { id: 'sigilo', texto: 'Stop sneaking' };
	return { id: 'sigilo', texto: NO_HAY.sigilo.texto, motivo: motivoParaNoAndarSigiloso(actor) };
}

/**
 * Enganchar el carro del tile o, si es el que arrastra, soltarlo (MONI-1 de `specs/archivo/43-monturas-y-carros.md`): `Hitch the wooden cart`, con el
 * motivo si no se puede. Nunca son la acción por defecto: el clic abre el carro.
 */
function accionesDelCarro(actor: Entidad, tile: Tile): AccionPosible[] {
	const elCarro = carroDe(tile);
	if (!elCarro) return [];
	if (tileDelCarro(actor) === tile) return [soltarCarro(elCarro)];
	// Un bote se arrastra por tierra igual (BOT-6 de `specs/archivo/67-pesca-y-botes.md`), pero el propio, no mientras se va en él.
	if (elCarro.bote && boteDe(actor)) return [];
	return [{
		id: 'engancharCarro', texto: `${ elCarro.bote ? 'Drag' : 'Hitch' } the ${ nombreDe(elCarro) }`, motivo: motivoParaEngancharCarro(actor, tile),
	}];
}

function soltarCarro(elCarro: Entidad): AccionPosible {
	return { id: 'soltarCarro', texto: `${ elCarro.bote ? 'Let go of' : 'Unhitch' } the ${ nombreDe(elCarro) }` };
}

/** Subir al bote del tile (`Board the raft`), con el motivo si no se puede. */
function embarcar(actor: Entidad, tile: Tile): AccionPosible[] {
	const bote = tile.feature?.bote ? tile.feature : undefined;
	return bote ? [{ id: 'embarcar', texto: `Board the ${ nombreDe(bote) }`, motivo: motivoParaNoEmbarcar(actor, tile) }] : [];
}

function desembarcar(bote: Entidad, motivo: string | undefined): AccionPosible {
	return { id: 'desembarcar', texto: `Step off the ${ nombreDe(bote) }`, motivo };
}

/** Pescar en el agua del tile (PEI-3 de `specs/archivo/67-pesca-y-botes.md`): con la chance si se puede, o con el motivo. */
function pescar(actor: Entidad, tile: Tile): AccionPosible[] {
	if (!esAgua(tile)) return [];
	const motivo = Actividades.motivoParaEmpezar(actor, 'pescar', { origen: tile.posicion, duracion: MINIMO_DE_PESCA });
	if (motivo) return [{ ...NO_HAY.pescar, motivo }];
	return [{ id: 'pescar', texto: `${ NO_HAY.pescar.texto } (${ textoDeLaChance(chanceDePescar(actor, tile)) })` }];
}

/**
 * Recolectar los recursos del tile (REC-8), cada uno con el texto de los datos (`Chop down the tree`) y el motivo si no
 * se puede (lejos, sin la herramienta). Empezarlo la pone en curso: la recolección sigue en los próximos turnos. El pasto tiene dos:
 * cortarlo y ararlo (AGR-1 de `specs/archivo/55-agricultura-y-conservacion.md`).
 */
function recolectar(actor: Entidad, tile: Tile): AccionPosible[] {
	return recursosDe(tile).map((recurso) => {
		const motivo = motivoParaNoRecolectar(actor, tile, recurso)
			?? Actividades.motivoParaEmpezar(actor, 'recolectar', opcionesDeRecolectar(tile, recurso));
		const accion: AccionPosible = { id: accionDeRecolectar(recurso), texto: recurso.recoleccion.accion };
		return motivo ? { ...accion, motivo } : accion;
	});
}

/** La acción de recolectar ese recurso: `recolectar` o, si no es el primero de los de su definición, `recolectar:<cual>`. */
export function accionDeRecolectar({ cual }: Recurso): IdAccion {
	return cual === 0 ? 'recolectar' : `recolectar:${ cual }`;
}

/** El recurso del tile de una acción `recolectar` (el primero) o `recolectar:<cual>`. */
function elRecurso(tile: Tile, id: IdAccion): Recurso {
	const cual = cualDe(id);
	return recursosDe(tile).find((recurso) => cual === undefined || recurso.cual === Number(cual));
}

function opcionesDeRecolectar(tile: Tile, { parte, definicion, cual }: Recurso): OpcionesDeActividad {
	return { origen: tile.posicion, parte, recurso: definicion.id, cual };
}

/**
 * Sembrar en la tierra labrada (AGRU-3 de `specs/archivo/55-agricultura-y-conservacion.md`): una por cada semilla que lleva (`Sow wheat seeds`) o,
 * sin ninguna, una bloqueada que dice qué falta. En lo demás, nada.
 */
function sembrar(actor: Entidad, tile: Tile): AccionPosible[] {
	if (tile.terreno?.id !== TIERRA_LABRADA || tile.feature) return [];
	const semillas = semillasDe(actor);
	if (!semillas.length) return [{ ...NO_HAY.sembrar, motivo: motivoParaNoSembrar(actor, undefined, tile) }];
	return semillas.map((semilla) => {
		const motivo = motivoParaNoSembrar(actor, semilla, tile);
		const { nombre, plural } = semilla.nombreComp;
		return { id: `sembrar:${ semilla.id }`, texto: `Sow ${ plural ?? nombre }`, ...(motivo ? { motivo } : {}) };
	});
}

/** La semilla de una acción `sembrar` (la primera que lleva) o `sembrar:<id>`. */
function laSemilla(actor: Entidad, id: IdAccion): Item | undefined {
	const cual = cualDe(id);
	return semillasDe(actor).find((semilla) => cual === undefined || semilla.id === cual);
}

/**
 * Desarmar lo del tile, si se desarma (DES-4 de `specs/archivo/23-construccion-y-muebles.md`: `Take apart the straw bed`), con el motivo
 * si no se puede (lejos, sin la herramienta). Empezarlo la pone en curso: sigue en los próximos turnos.
 */
function desarmar(actor: Entidad, tile: Tile): AccionPosible[] {
	const desarmable = desarmableDe(tile);
	if (!desarmable) return [];
	const motivo = motivoParaNoDesarmar(actor, tile) ?? Actividades.motivoParaEmpezar(actor, 'desarmar', {
		origen: tile.posicion, parte: desarmable.parte, recurso: desarmable.definicion.id,
	});
	const accion: AccionPosible = { id: 'desarmar', texto: `Take apart the ${ nombreDelDesarmable(desarmable.definicion.id) }` };
	return [motivo ? { ...accion, motivo } : accion];
}

/**
 * Meditar en el santuario del tile, si tiene uno (SAN-4 de `specs/archivo/35-aprender-hechizos.md`: `Meditate at the shrine of flame`), con el
 * motivo si no se puede (lejos, nada que aprender). Empezarlo la pone en curso: sigue en los próximos turnos.
 */
function meditar(actor: Entidad, tile: Tile): AccionPosible[] {
	const santuario = santuarioDe(tile);
	if (!santuario) return [];
	const motivo = motivoParaMeditar(actor, tile) ?? Actividades.motivoParaEmpezar(actor, 'meditar', { origen: tile.posicion, recurso: santuario.id });
	const accion: AccionPosible = { id: 'meditar', texto: `Meditate at the ${ nombreDelSantuario(santuario) }` };
	return [motivo ? { ...accion, motivo } : accion];
}

/**
 * Abrir el contenedor del tile (CTN-7 de `specs/archivo/24-contenedores.md`): `Open the wooden chest`, con el motivo si no lo alcanza
 * (lejos, alguien encima, cerrado con llave).
 */
function abrirContenedor(actor: Entidad, tile: Tile): AccionPosible {
	const nombre = contenedorDe(tile).nombreComp?.nombre ?? contenedorDe(tile).id;
	const motivo = motivoParaNoAlcanzar(actor, tile);
	const accion: AccionPosible = { id: 'abrirContenedor', texto: `Open the ${ nombre }` };
	return motivo ? { ...accion, motivo } : accion;
}

/**
 * Las de una puerta con llave, una que se cierra con llave o una trabada (CER-6, TRA-3 de `specs/archivo/20-cerraduras-y-barreras.md`), y
 * las de un cofre cerrado con llave (CTC-2 de `specs/archivo/24-contenedores.md`), con sus motivos, que dicen qué falta: abrirle la
 * cerradura con la llave (o, sin ella, con qué más se abre), forzarla con una ganzúa o una pata de cabra, cerrarla con
 * llave, destrabarla. Abrir con la llave y destrabar pueden ser la acción por defecto: van antes de caminar.
 */
function barreras(actor: Entidad, tile: Tile): AccionPosible[] {
	const terreno = tile.terreno;
	const acciones: AccionPosible[] = [];
	const cerradura = cerraduraDe(tile);
	if (cerradura) {
		const cosa = queTieneLaCerradura(tile);
		const abrirConLlave = cerradura.parte === 'feature' ? { ...NO_HAY.abrirConLlave, texto: `Unlock the ${ cosa }` } : NO_HAY.abrirConLlave;
		acciones.push({ ...abrirConLlave, motivo: motivoParaNoAbrirConLlave(actor, tile) });
		acciones.push(forzar(actor, tile, 'ganzua'), forzar(actor, tile, 'palanca'));
	}
	if (terreno?.cerrarConLlave) {
		acciones.push({ ...NO_HAY.cerrarConLlave, motivo: motivoParaNoCerrarConLlave(actor, tile) });
	}
	if (terreno?.tranca) {
		acciones.push({ ...NO_HAY.destrabar, motivo: motivoParaNoDestrabar(actor, tile) });
	}
	// Una puerta cerrada común, con una tranca (TRB-2 de `specs/archivo/56-refugio-y-base.md`).
	if (esTrabable(tile)) {
		acciones.push({ ...NO_HAY.trabar, motivo: motivoParaTrabar(actor, tile) });
	}
	return acciones;
}

/** Forzar la cerradura con una ganzúa o una pata de cabra (CER-6): una actividad, con su motivo si no se puede. */
function forzar(actor: Entidad, tile: Tile, metodo: MetodoDeForzar): AccionPosible {
	const accion = metodo === 'ganzua' ? NO_HAY.forzarCerradura : NO_HAY.forzarConPalanca;
	const motivo = motivoParaNoForzar(actor, tile, metodo) ?? Actividades.motivoParaEmpezar(actor, 'forzar', { origen: tile.posicion, metodo });
	const cosa = queTieneLaCerradura(tile);
	// La pata de cabra abre lo que tenga la cerradura: `Pry the wooden chest open` (CTC-2).
	const texto = metodo === 'palanca' && cosa && cosa !== 'door' ? `Pry the ${ cosa } open` : accion.texto;
	return { id: accion.id, texto, motivo };
}

/**
 * Romper el terreno del tile (ROM-5), si se rompe y no se puede pasar (una puerta cerrada, una pared de madera): una
 * actividad, con el nombre del terreno (`Break down the closed door`) y su motivo si no se puede.
 */
function romper(actor: Entidad, tile: Tile): AccionPosible[] {
	const terreno = tile.terreno;
	if (!terreno?.romper || !terreno.flags.has('INTRANSITABLE')) return [];
	const motivo = motivoParaNoRomper(actor, tile) ?? Actividades.motivoParaEmpezar(actor, 'romper', { origen: tile.posicion, recurso: terreno.id });
	return [{ id: 'romper', texto: textoDeRomper(terreno.id), motivo }];
}

/**
 * Lanzar sobre el tile un hechizo que transforma su terreno (BMI-2 de `specs/archivo/37-barreras-magicas.md`): con el primero que el actor tiene
 * disponible (`hechizoParaElTile`), `Cast break seal (55%)`, o con el motivo si no puede (lejos, sin maná). Sin ninguno, nada.
 */
function lanzarSobre(actor: Entidad, tile: Tile): AccionPosible[] {
	const como = hechizoParaElTile(actor, tile);
	if (!como) return [];
	const hechizo = RegistroDeHechizos.obtener(como.hechizo);
	const motivo = motivoParaLanzar(actor, como, tile);
	if (motivo) return [{ id: 'lanzarSobre', texto: `Cast ${ hechizo.nombre }`, motivo }];
	return [{ id: 'lanzarSobre', texto: `Cast ${ hechizo.nombre } (${ chanceDeLanzar(actor, hechizo) }%)` }];
}

/** Accionar el mecanismo de la feature del tile (MEC-2): con el texto de los datos (`Pull the lever`). */
function accionar(actor: Entidad, tile: Tile): AccionPosible[] {
	const mecanismo = tile.feature?.mecanismo;
	if (!mecanismo) return [];
	return [{ id: 'accionar', texto: mecanismo.accion, motivo: motivoParaNoAccionar(actor, tile) }];
}

/**
 * Lo que se hace con el agua del tile, si tiene (HRV-1 a HRV-3 de `specs/archivo/55-agricultura-y-conservacion.md`): beberla, una actividad, y, si
 * lleva un frasco vacío, llenarlo. Cada una con su motivo si no se puede (lejos, agua salada).
 */
function delAgua(actor: Entidad, tile: Tile): AccionPosible[] {
	const agua = aguaDe(tile);
	if (!agua) return [];
	const lejos = distanciaEntre(actor.posicion, tile.posicion) > 1;
	const delLugar = agua.de ? `Drink from the ${ agua.de }` : NO_HAY.beber.texto;
	const texto = agua.llenaFrascos ? delLugar : 'Drink the muddy water';
	const acciones: AccionPosible[] = [
		{ id: 'beber', texto, motivo: lejos ? LEJOS : Actividades.motivoParaEmpezar(actor, 'beber', { origen: tile.posicion }) },
	];
	const frasco = frascoVacioDe(actor);
	if (frasco) acciones.push({ ...NO_HAY.llenar, motivo: motivoParaNoLlenar(actor, frasco, tile) });
	return acciones;
}

/**
 * Lo que pasa si el actor ataca al otro, si es una ofensa (REP-5): `The villagers will turn hostile.`, con el nombre de la
 * facción ofendida. Si no, `undefined`.
 */
export function avisoDeAtacar(actor: Entidad, otro: Entidad): string | undefined {
	// Uno propio, del ganado (DOM-8 de `specs/archivo/68-domar-y-criar.md`).
	if (esManso(otro) && jefeDe(otro) === actor) return `The ${ nombreDe(otro) } is yours. It won't be after this, and the others will be scared of you.`;
	const faccion = ofensaDeAtacar(actor, otro);
	if (faccion === undefined) return undefined;
	const nombre = Facciones.obtener(faccion)?.nombre ?? faccion;
	return `The ${ nombre } will turn hostile.`;
}

/** Por qué no puede arrojarle algo al otro actor: no es su enemigo o no lleva nada que pueda arrojar. */
function motivoParaArrojarle(actor: Entidad, otro: Entidad): string | undefined {
	return motivoParaNoAtacar(actor, otro) ?? (algoParaArrojar(actor) ? undefined : 'You have nothing to throw.');
}

/** Disparar al actor del tile: con la chance de acertar si se puede (`Shoot the goblin (62%)`), o con el motivo. */
function disparar(actor: Entidad, tile: Tile, nombre: string): AccionPosible {
	const motivo = motivoParaNoDisparar(actor, tile);
	if (motivo) return { id: 'disparar', texto: `Shoot the ${ nombre }`, motivo };
	const chance = chanceADistancia(actor, tile, ataqueParaApuntar(actor));
	return { id: 'disparar', texto: `Shoot the ${ nombre } (${ Math.round(chance * 100) }%)` };
}

function caminar(actor: Entidad, tile: Tile): AccionPosible {
	return { id: 'caminar', texto: NO_HAY.caminar.texto, motivo: motivoParaNoCaminar(actor, tile) };
}

function motivoParaNoCaminar(actor: Entidad, tile: Tile): string | undefined {
	if (!actor.visionComp?.memoria?.has(tile)) return 'You don\'t know what\'s there.';
	const llevar = motivoParaNoLlevar(actor, tile);
	if (llevar) return llevar;
	if (!puedePisar(actor, tile.terrenoEfectivo) && !atraviesaSinRomper(actor, tile)) return tile.terrenoEfectivo?.paso?.motivo ?? 'You can\'t get through.';
	return caminoConocido(actor, tile) ? undefined : 'You don\'t know a way there.';
}

/**
 * Un camino hasta el tile solo por tiles que el actor recuerda (la memoria incluye los visibles): no revela el terreno
 * que no vio. Pasa por las puertas que el actor abre, les abre la cerradura con la llave o destraba de su lado (IAB-4 de
 * `specs/archivo/20-cerraduras-y-barreras.md`; nunca las rompe). Rodea el fuego que ve, salvo en el destino (FUE-4 de
 * `specs/archivo/16-luz-y-fuego.md`: si eligió entrar, entra), y el terreno que lo daña, también el que recuerda sin verlo (AGU-5 de
 * `specs/archivo/47-variantes-de-locaciones.md`: el agua profunda de quien no nada). No genera chunks: lo recordado ya existe. `maxNodos`: hasta cuántos tiles revisa (el
 * viaje del mapa del mundo, MAPV-2 de `specs/archivo/33-mapa-del-mundo.md`, revisa muchos más). `evitar`: tiles que no pisa, salvo el destino (los
 * ocupados, para rodearlos). `null` si no hay.
 */
export function caminoConocido(actor: Entidad, tile: Tile, maxNodos?: number, evitar?: (paso: Tile) => boolean): Tile[] | null {
	const memoria = actor.visionComp?.memoria;
	if (!memoria) return null;
	const visibles = actor.visionComp.tilesVisibles;
	const camino = aStar(obtenerGlobal(actor.posicion), obtenerGlobal(tile.posicion), {
		// Montado o con un carro, no pasa adonde no puede llevarlos (MONM-5, CAR-3 de `specs/archivo/43-monturas-y-carros.md`), tampoco al final.
		puedePasar: (paso) => memoria.has(paso) && !motivoParaNoLlevar(actor, paso) && (
			paso === tile || !((visibles?.has(paso) && esPeligroso(actor, paso)) || terrenoDañino(actor, paso) || evitar?.(paso))
		),
		atravesar: atravesarPara(actor, { rompe: false }),
		actor,
		soloChunksGenerados: true,
		...(maxNodos === undefined ? {} : { maxNodos }),
	});
	return camino?.map((posicion) => Mapa.obtenerTile(obtenerLocal(posicion))) ?? null;
}

/**
 * Si el actor puede pasar por el terreno intransitable del tile sin romperlo, desde alguno de sus vecinos (una puerta
 * trabada se destraba solo de un lado: el camino llega por ahí).
 */
function atraviesaSinRomper(actor: Entidad, tile: Tile): boolean {
	const formas = Mapa.obtenerTilesAdyacentes(tile.posicion).map((vecino) => comoAtravesar(actor, tile, vecino.posicion));
	return formas.some((forma) => forma && forma !== 'romper');
}

function motivoParaNoAbrir(actor: Entidad, tile: Tile): string | undefined {
	return puedeAbrir(actor, tile) ? undefined : 'You can\'t open doors.';
}

/**
 * Recoger el item de arriba del tile del actor: toda la pila si le entra; si no, la parte que le entra (el texto lo
 * dice, y `ejecutarAccion` recoge esa parte); si no le entra ninguna, bloqueada.
 */
function recoger(actor: Entidad, item: Item): AccionPosible {
	if (!actor.inventarioComp) {
		return { id: 'recoger', texto: `Pick up ${ item.nombreConCantidad() }`, motivo: 'You can\'t carry things.' };
	}
	const entran = cantidadQuePuedeCargar(actor, item);
	if (entran === 0) {
		const motivo = `You can't carry the ${ item.nombreConCantidad(1) }.`;
		return { id: 'recoger', texto: `Pick up ${ item.nombreConCantidad() }`, motivo };
	}
	const texto = `Pick up ${ item.nombreConCantidad(entran) }${ entran < item.cantidad ? ' (you can\'t carry more)' : '' }`;
	return { id: 'recoger', texto };
}

/** `cambioDeNivel`: -1 para subir, 1 para bajar (como `Ascender` y `Descender`). */
function motivoParaNoUsarEscalera(actor: Entidad, tile: Tile, cambioDeNivel: number): string | undefined {
	const motivo = motivoParaNoUsarEscaleras(actor);
	if (motivo) return motivo;
	const otroLado = Mapa.obtenerTile({ ...tile.posicion, cz: tile.posicion.cz + cambioDeNivel });
	return otroLado.estaLibre(actor) ? undefined : 'The other side is blocked.';
}
