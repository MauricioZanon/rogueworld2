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
	if (teclas.length === 0) return <span className="sin-teclas"> sin teclas</span>;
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
		motivo: esComandoFijo(comando.id) ? 'No se puede cambiar: así siempre sabes cómo pedir ayuda.' : undefined,
	})));
	opciones.push(
		{
			id: ID_SALIR,
			grupo: 'Interfaz',
			texto: <>Salir<Teclas teclas={ [TECLA_SALIR] } /></>,
			motivo: 'No se puede cambiar: así siempre puedes salir de una ventana o un modo.',
		},
		{ id: ID_RESTAURAR, texto: 'Restaurar las teclas por defecto' }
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
const NOMBRE_DE_LA_VELOCIDAD: Record<VelocidadDeActividades, string> = { lenta: 'lenta', normal: 'normal', rapida: 'rápida' };

/** La velocidad de las actividades que sigue (`sentido` 1, más rápida) o la anterior (-1), o `null` en el extremo. */
function velocidadVecina(sentido: 1 | -1): VelocidadDeActividades | null {
	const i = VELOCIDADES_DE_ACTIVIDADES.indexOf(Opciones.velocidadDeActividades()) + sentido;
	return VELOCIDADES_DE_ACTIVIDADES[i] ?? null;
}

type BotonDeOpcion = { sentido: 1 | -1; nombre: string; tecla: Tecla; motivo: string; deshabilitado: boolean };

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
};

/**
 * La sección Pantalla: el tamaño del texto de la interfaz (TAM-1) y la velocidad con que se ve pasar el mundo durante
 * una acción larga (RIT-4), cada uno con un botón para cada lado. Son botones y no una lista: dos listas en la ventana
 * se disputarían las flechas.
 */
function SeccionPantalla({ tamaño, alCambiarTamaño, velocidad, alCambiarVelocidad }: PropsPantalla): React.JSX.Element {
	return (
		<section className="opciones-seccion">
			<h3>Pantalla</h3>
			<FilaDeOpcion
				texto={ `Tamaño del texto: ${ tamaño }%` }
				alCambiar={ alCambiarTamaño }
				botones={ [
					{ sentido: -1, nombre: 'Achicar el texto', tecla: ACHICAR, motivo: 'Ya es el texto más chico.', deshabilitado: tamañoVecino(-1) === null },
					{ sentido: 1, nombre: 'Agrandar el texto', tecla: AGRANDAR, motivo: 'Ya es el texto más grande.', deshabilitado: tamañoVecino(1) === null },
				] }
			/>
			<FilaDeOpcion
				texto={ `Velocidad de las acciones largas: ${ NOMBRE_DE_LA_VELOCIDAD[velocidad] }` }
				alCambiar={ alCambiarVelocidad }
				botones={ [
					{ sentido: -1, nombre: 'Más lenta', tecla: MAS_LENTA, motivo: 'Ya es la más lenta.', deshabilitado: velocidadVecina(-1) === null },
					{ sentido: 1, nombre: 'Más rápida', tecla: MAS_RAPIDA, motivo: 'Ya es la más rápida.', deshabilitado: velocidadVecina(1) === null },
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
			Pulsa una tecla para { COMANDOS[id].nombre } ({ mostrarTecla(TECLA_SALIR) } cancela).
			{ motivo && <div className="opciones-motivo">{ motivo }</div> }
		</div>
	);
}

/**
 * Las opciones (AYUDA-2, TAM-1, RIT-4): la sección Pantalla, con el tamaño del texto y la velocidad de las acciones
 * largas, y la sección Teclas. Se elige un comando y, en sus teclas, se agrega una (el juego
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
			{ id: 'agregar', texto: 'Agregar una tecla' },
			...teclas.map((tecla) => ({ id: `quitar:${ tecla }`, texto: `Quitar ${ mostrarTecla(tecla) }` })),
			{ id: 'volver', texto: 'Volver', teclas: [TECLA_SALIR] },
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
				<ListaDeOpciones key={ `comando:${ id }` } etiqueta={ `Teclas de ${ COMANDOS[id].nombre }` } opciones={ acciones } alElegir={ elegirAccion } />
				{ paso.tipo === 'pidiendo' && <PedirTecla id={ id } motivo={ paso.motivo } alPulsar={ (tecla) => pulsada(id, tecla) } /> }
			</>
		);
	}

	return (
		<Ventana
			titulo="Opciones"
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
				return false;
			} }
		>
			<SeccionPantalla tamaño={ tamañoDelTexto } alCambiarTamaño={ cambiarTamaño } velocidad={ velocidad } alCambiarVelocidad={ cambiarVelocidad } />
			<section className="opciones-seccion">
				<h3>Teclas</h3>
				{ seccionDeTeclas() }
			</section>
			{ paso.tipo === 'restaurar' && (
				<DialogoDeConfirmacion
					pregunta="¿Restaurar las teclas por defecto? Se pierden las que cambiaste."
					alResponder={ (si) => {
						if (si) restaurarTeclas();
						setPaso({ tipo: 'comandos' });
					} }
				/>
			) }
			{ paso.tipo === 'mover' && (
				<DialogoDeConfirmacion
					pregunta={ `${ mostrarTecla(paso.tecla) } es una tecla de ${ COMANDOS[paso.de].nombre }. ¿Pasarla a ${ COMANDOS[paso.id].nombre }?` }
					alResponder={ (si) => {
						if (si) asignarTecla(paso.id, paso.tecla);
						setPaso({ tipo: 'comando', id: paso.id });
					} }
				/>
			) }
		</Ventana>
	);
}
