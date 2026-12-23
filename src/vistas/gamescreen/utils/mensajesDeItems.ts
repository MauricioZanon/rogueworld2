import { VerboDeUso } from '../../../datos/esquemas/componentes';
import { contenedorDe } from '../../../entidades/contenedores';
import { estaRoto, textoDeRoto } from '../../../entidades/durabilidad';
import { itemEn } from '../../../entidades/equipo';
import { parteDe } from '../../../entidades/cuerpo';
import Definiciones from '../../../entidades/Definiciones';
import Entidad from '../../../entidades/Entidad';
import type Item from '../../../entidades/Item';
import Mapa from '../../../mapa/Mapa';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { resalte, resalteDeActor, resalteDeItem } from './coloresDeConsola';
import { COLORES_CONSOLA, MensajeConsola, Resalte } from './MensajeConsola';

/** El verbo de cada uso en segunda persona, para la consola (`You eat: bread.`). */
const VERBOS_EN_SEGUNDA_PERSONA: Record<VerboDeUso, string> = { comer: 'You eat', beber: 'You drink', usar: 'You use' };
/** El verbo de cada uso en tercera persona, para lo que usan los demás (`The goblin drinks a healing potion.`). */
const VERBOS_EN_TERCERA_PERSONA: Record<VerboDeUso, string> = { comer: 'eats', beber: 'drinks', usar: 'uses' };

/**
 * Publica en la consola los items que recoge y suelta el jugador, con la cantidad que movió, lo que se pone y se quita
 * (EQI-5) y lo que come, bebe o usa, con la vida que recupera, redondeada (USOI-5). De los demás actores, solo lo que usan
 * y si el jugador los ve (IAI-1 de `specs/archivo/14-ia-ampliada.md`): `The goblin drinks a healing potion.`, `The goblin shaman uses a
 * healing herb on the goblin.`
 * También cuando llena un frasco o siembra. Y lo que se le gasta, se le rompe y repara (DUI-4 de `specs/archivo/54-desgaste-y-reparacion.md`), y que ataca con el arma rota (DUG-3).
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharItems(): () => void {
	// Con un contenedor, lo nombran (CTI-5 de `specs/archivo/24-contenedores.md`): `You take from the wooden chest: bread.`
	const dejarDeEscucharRecoger = Eventos.suscribir('recoger', ({ actor, item, cantidad, tile }) => {
		const contenedor = contenedorDe(tile);
		const verbo = contenedor ? `You take from the ${ contenedor.nombreComp.nombre }` : 'You pick up';
		avisarSiEsElJugador(actor, `${ verbo }: ${ item.nombreConCantidad(cantidad) }.`, [resalteDeItem(item.nombreConCantidad(cantidad))]);
	});
	const dejarDeEscucharSoltar = Eventos.suscribir('soltar', ({ actor, item, cantidad, tile }) => {
		const contenedor = contenedorDe(tile);
		const verbo = contenedor ? `You put in the ${ contenedor.nombreComp.nombre }` : 'You drop';
		avisarSiEsElJugador(actor, `${ verbo }: ${ item.nombreConCantidad(cantidad) }.`, [resalteDeItem(item.nombreConCantidad(cantidad))]);
	});
	const dejarDeEscucharEquipar = Eventos.suscribir('equipar', ({ actor, item, quitados }) => {
		const nombres = quitados.map((quitado) => quitado.nombreComp.nombre).join(', ');
		avisarSiEsElJugador(actor, `You equip: ${ item.nombreComp.nombre }${ nombres ? ` (you remove: ${ nombres })` : '' }.`,
			[item, ...quitados].map((uno) => resalteDeItem(uno.nombreComp.nombre)));
	});
	const dejarDeEscucharDesequipar = Eventos.suscribir('desequipar', ({ actor, item }) => {
		avisarSiEsElJugador(actor, `You remove: ${ item.nombreComp.nombre }.`, [resalteDeItem(item.nombreComp.nombre)]);
	});
	const dejarDeEscucharUsar = Eventos.suscribir('usar', ({ actor, item, verbo, curado, objetivo, parte }) => {
		const { player } = useStore.getState();
		if (actor !== player) {
			avisarSiLoVe(actor, textoDeUsoAjeno(actor, item, verbo, objetivo),
				[resalteDeActor(actor, player), resalteDeActor(objetivo, player), resalteDeItem(item.nombreConCantidad(1))]);
			return;
		}
		// `You use: bandage, on your left arm.` (PCI-3 de `specs/archivo/50-partes-del-cuerpo.md`).
		const enLaParte = parte && !objetivo ? `, on your ${ parteDe(actor, parte)?.nombre ?? parte }` : '';
		const vida = Math.round(curado);
		const recupera = vida > 0 ? ` You recover ${ vida } health.` : '';
		avisarSiEsElJugador(actor, `${ VERBOS_EN_SEGUNDA_PERSONA[verbo] }: ${ item.nombreConCantidad(1) }${ enLaParte }.${ recupera }`,
			[resalteDeItem(item.nombreConCantidad(1)), resalte(`${ vida } health`, COLORES_CONSOLA.curacion)]);
	});
	// Lo que arroja a alguien lo cuenta el mensaje del ataque; a un tile vacío, este.
	const dejarDeEscucharArrojar = Eventos.suscribir('arrojar', ({ actor, item, objetivo }) => {
		if (!objetivo) avisarSiEsElJugador(actor, `You throw the ${ item.nombreComp.nombre }.`, [resalteDeItem(item.nombreComp.nombre)]);
	});
	const nombreResaltado = (item: Item): (Resalte | null)[] => [resalteDeItem(item.nombreComp.nombre)];
	const dejarDeEscucharGastado = Eventos.suscribir('itemGastado', ({ item, dueño }) => {
		avisarSiEsElJugador(dueño, `Your ${ item.nombreComp.nombre } is wearing out.`, nombreResaltado(item));
	});
	const dejarDeEscucharRoto = Eventos.suscribir('itemRoto', ({ item, dueño }) => {
		avisarSiEsElJugador(dueño, `Your ${ item.nombreComp.nombre } breaks!`, nombreResaltado(item));
	});
	const dejarDeEscucharReparado = Eventos.suscribir('reparado', ({ actor, item }) => {
		avisarSiEsElJugador(actor, `You repair the ${ item.nombreComp.nombre }.`, nombreResaltado(item));
	});
	const dejarDeEscucharAtaque = Eventos.suscribir('ataque', ({ atacante, tipo }) => {
		const arma = itemEn(atacante, 'manoPrincipal');
		if (tipo === 'cuerpoACuerpo' && estaRoto(arma)) avisarSiEsElJugador(atacante, textoDeRoto(arma), nombreResaltado(arma));
	});
	// AGRU-3 de `specs/archivo/55-agricultura-y-conservacion.md`: `You fill the flask: flask of unboiled water.`
	const dejarDeEscucharLlenar = Eventos.suscribir('llenar', ({ actor, id, enElSuelo }) => {
		const { nombre } = Definiciones.obtener(id).nombreComp;
		const suelo = enElSuelo ? ' You can\'t carry it: it\'s on the ground.' : '';
		avisarSiEsElJugador(actor, `You fill the flask: ${ nombre }.${ suelo }`, [resalteDeItem(nombre)]);
	});
	const dejarDeEscucharSembrar = Eventos.suscribir('sembrar', ({ actor, item }) => {
		avisarSiEsElJugador(actor, `You sow: ${ item.nombreConCantidad(1) }.`, [resalteDeItem(item.nombreConCantidad(1))]);
	});
	return () => {
		dejarDeEscucharLlenar();
		dejarDeEscucharSembrar();
		dejarDeEscucharGastado();
		dejarDeEscucharRoto();
		dejarDeEscucharReparado();
		dejarDeEscucharAtaque();
		dejarDeEscucharArrojar();
		dejarDeEscucharUsar();
		dejarDeEscucharRecoger();
		dejarDeEscucharSoltar();
		dejarDeEscucharEquipar();
		dejarDeEscucharDesequipar();
	};
}

/** Con los items (y la vida que recupera) resaltados (COLC-3 de `specs/archivo/mejoras-de-interfaz.md`). */
function avisarSiEsElJugador(actor: Entidad, texto: string, resaltes: (Resalte | null)[]): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	if (actor === player) {
		agregarMensajeALaConsola(MensajeConsola.resaltado(texto, resaltes));
	}
}

/** Lo que usa otro actor: `The goblin eats a berry.` o, en otro, `The goblin shaman uses a healing herb on the goblin.` */
function textoDeUsoAjeno(actor: Entidad, item: Item, verbo: VerboDeUso, objetivo?: Entidad): string {
	const que = item.nombreComp.incontable ? item.nombreConCantidad(1) : conArticulo(item.nombreConCantidad(1));
	if (!objetivo) return `The ${ actor.nombreComp.nombre } ${ VERBOS_EN_TERCERA_PERSONA[verbo] } ${ que }.`;
	const enQuien = objetivo === useStore.getState().player ? 'you' : `the ${ objetivo.nombreComp.nombre }`;
	return `The ${ actor.nombreComp.nombre } uses ${ que } on ${ enQuien }.`;
}

/** `a berry`, `an antidote`. */
function conArticulo(nombre: string): string {
	return `${ /^[aeiou]/i.test(nombre) ? 'an' : 'a' } ${ nombre }`;
}

/** Avisa si el jugador ve el tile del actor. */
function avisarSiLoVe(actor: Entidad, texto: string, resaltes: (Resalte | null)[]): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	if (!actor.posicion || !player?.visionComp?.tilesVisibles?.has(Mapa.obtenerTile(actor.posicion))) return;
	agregarMensajeALaConsola(MensajeConsola.resaltado(texto, resaltes));
}
