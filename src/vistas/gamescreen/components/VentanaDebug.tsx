import React, { useState } from 'react';
import Actor from '../../../entidades/Actor';
import { nombreDeLaReceta } from '../../../entidades/crafteo/crafteo';
import { conoceReceta } from '../../../entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../../entidades/crafteo/RegistroDeRecetas';
import {
	ESTADOS_DE_DEBUG, REPUTACION_MAXIMA, REPUTACION_MINIMA, cambiarEstadoDeIA, definicionesDeActores, fijarReputacion, matar, matarEnemigosVisibles, quitarDelMundo
} from '../../../entidades/debug/actores';
import { fijarLealtad, LEALTAD_MAXIMA, motivoParaUnirSinReglas, unirSinReglas } from '../../../entidades/debug/seguidores';
import { invulnerabilidadPrendida, usarInvulnerabilidad } from '../../../entidades/debug/interruptores';
import { CANTIDAD_MAXIMA, aprenderHechizosSinReglas, aprenderRecetasSinReglas, darItem, darItemsDelClaro, definicionesDeItems, quitarItem } from '../../../entidades/debug/items';
import { ATRIBUTO_MAXIMO, ATRIBUTO_MINIMO, alternarTrait, atributoBase, curarDelTodo, fijarAtributo, fijarMana, fijarSalud, revivir } from '../../../entidades/debug/jugador';
import {
	HORAS_MAXIMAS, adelantarHastaLaHora, adelantarHoras, cambiarDeNivel, dondeEsta, irALaLocacion, locacionesCercanas, nombreReal, revelarMapa, sePuedeElegirLaVariante, teletransportar
} from '../../../entidades/debug/mundo';
import { parteDe, partesDe } from '../../../entidades/cuerpo';
import { Efectos } from '../../../entidades/efectos/Efectos';
import { RegistroDeEfectos } from '../../../entidades/efectos/RegistroDeEfectos';
import { Facciones, sonEnemigos } from '../../../entidades/Facciones';
import { Mana } from '../../../entidades/magia/mana';
import { conoceHechizo } from '../../../entidades/magia/conocimiento';
import { RegistroDeHechizos } from '../../../entidades/magia/RegistroDeHechizos';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { reputacionCon } from '../../../entidades/reputacion';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { NIVEL_MAXIMO_DE_SKILL, Skills } from '../../../entidades/skills/Skills';
import { ATRIBUTOS, Atributo, NOMBRES_DE_ATRIBUTOS } from '../../../entidades/stats/tipos';
import { Stats } from '../../../entidades/stats/stats';
import { RegistroDeTraits } from '../../../entidades/traits/RegistroDeTraits';
import { Locacion, locacionDeLaRegion } from '../../../mapa/locaciones/locaciones';
import { IDS_DE_TIEMPO, IdTiempo, TIPOS_DE_TIEMPO, forzarTiempo, tiempoForzado } from '../../../mapa/meteorologia/meteorologia';
import { PosicionLocal } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { actualizarVision } from '../../../utils/FOV/FOV';
import { Partida } from '../../../utils/partida/Partida';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import ListaFiltrable, { OpcionFiltrable } from '../../componentes/ListaFiltrable';
import SelectorDeNumero from '../../componentes/SelectorDeNumero';
import { useTeclado } from '../../componentes/useTeclado';
import Ventana from '../../componentes/Ventana';
import {
	actorInspeccionado, avisarDebug, cerrarDebug, empezarCursorDebug, jugadorDelDebug, volverAlDebug
} from '../controllers/controlDebug';
import { TECLA_SALIR, comandoDeTecla } from '../controllers/teclas';

/**
 * Un paso del menú de debug: la lista principal (o el inspector de un actor) y lo que pide cada herramienta. Los de vida y
 * efectos son del objetivo: el actor inspeccionado o el jugador.
 */
type Paso =
	| { tipo: 'principal' }
	| { tipo: 'salud' }
	| { tipo: 'atributos' }
	| { tipo: 'atributo'; atributo: Atributo }
	| { tipo: 'skills' }
	| { tipo: 'skill'; id: string }
	| { tipo: 'necesidades' }
	| { tipo: 'necesidad'; id: string }
	| { tipo: 'minutos'; id: string }
	| { tipo: 'mana' }
	| { tipo: 'efectos' }
	| { tipo: 'traits' }
	| { tipo: 'items' }
	| { tipo: 'cantidad'; id: string }
	| { tipo: 'destino'; id: string; cantidad: number }
	| { tipo: 'quitarItem' }
	| { tipo: 'recetas' }
	| { tipo: 'hechizos' }
	| { tipo: 'locaciones' }
	| { tipo: 'variante'; locacion: Locacion }
	| { tipo: 'horas' }
	| { tipo: 'hora' }
	| { tipo: 'clima' }
	| { tipo: 'actores' }
	| { tipo: 'reputacion' }
	| { tipo: 'faccion'; id: string }
	| { tipo: 'estadoIA' }
	| { tipo: 'lealtad' };

/** Una opción de una lista del menú con lo que hace al elegirla. */
type Herramienta = OpcionFiltrable & { hacer: () => void };

const NOMBRES_DE_ESTADOS: Record<string, string> = { idle: 'Idle', combat: 'Combat', searching: 'Searching', flee: 'Flee' };

function siONo(valor: boolean): string {
	return valor ? 'on' : 'off';
}

/** Escape vuelve un paso atrás en vez de cerrar la ventana. Se monta después del contenido: recibe las teclas antes. */
function AtrasConEscape({ alVolver }: { alVolver: () => void }): null {
	useTeclado((evento) => {
		if (evento.key !== TECLA_SALIR) return false;
		alVolver();
		return true;
	});
	return null;
}

/** Una lista de herramientas: elegir una la hace. */
function ListaDeHerramientas({ etiqueta, herramientas, filtrable = false }: { etiqueta: string; herramientas: Herramienta[]; filtrable?: boolean }): React.JSX.Element {
	const elegir = (opcion: Opcion): void => herramientas.find(({ id }) => id === opcion.id)?.hacer();
	return filtrable
		? <ListaFiltrable etiqueta={ etiqueta } opciones={ herramientas } alElegir={ elegir } />
		: <ListaDeOpciones etiqueta={ etiqueta } opciones={ herramientas } alElegir={ elegir } />;
}

/**
 * El menú de debug (spec `specs/archivo/menu-de-debug.md`), solo en desarrollo: las herramientas por sección (DBG-3) y, con `actor`, el
 * inspector del actor en esa posición (DBGA-2). Cada herramienta cambia el estado al momento, con el juego en pausa, y deja una
 * línea `[debug]` en la consola. Como lo que cambia vive fuera de React, se vuelve a dibujar después de cada cambio.
 */
export default function VentanaDebug({ actor }: { actor?: PosicionLocal }): React.JSX.Element {

	const [paso, setPaso] = useState<Paso>({ tipo: 'principal' });
	const [, setVersion] = useState(0);
	const verTodo = useStore((state) => state.verTodo);
	const jugador = jugadorDelDebug();
	const inspeccionado = actor ? actorInspeccionado(actor) : null;
	const objetivo: Actor = inspeccionado ?? jugador;

	function refrescar(): void {
		setVersion((version) => version + 1);
	}

	function ir(nuevo: Paso): void {
		setPaso(nuevo);
	}

	function volver(): void {
		setPaso({ tipo: 'principal' });
		refrescar();
	}

	/** Lleva al jugador a la locación, con esa variante si todavía no se construyó, y cierra la ventana. */
	function irA(locacion: Locacion, variante?: string | null): void {
		const llego = irALaLocacion(jugador, locacion, variante);
		const nombre = nombreReal(locacionDeLaRegion(locacion.region));
		avisarDebug(llego ? `Teleported to the ${ nombre }.` : 'There\'s nowhere to stand there.');
		cerrarDebug();
	}

	/** Deja el aviso en la consola y vuelve a la lista principal. */
	function hecho(texto: string): void {
		avisarDebug(texto);
		volver();
	}

	/** El reloj saltó o el jugador se movió: la luz y lo que ve cambian. */
	function actualizarLaVista(): void {
		if (!EventManager.partidaTerminada()) actualizarVision(jugador);
	}

	function principalDelJugador(): Herramienta[] {
		const muerto = EventManager.partidaTerminada();
		const jugador_ = 'Player';
		const items = 'Items & knowledge';
		const mundo = 'World & time';
		const actores = 'Actors';
		return [
			{ id: 'curar', grupo: jugador_, texto: 'Full heal', hacer: () => {
				curarDelTodo(jugador);
				hecho('Fully healed.');
			} },
			{ id: 'revivir', grupo: jugador_, texto: 'Revive', motivo: muerto ? undefined : 'You are alive.', hacer: () => {
				if (!revivir(jugador)) return hecho('There\'s nowhere to stand near where you died.');
				Partida.alRevivir();
				useStore.getState().setPartidaTerminada(false);
				hecho('Revived.');
			} },
			{ id: 'invulnerable', grupo: jugador_, texto: `Invulnerable: ${ siONo(invulnerabilidadPrendida()) }`, hacer: () => {
				usarInvulnerabilidad(!invulnerabilidadPrendida());
				hecho(`Invulnerable: ${ siONo(invulnerabilidadPrendida()) }.`);
			} },
			{ id: 'salud', grupo: jugador_, texto: 'Set health…', hacer: () => ir({ tipo: 'salud' }) },
			{ id: 'atributos', grupo: jugador_, texto: 'Attributes…', hacer: () => ir({ tipo: 'atributos' }) },
			{ id: 'skills', grupo: jugador_, texto: 'Skills…', hacer: () => ir({ tipo: 'skills' }) },
			{ id: 'necesidades', grupo: jugador_, texto: 'Needs…', hacer: () => ir({ tipo: 'necesidades' }) },
			{ id: 'mana', grupo: jugador_, texto: 'Mana…', hacer: () => ir({ tipo: 'mana' }) },
			{ id: 'efectos', grupo: jugador_, texto: 'Effects…', hacer: () => ir({ tipo: 'efectos' }) },
			{ id: 'traits', grupo: jugador_, texto: 'Traits…', hacer: () => ir({ tipo: 'traits' }) },
			{ id: 'items', grupo: items, texto: 'Spawn item…', hacer: () => ir({ tipo: 'items' }) },
			{ id: 'quitarItem', grupo: items, texto: 'Remove item…', hacer: () => ir({ tipo: 'quitarItem' }) },
			{ id: 'itemsDelClaro', grupo: items, texto: 'Give the old starting items', hacer: () => {
				const dados = darItemsDelClaro(jugador);
				hecho(`Got the old starting items: ${ dados.length } kinds.`);
			} },
			{ id: 'recetas', grupo: items, texto: 'Learn recipe…', hacer: () => ir({ tipo: 'recetas' }) },
			{ id: 'todasLasRecetas', grupo: items, texto: 'Learn all recipes', hacer: () => {
				hecho(`Learned ${ aprenderRecetasSinReglas(jugador).length } recipes.`);
			} },
			{ id: 'hechizos', grupo: items, texto: 'Learn spell…', hacer: () => ir({ tipo: 'hechizos' }) },
			{ id: 'todosLosHechizos', grupo: items, texto: 'Learn all spells', hacer: () => {
				hecho(`Learned ${ aprenderHechizosSinReglas(jugador).length } spells.`);
			} },
			{ id: 'teletransportar', grupo: mundo, texto: 'Teleport (choose a place)…', hacer: () => empezarCursorDebug({ tipo: 'teletransportar' }) },
			{ id: 'locaciones', grupo: mundo, texto: 'Teleport to a location…', hacer: () => ir({ tipo: 'locaciones' }) },
			{ id: 'subir', grupo: mundo, texto: 'Level up', motivo: jugador.posicion.cz === 0 ? 'You are on the surface.' : undefined, hacer: () => {
				hecho(cambiarDeNivel(jugador, -1) ? `Now on level ${ jugador.posicion.cz }.` : 'There\'s nowhere to stand up there.');
			} },
			{ id: 'bajar', grupo: mundo, texto: 'Level down', hacer: () => {
				hecho(cambiarDeNivel(jugador, 1) ? `Now on level ${ jugador.posicion.cz }.` : 'There\'s nowhere to stand down there.');
			} },
			{ id: 'revelar', grupo: mundo, texto: 'Reveal map', hacer: () => {
				revelarMapa(jugador);
				hecho('Revealed the map around you.');
			} },
			{ id: 'verTodo', grupo: mundo, texto: `See everything: ${ siONo(verTodo) }`, hacer: () => {
				useStore.getState().setVerTodo(!verTodo);
				hecho(`See everything: ${ siONo(!verTodo) }.`);
			} },
			{ id: 'horas', grupo: mundo, texto: 'Advance time…', hacer: () => ir({ tipo: 'horas' }) },
			{ id: 'hora', grupo: mundo, texto: 'Set time of day…', hacer: () => ir({ tipo: 'hora' }) },
			{ id: 'clima', grupo: mundo, texto: `Weather: ${ nombreDelClima(tiempoForzado()) }…`, hacer: () => ir({ tipo: 'clima' }) },
			{ id: 'dondeEstoy', grupo: mundo, texto: 'Where am I', hacer: () => {
				dondeEsta(jugador).forEach(avisarDebug);
				volver();
			} },
			{ id: 'actores', grupo: actores, texto: 'Spawn actor…', hacer: () => ir({ tipo: 'actores' }) },
			{ id: 'elegirActor', grupo: actores, texto: 'Select actor…', hacer: () => empezarCursorDebug({ tipo: 'elegirActor' }) },
			{ id: 'matarEnemigos', grupo: actores, texto: 'Kill visible enemies', hacer: () => {
				hecho(`Killed ${ matarEnemigosVisibles(jugador) } enemies.`);
			} },
			{ id: 'reputacion', grupo: actores, texto: 'Reputation…', hacer: () => ir({ tipo: 'reputacion' }) },
		];
	}

	/** El inspector del actor elegido (DBGA-2): su estado y sus herramientas. */
	function principalDelActor(elegido: Actor): Herramienta[] {
		const nombre = elegido.nombreComp.nombre;
		return [
			{ id: 'matar', texto: 'Kill', hacer: () => {
				matar(elegido);
				avisarDebug(`Killed ${ nombre }.`);
				volverAlDebug();
			} },
			{ id: 'quitar', texto: 'Remove', hacer: () => {
				quitarDelMundo(elegido);
				avisarDebug(`Removed ${ nombre }.`);
				volverAlDebug();
			} },
			{ id: 'curar', texto: 'Full heal', hacer: () => {
				curarDelTodo(elegido);
				hecho(`Fully healed ${ nombre }.`);
			} },
			{ id: 'salud', texto: 'Set health…', hacer: () => ir({ tipo: 'salud' }) },
			{ id: 'estadoIA', texto: 'AI state…', motivo: elegido.aiComp ? undefined : 'It has no AI.', hacer: () => ir({ tipo: 'estadoIA' }) },
			{ id: 'efectos', texto: 'Effects…', hacer: () => ir({ tipo: 'efectos' }) },
			{ id: 'seguir', texto: 'Make it follow you', motivo: motivoParaUnirSinReglas(elegido, jugador), hacer: () => {
				unirSinReglas(elegido, jugador);
				hecho(`${ nombre } follows you.`);
			} },
			{ id: 'lealtad', texto: 'Loyalty…', motivo: elegido.seguidor ? undefined : 'It follows no one.', hacer: () => ir({ tipo: 'lealtad' }) },
			{ id: 'aca', texto: 'Teleport here', hacer: () => {
				avisarDebug(teletransportar(jugador, elegido.posicion) ? `Teleported next to ${ nombre }.` : 'There\'s nowhere to stand near it.');
				cerrarDebug();
			} },
		];
	}

	/** Lo que se sabe del actor inspeccionado. */
	function datosDelActor(elegido: Actor): string[] {
		const ia = elegido.aiComp;
		const { cx, cy, cz, tx, ty } = elegido.posicion;
		const salud = elegido.statsComp?.salud;
		return [
			`${ elegido.idDefinicion } #${ elegido.idInstancia } at ${ cx }, ${ cy }, ${ cz } · ${ tx }, ${ ty }`,
			salud ? `Health ${ Math.ceil(salud.actual) } / ${ Stats.valor(elegido, 'saludMaxima') }` : 'No health',
			`Faction: ${ elegido.faccion ?? 'none' }${ sonEnemigos(jugador, elegido) ? ' (enemy)' : '' }`,
			ia ? `AI: ${ ia.estadoActual } (${ ia.idle }), next turn ${ ia.proximoTurno }, ${ EventManager.estaDormido(elegido) ? 'asleep' : 'active' }` : 'No AI',
			`Path: ${ elegido.movimientoComp?.path?.length ?? 0 } steps · Activity: ${ elegido.actividad?.id ?? 'none' }`,
			`Effects: ${ Efectos.activos(elegido).map(({ id }) => id).join(', ') || 'none' }`,
		];
	}

	function contenido(): React.ReactNode {
		switch (paso.tipo) {
			case 'principal': {
				if (actor && !inspeccionado) {
					return <div className="lista-motivo">There is no one there anymore.</div>;
				}
				if (inspeccionado) {
					return (
						<>
							<div className="debug-datos">{ datosDelActor(inspeccionado).map((linea) => <div key={ linea }>{ linea }</div>) }</div>
							<ListaDeHerramientas etiqueta="Actor tools" herramientas={ principalDelActor(inspeccionado) } />
						</>
					);
				}
				return <ListaDeHerramientas etiqueta="Debug tools" herramientas={ principalDelJugador() } />;
			}
			case 'salud': {
				const salud = objetivo.statsComp?.salud;
				return (
					<SelectorDeNumero
						etiqueta="Health"
						minimo={ 1 }
						maximo={ Stats.valor(objetivo, 'saludMaxima') }
						inicial={ Math.ceil(salud?.actual ?? 1) }
						alConfirmar={ (valor) => {
							fijarSalud(objetivo, valor);
							hecho(`Health set to ${ valor }.`);
						} }
						alCancelar={ volver }
					/>
				);
			}
			case 'lealtad':
				return (
					<SelectorDeNumero
						etiqueta="Loyalty"
						minimo={ 1 }
						maximo={ LEALTAD_MAXIMA }
						inicial={ objetivo.seguidor?.lealtad ?? 1 }
						alConfirmar={ (valor) => {
							fijarLealtad(objetivo, valor);
							hecho(`Loyalty set to ${ valor }.`);
						} }
						alCancelar={ volver }
					/>
				);
			case 'atributos':
				return (
					<ListaDeHerramientas etiqueta="Attributes" herramientas={ ATRIBUTOS.map((atributo): Herramienta => ({
						id: atributo,
						texto: `${ NOMBRES_DE_ATRIBUTOS[atributo] }: base ${ atributoBase(jugador, atributo) }, now ${ Stats.valor(jugador, atributo) }`,
						hacer: () => ir({ tipo: 'atributo', atributo }),
					})) } />
				);
			case 'atributo':
				return (
					<SelectorDeNumero
						etiqueta={ `${ NOMBRES_DE_ATRIBUTOS[paso.atributo] } (base)` }
						minimo={ ATRIBUTO_MINIMO }
						maximo={ ATRIBUTO_MAXIMO }
						inicial={ atributoBase(jugador, paso.atributo) }
						alConfirmar={ (valor) => {
							fijarAtributo(jugador, paso.atributo, valor);
							hecho(`${ NOMBRES_DE_ATRIBUTOS[paso.atributo] } base set to ${ valor }.`);
						} }
						alCancelar={ volver }
					/>
				);
			case 'skills':
				return (
					<ListaDeHerramientas filtrable etiqueta="Skills" herramientas={ RegistroDeSkills.todas().map((skill): Herramienta => ({
						id: skill.id,
						texto: `${ skill.nombre }: ${ Skills.nivel(jugador, skill.id) }`,
						busqueda: skill.nombre,
						hacer: () => ir({ tipo: 'skill', id: skill.id }),
					})) } />
				);
			case 'skill': {
				const skill = RegistroDeSkills.obtener(paso.id);
				return (
					<SelectorDeNumero
						etiqueta={ `${ skill.nombre } level` }
						minimo={ 0 }
						maximo={ NIVEL_MAXIMO_DE_SKILL }
						inicial={ Skills.nivel(jugador, paso.id) }
						alConfirmar={ (valor) => {
							Skills.fijarNivel(jugador, paso.id, valor);
							hecho(`${ skill.nombre } set to level ${ valor }.`);
						} }
						alCancelar={ volver }
					/>
				);
			}
			case 'necesidades': {
				const necesidades = Necesidades.de(jugador);
				if (necesidades.length === 0) return <div className="lista-motivo">You have no needs.</div>;
				return (
					<ListaDeHerramientas etiqueta="Needs" herramientas={ necesidades.map((necesidad): Herramienta => ({
						id: necesidad.id,
						texto: `${ necesidad.nombre }: ${ Math.round(Necesidades.carencia(jugador, necesidad.id) ?? 0) } min`,
						hacer: () => ir({ tipo: 'necesidad', id: necesidad.id }),
					})) } />
				);
			}
			case 'necesidad': {
				const necesidad = Necesidades.obtener(paso.id);
				const fijar = (minutos: number) => (): void => {
					Necesidades.fijar(jugador, paso.id, minutos);
					hecho(`${ necesidad.nombre } set to ${ minutos } min.`);
				};
				return (
					<ListaDeHerramientas etiqueta={ necesidad.nombre } herramientas={ [
						{ id: 'cero', texto: 'None (0 min)', hacer: fijar(0) },
						...necesidad.umbrales.map((umbral): Herramienta => ({
							id: umbral.efecto,
							texto: `${ Efectos.obtener(umbral.efecto).nombre } (${ umbral.desde } min)`,
							hacer: fijar(umbral.desde),
						})),
						{ id: 'otro', texto: 'Other amount…', hacer: () => ir({ tipo: 'minutos', id: paso.id }) },
					] } />
				);
			}
			case 'minutos': {
				const necesidad = Necesidades.obtener(paso.id);
				return (
					<SelectorDeNumero
						etiqueta={ `${ necesidad.nombre } (minutes)` }
						minimo={ 0 }
						maximo={ necesidad.muerte.en - 1 }
						inicial={ Math.round(Necesidades.carencia(jugador, paso.id) ?? 0) }
						pasoGrande={ 60 }
						alConfirmar={ (valor) => {
							Necesidades.fijar(jugador, paso.id, valor);
							hecho(`${ necesidad.nombre } set to ${ valor } min.`);
						} }
						alCancelar={ volver }
					/>
				);
			}
			case 'mana':
				return (
					<SelectorDeNumero
						etiqueta="Mana"
						minimo={ 0 }
						maximo={ Mana.maximo(jugador) }
						inicial={ Math.floor(Mana.actual(jugador)) }
						alConfirmar={ (valor) => {
							fijarMana(jugador, valor);
							hecho(`Mana set to ${ valor }.`);
						} }
						alCancelar={ volver }
					/>
				);
			case 'efectos': {
				const activos = Efectos.activos(objetivo);
				return (
					<ListaDeHerramientas filtrable etiqueta="Effects" herramientas={ [
						...activos.map((activo): Herramienta => {
							const efecto = Efectos.obtener(activo.id);
							const enLaParte = activo.parte ? ` on the ${ parteDe(objetivo, activo.parte)?.nombre ?? activo.parte }` : '';
							const queda = activo.restante === undefined ? 'permanent' : `${ Math.ceil(activo.restante / 1000) } s left`;
							return {
								id: `quitar-${ activo.id }${ activo.parte ? `-${ activo.parte }` : '' }`,
								grupo: 'Active (choose to remove)',
								texto: `${ efecto.nombre }${ enLaParte } (${ queda })`,
								busqueda: efecto.nombre,
								hacer: () => {
									if (activo.parte) Efectos.quitar(objetivo, activo.id, { parte: activo.parte });
									else Efectos.quitarSinParte(objetivo, activo.id);
									hecho(`Removed ${ efecto.nombre }${ enLaParte }.`);
								},
							};
						}),
						// Uno de una parte (PCE-1 de `specs/archivo/50-partes-del-cuerpo.md`), en cada una; los que la inutilizan, solo en las que no son vitales.
						...RegistroDeEfectos.todos().flatMap((efecto): Herramienta[] => {
							const partes = efecto.porParte ? partesDe(objetivo).filter(({ vital }) => !vital || !efecto.inutiliza) : [];
							return (partes.length > 0 ? partes : [undefined]).map((parte) => {
								const nombre = `${ efecto.nombre }${ parte ? ` on the ${ parte.nombre }` : '' }`;
								return {
									id: `aplicar-${ efecto.id }${ parte ? `-${ parte.id }` : '' }`,
									grupo: 'Apply',
									texto: nombre,
									hacer: () => {
										Efectos.aplicar(objetivo, efecto.id, { parte: parte?.id });
										hecho(`Applied ${ nombre }.`);
									},
								};
							});
						}),
					] } />
				);
			}
			case 'traits':
				return (
					<ListaDeHerramientas filtrable etiqueta="Traits" herramientas={ RegistroDeTraits.todos().map((trait): Herramienta => ({
						id: trait.id,
						texto: `${ jugador.traits.includes(trait.id) ? '[x]' : '[ ]' } ${ trait.nombre }`,
						busqueda: trait.nombre,
						hacer: () => {
							const tiene = alternarTrait(jugador, trait.id);
							avisarDebug(`${ tiene ? 'Added' : 'Removed' } ${ trait.nombre }.`);
							refrescar();
						},
					})) } />
				);
			case 'items':
				return (
					<ListaDeHerramientas filtrable etiqueta="Items" herramientas={ definicionesDeItems().map((item): Herramienta => ({
						id: item.id,
						texto: `${ item.renderComp?.simbolo ?? '' } ${ item.nombreComp.nombre } (${ item.peso ?? 0 } kg)`,
						busqueda: item.nombreComp.nombre,
						hacer: () => ir({ tipo: 'cantidad', id: item.id }),
					})) } />
				);
			case 'cantidad':
				return (
					<SelectorDeNumero
						etiqueta="How many"
						minimo={ 1 }
						maximo={ CANTIDAD_MAXIMA }
						inicial={ 1 }
						alConfirmar={ (cantidad) => ir({ tipo: 'destino', id: paso.id, cantidad }) }
						alCancelar={ volver }
					/>
				);
			case 'destino': {
				const dar = (alSuelo: boolean) => (): void => {
					const [item] = darItem(jugador, paso.id, paso.cantidad, alSuelo);
					hecho(`Spawned ${ item.nombreConCantidad(paso.cantidad) } ${ alSuelo ? 'on the floor' : 'in your inventory' }.`);
				};
				return (
					<ListaDeHerramientas etiqueta="Where" herramientas={ [
						{ id: 'inventario', texto: 'In the inventory', hacer: dar(false) },
						{ id: 'suelo', texto: 'On the floor', hacer: dar(true) },
					] } />
				);
			}
			case 'quitarItem': {
				const items = jugador.inventarioComp?.items ?? [];
				const equipados = Object.values(jugador.inventarioComp?.equipo ?? {});
				const todos = [...equipados, ...items];
				if (todos.length === 0) return <div className="lista-motivo">You carry nothing.</div>;
				return (
					<ListaDeHerramientas filtrable etiqueta="Inventory" herramientas={ todos.map((item): Herramienta => ({
						id: String(item.idInstancia),
						texto: `${ item.nombreConCantidad() }${ equipados.includes(item) ? ' (equipped)' : '' }`,
						busqueda: item.nombreComp.nombre,
						hacer: () => {
							const nombre = item.nombreConCantidad();
							quitarItem(jugador, item);
							hecho(`Removed ${ nombre }.`);
						},
					})) } />
				);
			}
			case 'recetas': {
				const recetas = RegistroDeRecetas.todas().filter((receta) => !conoceReceta(jugador, receta));
				if (recetas.length === 0) return <div className="lista-motivo">You know every recipe.</div>;
				return (
					<ListaDeHerramientas filtrable etiqueta="Recipes" herramientas={ recetas.map((receta): Herramienta => ({
						id: receta.id,
						texto: nombreDeLaReceta(receta),
						hacer: () => {
							aprenderRecetasSinReglas(jugador, [receta.id]);
							hecho(`Learned ${ nombreDeLaReceta(receta) }.`);
						},
					})) } />
				);
			}
			case 'hechizos': {
				const hechizos = RegistroDeHechizos.todos().filter((hechizo) => !conoceHechizo(jugador, hechizo.id));
				if (hechizos.length === 0) return <div className="lista-motivo">You know every spell.</div>;
				return (
					<ListaDeHerramientas filtrable etiqueta="Spells" herramientas={ hechizos.map((hechizo): Herramienta => ({
						id: hechizo.id,
						texto: hechizo.nombre,
						hacer: () => {
							aprenderHechizosSinReglas(jugador, [hechizo.id]);
							hecho(`Learned ${ hechizo.nombre }.`);
						},
					})) } />
				);
			}
			case 'locaciones':
				return (
					<ListaDeHerramientas filtrable etiqueta="Locations" herramientas={ locacionesCercanas(jugador).map(({ locacion, distancia }): Herramienta => ({
						id: `${ locacion.region.rx },${ locacion.region.ry }`,
						texto: `${ nombreReal(locacion) } (level ${ locacion.nivel }, ${ distancia } chunks)`,
						busqueda: nombreReal(locacion),
						hacer: () => (sePuedeElegirLaVariante(locacion) ? ir({ tipo: 'variante', locacion }) : irA(locacion)),
					})) } />
				);
			case 'variante': {
				const { locacion } = paso;
				return (
					<ListaDeHerramientas etiqueta={ `Which ${ locacion.tipo.nombre }` } herramientas={ [
						{ id: 'sorteada', texto: `As rolled (${ locacion.variante?.nombre ?? 'normal' })`, hacer: () => irA(locacion) },
						{ id: 'normal', texto: 'Normal', hacer: () => irA(locacion, null) },
						...locacion.tipo.variantes.map(({ id, nombre }): Herramienta => ({ id, texto: mayuscula(nombre), hacer: () => irA(locacion, id) })),
					] } />
				);
			}
			case 'horas':
				return (
					<SelectorDeNumero
						etiqueta="Hours"
						minimo={ 1 }
						maximo={ HORAS_MAXIMAS }
						inicial={ 1 }
						alConfirmar={ (horas) => {
							adelantarHoras(horas);
							actualizarLaVista();
							hecho(`Advanced ${ horas } hours.`);
						} }
						alCancelar={ volver }
					/>
				);
			case 'hora':
				return (
					<SelectorDeNumero
						etiqueta="Hour"
						minimo={ 0 }
						maximo={ 23 }
						inicial={ 12 }
						pasoGrande={ 6 }
						alConfirmar={ (hora) => {
							adelantarHastaLaHora(hora);
							actualizarLaVista();
							hecho(`It's now ${ String(hora).padStart(2, '0') }:00.`);
						} }
						alCancelar={ volver }
					/>
				);
			case 'clima':
				return (
					<ListaDeHerramientas etiqueta="Weather" herramientas={ [null, ...IDS_DE_TIEMPO].map((id: IdTiempo | null): Herramienta => ({
						id: id ?? 'natural',
						texto: `${ tiempoForzado() === id ? '[x]' : '[ ]' } ${ nombreDelClima(id) }`,
						hacer: () => {
							forzarTiempo(id);
							actualizarLaVista();
							hecho(`Weather: ${ nombreDelClima(id) }.`);
						},
					})) } />
				);
			case 'actores':
				return (
					<ListaDeHerramientas filtrable etiqueta="Actors" herramientas={ definicionesDeActores().map((definicion): Herramienta => ({
						id: definicion.id,
						texto: `${ definicion.renderComp?.simbolo ?? '' } ${ definicion.nombreComp.nombre } (${ definicion.faccion ?? 'no faction' })`,
						busqueda: definicion.nombreComp.nombre,
						hacer: () => empezarCursorDebug({ tipo: 'crearActor', idActor: definicion.id }),
					})) } />
				);
			case 'reputacion':
				return (
					<ListaDeHerramientas etiqueta="Factions" herramientas={ Facciones.todas().map((faccion): Herramienta => ({
						id: faccion.id,
						texto: `${ faccion.nombre }: ${ reputacionCon(jugador, faccion.id) }${ faccion.implacable ? ' (implacable)' : '' }`,
						hacer: () => ir({ tipo: 'faccion', id: faccion.id }),
					})) } />
				);
			case 'faccion': {
				const faccion = Facciones.obtener(paso.id);
				return (
					<SelectorDeNumero
						etiqueta={ `Reputation with ${ faccion.nombre }` }
						minimo={ REPUTACION_MINIMA }
						maximo={ REPUTACION_MAXIMA }
						inicial={ reputacionCon(jugador, paso.id) }
						alConfirmar={ (valor) => {
							fijarReputacion(jugador, paso.id, valor);
							hecho(`Reputation with ${ faccion.nombre } set to ${ valor }.`);
						} }
						alCancelar={ volver }
					/>
				);
			}
			case 'estadoIA':
				return (
					<ListaDeHerramientas etiqueta="AI state" herramientas={ ESTADOS_DE_DEBUG.map((estado): Herramienta => ({
						id: estado,
						texto: `${ objetivo.aiComp?.estadoActual === estado ? '[x]' : '[ ]' } ${ NOMBRES_DE_ESTADOS[estado] }`,
						hacer: () => {
							cambiarEstadoDeIA(objetivo, estado, jugador);
							hecho(`AI state: ${ NOMBRES_DE_ESTADOS[estado] }.`);
						},
					})) } />
				);
		}
	}

	// En la lista principal del inspector, Escape vuelve a la del jugador; en un paso, a la lista principal.
	let alVolver: (() => void) | null = null;
	if (paso.tipo !== 'principal') alVolver = volver;
	else if (actor) alVolver = volverAlDebug;

	return (
		<Ventana
			titulo={ inspeccionado ? `Debug: ${ inspeccionado.nombreComp.nombre }` : 'Debug' }
			clase="ventana-debug"
			alCerrar={ cerrarDebug }
			alPresionarTecla={ (tecla) => {
				// La tecla que la abrió también la cierra.
				if (comandoDeTecla(tecla) !== 'debug') return false;
				cerrarDebug();
				return true;
			} }
		>
			<div key={ JSON.stringify(paso) } className="debug-paso">{ contenido() }</div>
			{ alVolver && <AtrasConEscape alVolver={ alVolver } /> }
		</Ventana>
	);
}

/** El nombre del tiempo que hace, o `Natural` sin uno forzado. */
function nombreDelClima(id: IdTiempo | null): string {
	if (!id) return 'Natural';
	return mayuscula(TIPOS_DE_TIEMPO[id].nombre);
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

