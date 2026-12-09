import React from 'react';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { DURACIONES_DE_DESCANSO } from '../../../entidades/actividades/descansar';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { descansar } from '../controllers/accionesDelJugador';
import { comandoDeTecla } from '../controllers/teclas';

const MINUTO = 60_000;
const HASTA_CURARTE = 'hasta-curarte';

/** `5 minutos`, `1 hora`, `2 horas`. */
function textoDeLaDuracion(milisegundos: number): string {
	const minutos = Math.round(milisegundos / MINUTO);
	if (minutos < 60) return `${ minutos } ${ minutos === 1 ? 'minuto' : 'minutos' }`;
	const horas = Math.round(minutos / 60);
	return `${ horas } ${ horas === 1 ? 'hora' : 'horas' }`;
}

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/**
 * Cuánto descansar (ACTI-4): hasta curarse (deshabilitado con el motivo si no se puede) o un rato. Elegir cierra la
 * ventana y el jugador empieza a descansar; el mundo se ve pasar acelerado. Como el juego está en pausa mientras está
 * abierta, los motivos se calculan al dibujarla.
 */
export default function VentanaDescansar(): React.JSX.Element {
	const { player } = useStore.getState();
	const letras = 'abcdefgh';
	const opciones: Opcion[] = [
		{ id: HASTA_CURARTE, letra: letras[0], texto: 'Hasta curarte', motivo: Actividades.motivoParaEmpezar(player, 'descansar') },
		...DURACIONES_DE_DESCANSO.map((duracion, i): Opcion => ({
			id: String(duracion),
			letra: letras[i + 1],
			texto: textoDeLaDuracion(duracion),
			motivo: Actividades.motivoParaEmpezar(player, 'descansar', { duracion }),
		})),
	];

	function elegir(opcion: Opcion): void {
		cerrar();
		descansar(opcion.id === HASTA_CURARTE ? undefined : Number(opcion.id));
	}

	return (
		<Ventana
			titulo="Descansar"
			alCerrar={ cerrar }
			alPresionarTecla={ (tecla) => {
				// La tecla que la abrió también la cierra, como la del inventario.
				if (comandoDeTecla(tecla) !== 'descansar') return false;
				cerrar();
				return true;
			} }
		>
			<ListaDeOpciones etiqueta="¿Cuánto tiempo?" opciones={ opciones } alElegir={ elegir } />
		</Ventana>
	);
}
