import { Efectos } from '../../../entidades/efectos/Efectos';
import { comoSeTrata } from '../../../entidades/efectos/tratamientos';
import { IDS_EFECTOS } from '../../../entidades/efectos/RegistroDeEfectos';
import Entidad from '../../../entidades/Entidad';
import { itemEn } from '../../../entidades/equipo';
import { parteDe } from '../../../entidades/cuerpo';
import Mapa from '../../../mapa/Mapa';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { Eventos, EventosDeJuego } from '../../../utils/eventos/Eventos';
import { resalteDeActor, resalteDeDaño, resalteDeItem } from './coloresDeConsola';
import { COLORES_CONSOLA, MensajeConsola } from './MensajeConsola';

/** Los colores de los mensajes de ataque: lo que le pasa al jugador se distingue también por el texto. */
export const COLORES_DE_ATAQUE = {
	/** El jugador ataca. */
	hecho: '#dddddd',
	/** Atacan al jugador. */
	recibido: '#ff8a80',
	/** Un ataque entre otros. */
	ajeno: '#aaaaaa',
};

/**
 * Publica en la consola los ataques y las muertes de los que el jugador se entera (spec
 * `specs/archivo/09-combate-con-stats.md`, punto 2): los de un combate y las muertes que causa un efecto (el veneno). Un
 * golpe que mata no tiene mensaje propio: alcanza con el de la muerte.
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharCombate(): () => void {
	const dejarDeEscucharAtaques = Eventos.suscribir('ataque', (ataque) => {
		if (!ataque.mata && elJugadorSeEntera(ataque.atacante, ataque.objetivo, ataque.tile)) {
			useStore.getState().agregarMensajeALaConsola(crearMensajeDeAtaque(ataque));
		}
	});
	const dejarDeEscucharMuertes = Eventos.suscribir('muerte', (muerte) => {
		if (elJugadorSeEntera(muerte.atacante, muerte.objetivo, muerte.tile)) {
			useStore.getState().agregarMensajeALaConsola(crearMensajeDeMuerte(muerte));
			// La de un jefe se cuenta aparte, con su nombre (CRJ-3 de `specs/archivo/61-criaturas.md`).
			const { jefe, objetivo } = muerte;
			if (jefe) useStore.getState().agregarMensajeALaConsola(MensajeConsola.resaltado(`${ objetivo.nombrePropio } is dead.`, [], { color: COLORES_CONSOLA.bueno, fontWeight: 'bold' }));
		}
	});
	// PCI-3 de `specs/archivo/50-partes-del-cuerpo.md`.
	const dejarDeEscucharFracturas = Eventos.suscribir('fractura', ({ actor, parte }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (!actor.posicion || !elJugadorSeEntera(undefined, actor, Mapa.obtenerTile(actor.posicion))) return;
		const texto = textoDeFractura(actor, parte, player);
		agregarMensajeALaConsola(actor === player
			? MensajeConsola.resaltado([texto, comoSeTrata(IDS_EFECTOS.fractura)].filter(Boolean).join(' '), [], { color: COLORES_CONSOLA.malo, fontWeight: 'bold' })
			: MensajeConsola.resaltado(texto, [resalteDeActor(actor, player)], { color: COLORES_DE_ATAQUE.ajeno }));
	});
	const dejarDeEscucharParalizados = Eventos.suscribir('paralizado', ({ actor }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor === player) agregarMensajeALaConsola(MensajeConsola.resaltado(TEXTO_PARALIZADO, [], { color: COLORES_CONSOLA.malo }));
	});
	return () => {
		dejarDeEscucharFracturas();
		dejarDeEscucharParalizados();
		dejarDeEscucharAtaques();
		dejarDeEscucharMuertes();
	};
}

/** Lo que dice la consola cuando el dolor le hace perder el turno (DLR-3 de `specs/archivo/50-partes-del-cuerpo.md`). */
export const TEXTO_PARALIZADO = 'The pain is too much. You can\'t move.';

/** `Your right arm is broken!`, `The goblin's leg breaks.` (PCI-3). */
export function textoDeFractura(actor: Entidad, id: string, jugador: Entidad | null): string {
	const parte = parteDe(actor, id);
	const nombre = parte?.nombre ?? id;
	if (actor === jugador) return `Your ${ nombre } ${ parte?.enPlural ? 'are' : 'is' } broken!`;
	return `The ${ actor.nombreComp.nombre }'s ${ parte?.miembro?.nombre ?? nombre } ${ parte?.enPlural ? 'break' : 'breaks' }.`;
}

/** El objetivo con la parte golpeada: `your left leg`, `the goblin in the head`; sin parte, `you` o `the goblin`. */
function enObjetivo(objetivo: Entidad, idParte: string | undefined, jugador: Entidad | null): string {
	const parte = parteDe(objetivo, idParte)?.nombre;
	if (objetivo === jugador) return parte ? `your ${ parte }` : 'you';
	return `the ${ objetivo.nombreComp.nombre }${ parte ? ` in the ${ parte }` : '' }`;
}

/** Cómo se dice el golpe de otro: el de los datos si ataca con lo natural (`bites`), o `hits`. */
function verboDelGolpe(atacante: Entidad): string {
	return (!itemEn(atacante, 'manoPrincipal') && atacante.combateComp?.verbo) || 'hits';
}

type DatosDelTexto = Pick<EventosDeJuego['ataque'], 'atacante' | 'objetivo' | 'acerto' | 'critico' | 'daño' | 'tipo' | 'proyectil' | 'aTraicion' | 'parte'>;

/**
 * `You hit the goblin: 3 damage.`, `The goblin misses you.`, `Critical! The goblin hits the zombie: 8 damage.`... A
 * distancia (DII-3 de `specs/archivo/13-ataques-a-distancia.md`): `You shoot the goblin: 4 damage.`, `You shoot at the goblin and
 * miss.`, `The goblin throws a stone at you: 2 damage.`... El golpe a traición (SIGI-6 de `specs/archivo/39-sigilo.md`), que siempre es crítico, lo dice
 * en lugar de `Critical!`: `You sneak attack the goblin: 8 damage.` El de un emboscador (IAE-3 de `specs/archivo/51-ia-tactica.md`),
 * `Ambush! The giant spider bites you: 8 damage.` Si se sabe en qué parte pegó, la dice (PCI-3 de
 * `specs/archivo/50-partes-del-cuerpo.md`): `You hit the goblin in the head: 3 damage.`, `The wolf bites your left leg: 4 damage.`
 */
export function textoDeAtaque(datos: DatosDelTexto, jugador: Entidad | null): string {
	const { atacante, objetivo, acerto, critico, daño, tipo, aTraicion, parte } = datos;
	if (tipo !== 'cuerpoACuerpo') {
		return `${ critico ? 'Critical! ' : '' }${ fraseADistancia(datos, jugador) }.`;
	}
	const nombreAtacante = atacante.nombreComp.nombre;
	const nombreObjetivo = objetivo.nombreComp.nombre;
	const golpeado = enObjetivo(objetivo, parte, jugador);
	let frase: string;
	if (atacante === jugador) {
		frase = !acerto ? `You miss the ${ nombreObjetivo }`
			: `You ${ aTraicion ? 'sneak attack' : 'hit' } ${ golpeado }${ daño > 0 ? `: ${ daño } damage` : ', but you do no damage' }`;
	} else if (objetivo === jugador) {
		frase = !acerto ? `The ${ nombreAtacante } misses you`
			: `The ${ nombreAtacante } ${ verboDelGolpe(atacante) } ${ golpeado }${ daño > 0 ? `: ${ daño } damage` : ', but does no damage' }`;
	} else {
		frase = !acerto ? `The ${ nombreAtacante } misses the ${ nombreObjetivo }`
			: `The ${ nombreAtacante } ${ verboDelGolpe(atacante) } ${ golpeado }${ daño > 0 ? `: ${ daño } damage` : ', but does no damage' }`;
	}
	if (aTraicion && atacante !== jugador) return `Ambush! ${ frase }.`;
	return `${ critico && !aTraicion ? 'Critical! ' : '' }${ frase }.`;
}

/** La frase de un disparo o de un item arrojado, sin el punto final. */
function fraseADistancia({ atacante, objetivo, acerto, daño, tipo, proyectil, parte }: DatosDelTexto, jugador: Entidad | null): string {
	const esElAtacante = atacante === jugador;
	const sujeto = esElAtacante ? 'You' : `The ${ atacante.nombreComp.nombre }`;
	const aQuien = enObjetivo(objetivo, undefined, jugador);
	const golpeado = enObjetivo(objetivo, parte, jugador);
	const verbo = tipo === 'disparo' ? 'shoot' : 'throw';
	const conjugado = esElAtacante ? verbo : `${ verbo }s`;
	const que = tipo === 'arrojar' ? `${ conArticulo(proyectil?.nombreComp.nombre ?? 'something') } ` : '';
	if (!acerto) {
		const falla = esElAtacante ? 'miss' : 'misses';
		return `${ sujeto } ${ conjugado } ${ que }at ${ aQuien } and ${ falla }`;
	}
	// Disparar le pega al objetivo (`shoots the goblin`); arrojar, lanza algo hacia él (`throws a stone at the goblin`).
	const accion = tipo === 'disparo' ? `${ sujeto } ${ conjugado } ${ golpeado }` : `${ sujeto } ${ conjugado } ${ que }at ${ golpeado }`;
	if (daño > 0) return `${ accion }: ${ daño } damage`;
	return `${ accion }, but ${ esElAtacante ? 'you do' : 'does' } no damage`;
}

/** `a stone`, `an arrow`. */
function conArticulo(nombre: string): string {
	return `${ /^[aeiou]/i.test(nombre) ? 'an' : 'a' } ${ nombre }`;
}

function crearMensajeDeAtaque(ataque: EventosDeJuego['ataque']): MensajeConsola {
	const jugador = useStore.getState().player;
	let color = COLORES_DE_ATAQUE.ajeno;
	if (ataque.atacante === jugador) color = COLORES_DE_ATAQUE.hecho;
	else if (ataque.objetivo === jugador) color = COLORES_DE_ATAQUE.recibido;
	// Los nombres en el color de su actitud, el daño en el del hecho o el recibido y lo arrojado en el de los items (COLC-2).
	const resaltes = [
		resalteDeActor(ataque.atacante, jugador),
		resalteDeActor(ataque.objetivo, jugador),
		resalteDeDaño(ataque.daño, ataque.atacante === jugador, ataque.objetivo === jugador),
		ataque.tipo === 'arrojar' ? resalteDeItem(ataque.proyectil?.nombreComp.nombre) : null,
	];
	const texto = [textoDeAtaque(ataque, jugador), textoDeLoQueResiste(ataque, jugador), textoDeHeridas(ataque, jugador)].filter(Boolean).join(' ');
	return MensajeConsola.resaltado(texto, resaltes, { color, fontWeight: ataque.critico ? 'bold' : undefined });
}

/**
 * Por qué el golpe hizo tan poco (CRU-2 de `specs/archivo/61-criaturas.md`): `Your sword passes through the wraith!` si casi nada lo lastima, o
 * `The skeleton shrugs off the blow.` si resiste ese tipo de daño. Sin nada de eso, nada.
 */
export function textoDeLoQueResiste(
	{ atacante, objetivo, arma, proyectil, resistido, atraviesa }: Pick<EventosDeJuego['ataque'], 'atacante' | 'objetivo' | 'arma' | 'proyectil' | 'resistido' | 'atraviesa'>,
	jugador: Entidad | null
): string | undefined {
	if (objetivo === jugador) return undefined;
	const alObjetivo = `the ${ objetivo.nombreComp.nombre }`;
	if (atraviesa) {
		const conQue = (proyectil ?? arma)?.nombreComp.nombre;
		if (atacante === jugador) return conQue ? `Your ${ conQue } passes through ${ alObjetivo }!` : `Your fists pass through ${ alObjetivo }!`;
		return `The blow passes through ${ alObjetivo }!`;
	}
	return resistido ? `The ${ objetivo.nombreComp.nombre } shrugs off the blow.` : undefined;
}

/**
 * Lo que le hizo el golpe a otro actor además del daño (HERI-4 de `specs/archivo/19-heridas-y-enfermedades.md`): `The goblin is bleeding
 * and wounded.` Los del jugador los avisa `mensajesDeEfectos`, con su tratamiento.
 */
export function textoDeHeridas({ objetivo, efectos }: Pick<EventosDeJuego['ataque'], 'objetivo' | 'efectos'>, jugador: Entidad | null): string | undefined {
	if (objetivo === jugador || !efectos?.length) return undefined;
	const nombres = efectos.map((id) => Efectos.obtener(id).nombre);
	const lista = nombres.length === 1 ? nombres[0] : `${ nombres.slice(0, -1).join(', ') } and ${ nombres[nombres.length - 1] }`;
	return `The ${ objetivo.nombreComp.nombre } is ${ lista }.`;
}

/** El jugador participa en el combate o ve el tile donde pasa. */
function elJugadorSeEntera(atacante: Entidad | undefined, objetivo: Entidad, tile: Tile): boolean {
	const jugador = useStore.getState().player;
	if (!jugador) return false;
	return atacante === jugador || objetivo === jugador || !!jugador.visionComp?.tilesVisibles?.has(tile);
}

/**
 * `You kill the goblin!`, `The goblin kills you!`, `The goblin kills the zombie!` y, sin atacante, `You died: poisoned.` o
 * `The goblin dies: poisoned.` La del jugador, en rojo y en negrita; los nombres, en el color de su actitud (COLC-2).
 */
export function textoDeMuerte({ atacante, objetivo, causa }: Pick<EventosDeJuego['muerte'], 'atacante' | 'objetivo' | 'causa'>, jugador: Entidad | null): string {
	const porque = causa ? `: ${ causa }` : '';
	if (!atacante) return objetivo === jugador ? `You died${ porque }.` : `The ${ objetivo.nombreComp.nombre } dies${ porque }.`;
	if (atacante === jugador) return `You kill the ${ objetivo.nombreComp.nombre }!`;
	return `The ${ atacante.nombreComp.nombre } kills ${ objetivo === jugador ? 'you' : `the ${ objetivo.nombreComp.nombre }` }!`;
}

function crearMensajeDeMuerte(muerte: EventosDeJuego['muerte']): MensajeConsola {
	const jugador = useStore.getState().player;
	const texto = textoDeMuerte(muerte, jugador);
	if (muerte.objetivo === jugador) {
		return MensajeConsola.resaltado(texto, [resalteDeActor(muerte.atacante, jugador)], { color: COLORES_CONSOLA.muerte, fontWeight: 'bold' });
	}
	const color = muerte.atacante === jugador ? COLORES_DE_ATAQUE.hecho : COLORES_DE_ATAQUE.ajeno;
	return MensajeConsola.resaltado(texto, [resalteDeActor(muerte.atacante, jugador), resalteDeActor(muerte.objetivo, jugador)], { color });
}
