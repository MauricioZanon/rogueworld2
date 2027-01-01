import React, { useState } from 'react';
import { personajeAleatorio } from '../../entidades/creacion/aleatorio';
import { EleccionDePersonaje, conRaza, motivoContraElNombre, nombreAlAzar } from '../../entidades/creacion/creacion';
import RNG from '../../utils/RNG/RNG';
import ListaDeOpciones, { Opcion } from '../componentes/ListaDeOpciones';
import { TECLA_PESTAÑA, pasoDePestaña, pestañaAlPaso } from '../componentes/tabs';
import Ventana from '../componentes/Ventana';
import { Tecla, mostrarTecla } from '../gamescreen/controllers/teclas';
import {
	EMPEZAR, NOMBRES_DE_PESTAÑAS, NOMBRE_ALEATORIO, PERSONAJE_ALEATORIO, PESTAÑAS, PUNTOS_QUE_SE_PIERDEN, Pestaña, alternarTrait,
	opcionesDeRaza, opcionesDeTraits, opcionesDeTrasfondo, resumenDelPersonaje
} from './controlCreacion';
import RepartoDeAtributos from './RepartoDeAtributos';

const TECLA_BORRAR: Tecla = 'Backspace';
const MAXIMO_AL_ESCRIBIR = 24;

const azar = (n: number): number => RNG.getRandomHasta(n);

type Props = {
	eleccion: EleccionDePersonaje;
	alCambiar: (eleccion: EleccionDePersonaje) => void;
	alEmpezar: () => void;
	alVolver: () => void;
};

/**
 * La pantalla de creación (CRI-2 de `specs/archivo/28-creacion-de-personaje.md`): pestañas (`Race`, `Background`, `Attributes`, `Traits`,
 * `Name`; Tab pasa a la siguiente y Shift+Tab a la anterior, un clic elige una) con el contenido de la pestaña y, al lado, siempre visible, el resumen del
 * personaje con los puntos y los avisos. Abajo, `Random character` y `Start the game` (deshabilitado con el motivo). En la
 * pestaña del nombre, lo que se escribe va al nombre (Backspace borra) y las opciones no tienen letras. Escape vuelve.
 */
export default function VentanaCreacion({ eleccion, alCambiar, alEmpezar, alVolver }: Props): React.JSX.Element {

	const [pestaña, setPestaña] = useState<Pestaña>('raza');
	const resumen = resumenDelPersonaje(eleccion);
	const nombre = eleccion.nombre ?? '';

	function aleatorio(): void {
		alCambiar(personajeAleatorio(azar));
	}

	function resolverTecla(tecla: Tecla, evento: KeyboardEvent): boolean {
		const paso = pasoDePestaña(tecla, evento);
		if (paso) {
			setPestaña(pestañaAlPaso(PESTAÑAS, pestaña, paso));
			return true;
		}
		if (pestaña !== 'nombre') return false;
		if (tecla === TECLA_BORRAR) {
			alCambiar({ ...eleccion, nombre: nombre.slice(0, -1) });
			return true;
		}
		if (tecla.length === 1) {
			if (nombre.length < MAXIMO_AL_ESCRIBIR) alCambiar({ ...eleccion, nombre: nombre + tecla });
			return true;
		}
		return false;
	}

	function elegirEnElNombre(opcion: Opcion): void {
		if (opcion.id === EMPEZAR) alEmpezar();
		if (opcion.id === NOMBRE_ALEATORIO) alCambiar({ ...eleccion, nombre: nombreAlAzar(eleccion.raza, azar) });
		if (opcion.id === PERSONAJE_ALEATORIO) aleatorio();
	}

	function contenido(): React.ReactNode {
		switch (pestaña) {
			case 'raza': {
				const opciones = opcionesDeRaza(eleccion);
				return (
					<ListaDeOpciones
						key="raza"
						etiqueta="Race"
						opciones={ opciones }
						inicial={ Math.max(0, opciones.findIndex(({ id }) => id === eleccion.raza)) }
						alElegir={ (opcion) => alCambiar(conRaza(eleccion, opcion.id, azar)) }
						detalleAlLado
					/>
				);
			}
			case 'trasfondo': {
				const opciones = opcionesDeTrasfondo(eleccion);
				return (
					<ListaDeOpciones
						key="trasfondo"
						etiqueta="Background"
						opciones={ opciones }
						inicial={ Math.max(0, opciones.findIndex(({ id }) => id === eleccion.trasfondo)) }
						alElegir={ (opcion) => alCambiar({ ...eleccion, trasfondo: opcion.id }) }
						detalleAlLado
					/>
				);
			}
			case 'atributos':
				return <RepartoDeAtributos eleccion={ eleccion } alCambiar={ alCambiar } />;
			case 'traits':
				return (
					<ListaDeOpciones
						key="traits"
						etiqueta="Traits"
						opciones={ opcionesDeTraits(eleccion) }
						alElegir={ (opcion) => alCambiar(alternarTrait(eleccion, opcion.id)) }
						detalleAlLado
					/>
				);
			case 'nombre': {
				const motivoDelNombre = motivoContraElNombre(nombre);
				return (
					<div className="creacion-nombre">
						<div className="creacion-campo" aria-live="polite">
							Name: <span className="creacion-texto-escrito">{ nombre }</span><span className="creacion-cursor">_</span>
						</div>
						<div className="creacion-pista">
							Type to change it{ nombre ? ` (${ mostrarTecla(TECLA_BORRAR) } deletes)` : '' }.
						</div>
						{ motivoDelNombre && <div className="lista-motivo">{ motivoDelNombre }</div> }
						<ListaDeOpciones
							key="nombre"
							etiqueta="Name"
							opciones={ [
								{ id: EMPEZAR, texto: 'Start the game', motivo: resumen.motivo },
								{ id: NOMBRE_ALEATORIO, texto: 'Random name' },
								{ id: PERSONAJE_ALEATORIO, texto: 'Random character' },
							] }
							alElegir={ elegirEnElNombre }
						/>
					</div>
				);
			}
		}
	}

	return (
		<Ventana titulo="Create your character" clase="ventana-creacion" alCerrar={ alVolver } alPresionarTecla={ resolverTecla }>
			<div className="creacion-pestañas" role="tablist" aria-label="Sections">
				{ PESTAÑAS.map((otra) => (
					<button
						key={ otra }
						role="tab"
						aria-selected={ otra === pestaña }
						className={ 'creacion-pestaña' + (otra === pestaña ? ' elegida' : '') }
						onClick={ () => setPestaña(otra) }
					>
						{ NOMBRES_DE_PESTAÑAS[otra] }
					</button>
				)) }
				<span className="creacion-ayuda">({ mostrarTecla(TECLA_PESTAÑA) })</span>
			</div>
			<div className="creacion-cuerpo">
				<div className="creacion-contenido">{ contenido() }</div>
				<div className="creacion-resumen" aria-label="Your character" aria-live="polite">
					{ resumen.lineas.map((linea) => <div key={ linea }>{ linea }</div>) }
					<div className="ventana-puntos">Points left: { resumen.puntos }</div>
					{ resumen.puntos > 0 && <div className="creacion-pista">{ PUNTOS_QUE_SE_PIERDEN }</div> }
					{ resumen.avisos.map((aviso) => <div key={ aviso } className="creacion-aviso">! { aviso }</div>) }
				</div>
			</div>
			<div className="creacion-botones">
				<button onClick={ aleatorio }>Random character</button>
				<button disabled={ !!resumen.motivo } title={ resumen.motivo } onClick={ alEmpezar }>Start the game</button>
			</div>
		</Ventana>
	);
}
