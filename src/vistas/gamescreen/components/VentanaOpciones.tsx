import React, { useState } from 'react';
import { useStore } from '../../../store/store';
import { Opciones, TAMAÑOS_DEL_TEXTO, VELOCIDADES_DE_ACTIVIDADES, VelocidadDeActividades } from '../../../utils/opciones/Opciones';
import DialogoDeConfirmacion from '../../componentes/DialogoDeConfirmacion';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import { useMapaDeTeclas } from '../../componentes/useMapaDeTeclas';
import { useTeclado } from '../../componentes/useTeclado';
import Ventana from '../../componentes/Ventana';
import { COMANDOS, GRUPOS_DE_COMANDOS, comandosDelGrupo } from '../controllers/comandos';
import { asignarTecla, evaluarTecla, quitarTecla, restaurarTeclas } from '../controllers/reasignarTeclas';
import { IdComando, TECLA_SALIR, Tecla, comandoDeTecla, esComandoFijo, mostrarTecla, teclaDeEvento, teclasDe } from '../controllers/teclas';

/**
 * En qué paso está la sección Teclas: la lista de comandos (y, encima, la confirmación de restaurar), las teclas de un
 * comando, pidiendo una tecla para él (con el motivo si la que se pulsó no sirve) o confirmando que se le saca a otro.
 */
type Paso =
	| { tipo: 'comandos' }
	| { tipo: 'restaurar' }
	| { tipo: 'comando'; id: IdComando }
	| { tipo: 'pidiendo'; id: IdComando; motivo?: string }
	| { tipo: 'mover'; id: IdComando; tecla: Tecla; de: IdComando };

const ID_SALIR = 'salir';
const ID_RESTAURAR = 'restaurar';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/** Las teclas como se muestran, cada una en un `kbd`, separadas por espacios. */
function Teclas({ teclas }: { teclas: readonly Tecla[] }): React.JSX.Element {
	if (teclas.length === 0) return <span className="sin-teclas"> no keys</span>;
	return <>{ teclas.map((tecla) => <React.Fragment key={ tecla }>{ ' ' }<kbd>{ mostrarTecla(tecla) }</kbd></React.Fragment>) }</>;
}

/**
 * Cada comando por grupo con sus teclas; la ayuda y Escape (salir), deshabilitados con el motivo (AYUDA-3). Al final,
 * restaurar las teclas por defecto.
 */
function opcionesDeComandos(): Opcion[] {
	const opciones: Opcion[] = GRUPOS_DE_COMANDOS.flatMap((grupo) => comandosDelGrupo(grupo).map((comando): Opcion => ({
		id: comando.id,
		grupo,
		texto: <>{ comando.nombre }<Teclas teclas={ teclasDe(comando.id) } /></>,
		motivo: esComandoFijo(comando.id) ? 'It can\'t be changed: this way you always know how to get help.' : undefined,
	})));
	opciones.push(
		{
			id: ID_SALIR,
			grupo: 'Interface',
			texto: <>Exit<Teclas teclas={ [TECLA_SALIR] } /></>,
			motivo: 'It can\'t be changed: this way you can always leave a window or a mode.',
		},
		{ id: ID_RESTAURAR, texto: 'Restore the default keys' }
	);
	return opciones;
}

/** Las teclas de la sección Pantalla: fijas, como los botones de `Ventana`, y solo con la lista de comandos a la vista. */
const AGRANDAR: Tecla = '+';
const ACHICAR: Tecla = '-';

/**
 * El tamaño del texto que sigue (`sentido` 1) o el anterior (-1) en `TAMAÑOS_DEL_TEXTO`, o `null` si ya está en el extremo.
 */
function tamañoVecino(sentido: 1 | -1): number | null {
	const i = TAMAÑOS_DEL_TEXTO.indexOf(Opciones.tamañoDelTexto()) + sentido;
	return TAMAÑOS_DEL_TEXTO[i] ?? null;
}

/** Las teclas de la velocidad de las actividades, como las del tamaño del texto. */
const MAS_LENTA: Tecla = '[';
const MAS_RAPIDA: Tecla = ']';

/** Cómo se muestra cada velocidad de las actividades. */
const NOMBRE_DE_LA_VELOCIDAD: Record<VelocidadDeActividades, string> = { lenta: 'slow', normal: 'normal', rapida: 'fast' };

/** La velocidad de las actividades que sigue (`sentido` 1, más rápida) o la anterior (-1), o `null` en el extremo. */
function velocidadVecina(sentido: 1 | -1): VelocidadDeActividades | null {
	const i = VELOCIDADES_DE_ACTIVIDADES.indexOf(Opciones.velocidadDeActividades()) + sentido;
	return VELOCIDADES_DE_ACTIVIDADES[i] ?? null;
}

/** La tecla que muestra u oculta los efectos del tiempo en el mapa. */
const EFECTOS_DEL_TIEMPO: Tecla = 'w';

type BotonDeOpcion ={ sentido: 1 | -1; nombre: string; tecla: Tecla; motivo: string; deshabilitado: boolean };

/** Una opción de la sección Pantalla: su valor y los botones para cambiarlo, con su tecla y el motivo en el extremo. */
function FilaDeOpcion({ texto, botones, alCambiar }: { texto: string; botones: BotonDeOpcion[]; alCambiar: (sentido: 1 | -1) => void }): React.JSX.Element {
	return (
		<div className="opciones-tamaño">
			<span>{ texto }</span>
			{ botones.map(({ sentido, nombre, tecla, motivo, deshabilitado }) => (
				<button
					key={ nombre }
					type="button"
					className="boton-dialogo"
					disabled={ deshabilitado }
					title={ deshabilitado ? motivo : undefined }
					// Sin tomar el foco: si no, Enter lo volvería a pulsar en vez de llegar a la lista.
					onMouseDown={ (evento) => evento.preventDefault() }
					onClick={ () => alCambiar(sentido) }
				>
					{ nombre } <kbd>{ mostrarTecla(tecla) }</kbd>
				</button>
			)) }
		</div>
	);
}

type PropsPantalla = {
	tamaño: number;
	alCambiarTamaño: (sentido: 1 | -1) => void;
	velocidad: VelocidadDeActividades;
	alCambiarVelocidad: (sentido: 1 | -1) => void;
	efectos: boolean;
	alCambiarEfectos: () => void;
};

/**
 * La sección Pantalla: el tamaño del texto de la interfaz (TAM-1) y la velocidad con que se ve pasar el mundo durante
 * una acción larga (RIT-4), cada uno con un botón para cada lado, y si el mapa muestra el tiempo que hace (la lluvia,
 * la nieve, los relámpagos), con un botón que lo cambia. Son botones y no una lista: dos listas en la ventana se
 * disputarían las flechas.
 */
function SeccionPantalla({ tamaño, alCambiarTamaño, velocidad, alCambiarVelocidad, efectos, alCambiarEfectos }: PropsPantalla): React.JSX.Element {
	return (
		<section className="opciones-seccion">
			<h3>Display</h3>
			<FilaDeOpcion
				texto={ `Text size: ${ tamaño }%` }
				alCambiar={ alCambiarTamaño }
				botones={ [
					{ sentido: -1, nombre: 'Smaller text', tecla: ACHICAR, motivo: 'The text is already at its smallest.', deshabilitado: tamañoVecino(-1) === null },
					{ sentido: 1, nombre: 'Larger text', tecla: AGRANDAR, motivo: 'The text is already at its largest.', deshabilitado: tamañoVecino(1) === null },
				] }
			/>
			<FilaDeOpcion
				texto={ `Speed of long actions: ${ NOMBRE_DE_LA_VELOCIDAD[velocidad] }` }
				alCambiar={ alCambiarVelocidad }
				botones={ [
					{ sentido: -1, nombre: 'Slower', tecla: MAS_LENTA, motivo: 'It\'s already the slowest.', deshabilitado: velocidadVecina(-1) === null },
					{ sentido: 1, nombre: 'Faster', tecla: MAS_RAPIDA, motivo: 'It\'s already the fastest.', deshabilitado: velocidadVecina(1) === null },
				] }
			/>
			<FilaDeOpcion
				texto={ `Weather effects (rain, snow, fog, lightning): ${ efectos ? 'on' : 'off' }` }
				alCambiar={ alCambiarEfectos }
				botones={ [
					{ sentido: efectos ? -1 : 1, nombre: efectos ? 'Turn off' : 'Turn on', tecla: EFECTOS_DEL_TIEMPO, motivo: '', deshabilitado: false },
				] }
			/>
		</section>
	);
}

/** Las teclas de la sección Consejos, como las de la sección Pantalla. */
const MOSTRAR_CONSEJOS: Tecla = 't';
const REPETIR_CONSEJOS: Tecla = 'r';

type PropsConsejos = { activos: boolean; alCambiar: () => void; vistos: number; alOlvidar: () => void };

/**
 * La sección Consejos (CONS-4 de `specs/archivo/25-ayuda-en-el-juego.md`): si se muestran los consejos de primera vez (`Show tips`) y
 * volver a mostrarlos todos (`Show all tips again`), con un botón cada uno.
 */
function SeccionConsejos({ activos, alCambiar, vistos, alOlvidar }: PropsConsejos): React.JSX.Element {
	return (
		<section className="opciones-seccion">
			<h3>Tips</h3>
			<FilaDeOpcion
				texto={ `Show tips: ${ activos ? 'on' : 'off' }` }
				alCambiar={ alCambiar }
				botones={ [
					{ sentido: activos ? -1 : 1, nombre: activos ? 'Turn tips off' : 'Turn tips on', tecla: MOSTRAR_CONSEJOS, motivo: '', deshabilitado: false },
				] }
			/>
			<FilaDeOpcion
				texto={ `Tips already seen: ${ vistos }` }
				alCambiar={ alOlvidar }
				botones={ [
					{ sentido: 1, nombre: 'Show all tips again', tecla: REPETIR_CONSEJOS, motivo: 'You haven\'t seen any tips yet.', deshabilitado: vistos === 0 },
				] }
			/>
		</section>
	);
}

/** Mientras se pide una tecla, se queda con todas: la que se pulse es la respuesta (Escape cancela). */
function PedirTecla({ id, motivo, alPulsar }: { id: IdComando; motivo?: string; alPulsar: (tecla: Tecla) => void }): React.JSX.Element {
	useTeclado((evento) => {
		alPulsar(teclaDeEvento(evento));
		return true;
	});
	return (
		<div className="opciones-pidiendo" role="status">
			Press a key for { COMANDOS[id].nombre } ({ mostrarTecla(TECLA_SALIR) } cancels).
			{ motivo && <div className="opciones-motivo">{ motivo }</div> }
		</div>
	);
}

/**
 * Las opciones (AYUDA-2, TAM-1, RIT-4, CONS-4): la sección Pantalla, con el tamaño del texto, la velocidad de las acciones
 * largas y los efectos del tiempo, la sección Consejos y la sección Teclas. Se elige un comando y, en sus teclas, se agrega una (el juego
 * pide que se pulse) o se quita una. Si la tecla es de otro comando, pide confirmación para moverla; restaurar las de
 * por defecto, también. Cada cambio se usa enseguida y se guarda. Escape vuelve al paso anterior; en la lista de
 * comandos, cierra la ventana, como la tecla de las opciones.
 */
export default function VentanaOpciones(): React.JSX.Element {

	const [paso, setPaso] = useState<Paso>({ tipo: 'comandos' });
	// Al volver a la lista de comandos, queda resaltado el que se estaba editando.
	const [resaltado, setResaltado] = useState(0);
	// Las listas muestran las teclas en uso: se vuelven a dibujar cuando cambian.
	useMapaDeTeclas();
	const [tamañoDelTexto, setTamañoDelTexto] = useState(Opciones.tamañoDelTexto());

	/** Agranda (1) o achica (-1) el texto, si no está en el extremo. Se ve enseguida y se guarda. */
	function cambiarTamaño(sentido: 1 | -1): void {
		const tamaño = tamañoVecino(sentido);
		if (tamaño === null) return;
		Opciones.cambiarTamañoDelTexto(tamaño);
		setTamañoDelTexto(Opciones.tamañoDelTexto());
	}

	const [velocidad, setVelocidad] = useState(Opciones.velocidadDeActividades());

	/** Una velocidad de las actividades más rápida (1) o más lenta (-1), si no está en el extremo. Se guarda. */
	function cambiarVelocidad(sentido: 1 | -1): void {
		const nueva = velocidadVecina(sentido);
		if (nueva === null) return;
		Opciones.cambiarVelocidadDeActividades(nueva);
		setVelocidad(Opciones.velocidadDeActividades());
	}

	const [efectos, setEfectos] = useState(Opciones.efectosDelTiempo());

	/** Muestra u oculta los efectos del tiempo en el mapa. Se guarda. */
	function cambiarEfectos(): void {
		Opciones.cambiarEfectosDelTiempo(!Opciones.efectosDelTiempo());
		setEfectos(Opciones.efectosDelTiempo());
	}

	const [consejos, setConsejos] = useState(Opciones.consejos());
	const [vistos, setVistos] = useState(Opciones.consejosVistos().length);

	/** Prende o apaga los consejos de primera vez. Se guarda. */
	function cambiarConsejos(): void {
		Opciones.cambiarConsejos(!Opciones.consejos());
		setConsejos(Opciones.consejos());
	}

	/** Olvida los consejos vistos: todos vuelven a poder salir. Se guarda. */
	function olvidarConsejos(): void {
		Opciones.olvidarConsejos();
		setVistos(Opciones.consejosVistos().length);
	}

	const comandos = opcionesDeComandos();

	function elegirComando(opcion: Opcion): void {
		setResaltado(comandos.findIndex((otra) => otra.id === opcion.id));
		setPaso(opcion.id === ID_RESTAURAR ? { tipo: 'restaurar' } : { tipo: 'comando', id: opcion.id as IdComando });
	}

	function pulsada(id: IdComando, tecla: Tecla): void {
		const respuesta = evaluarTecla(id, tecla);
		switch (respuesta.tipo) {
			case 'esperar':
				return;
			case 'cancelar':
				setPaso({ tipo: 'comando', id });
				return;
			case 'rechazar':
				setPaso({ tipo: 'pidiendo', id, motivo: respuesta.motivo });
				return;
			case 'confirmar':
				setPaso({ tipo: 'mover', id, tecla, de: respuesta.duenio });
				return;
			case 'asignar':
				asignarTecla(id, tecla);
				setPaso({ tipo: 'comando', id });
		}
	}

	function seccionDeTeclas(): React.ReactNode {
		if (paso.tipo === 'comandos' || paso.tipo === 'restaurar') {
			return <ListaDeOpciones key="comandos" etiqueta="Comandos" opciones={ comandos } inicial={ resaltado } alElegir={ elegirComando } />;
		}
		const { id } = paso;
		const teclas = teclasDe(id);
		const acciones: Opcion[] = [
			{ id: 'agregar', texto: 'Add a key' },
			...teclas.map((tecla) => ({ id: `quitar:${ tecla }`, texto: `Remove ${ mostrarTecla(tecla) }` })),
			{ id: 'volver', texto: 'Back', teclas: [TECLA_SALIR] },
		];
		function elegirAccion(opcion: Opcion): void {
			if (opcion.id === 'agregar') {
				setPaso({ tipo: 'pidiendo', id });
			} else if (opcion.id === 'volver') {
				setPaso({ tipo: 'comandos' });
			} else {
				quitarTecla(id, opcion.id.slice('quitar:'.length));
			}
		}
		return (
			<>
				<div className="opciones-comando">{ COMANDOS[id].nombre }:<Teclas teclas={ teclas } /></div>
				<ListaDeOpciones key={ `comando:${ id }` } etiqueta={ `Keys for ${ COMANDOS[id].nombre }` } opciones={ acciones } alElegir={ elegirAccion } />
				{ paso.tipo === 'pidiendo' && <PedirTecla id={ id } motivo={ paso.motivo } alPulsar={ (tecla) => pulsada(id, tecla) } /> }
			</>
		);
	}

	return (
		<Ventana
			titulo="Options"
			alCerrar={ cerrar }
			alPresionarTecla={ (tecla) => {
				if (paso.tipo !== 'comandos') return false;
				if (comandoDeTecla(tecla) === 'opciones') {
					cerrar();
					return true;
				}
				if (tecla === AGRANDAR || tecla === ACHICAR) {
					cambiarTamaño(tecla === AGRANDAR ? 1 : -1);
					return true;
				}
				if (tecla === MAS_RAPIDA || tecla === MAS_LENTA) {
					cambiarVelocidad(tecla === MAS_RAPIDA ? 1 : -1);
					return true;
				}
				if (tecla === EFECTOS_DEL_TIEMPO) {
					cambiarEfectos();
					return true;
				}
				if (tecla === MOSTRAR_CONSEJOS) {
					cambiarConsejos();
					return true;
				}
				if (tecla === REPETIR_CONSEJOS) {
					olvidarConsejos();
					return true;
				}
				return false;
			} }
		>
			<SeccionPantalla
				tamaño={ tamañoDelTexto }
				alCambiarTamaño={ cambiarTamaño }
				velocidad={ velocidad }
				alCambiarVelocidad={ cambiarVelocidad }
				efectos={ efectos }
				alCambiarEfectos={ cambiarEfectos }
			/>
			<SeccionConsejos activos={ consejos } alCambiar={ cambiarConsejos } vistos={ vistos } alOlvidar={ olvidarConsejos } />
			<section className="opciones-seccion">
				<h3>Keys</h3>
				{ seccionDeTeclas() }
			</section>
			{ paso.tipo === 'restaurar' && (
				<DialogoDeConfirmacion
					pregunta="Restore the default keys? The ones you changed will be lost."
					alResponder={ (si) => {
						if (si) restaurarTeclas();
						setPaso({ tipo: 'comandos' });
					} }
				/>
			) }
			{ paso.tipo === 'mover' && (
				<DialogoDeConfirmacion
					pregunta={ `${ mostrarTecla(paso.tecla) } is a key for ${ COMANDOS[paso.de].nombre }. Move it to ${ COMANDOS[paso.id].nombre }?` }
					alResponder={ (si) => {
						if (si) asignarTecla(paso.id, paso.tecla);
						setPaso({ tipo: 'comando', id: paso.id });
					} }
				/>
			) }
		</Ventana>
	);
}
