import React, { useState } from 'react';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { HORAS_DE_ESPERA, ObjetivoDeEspera } from '../../../entidades/actividades/esperar';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { esperarUnRato, textoDeHoras } from '../controllers/accionesDelJugador';
import { comandoDeTecla } from '../controllers/teclas';

const HORA = 3_600_000;
/** La opción que muestra las horas para elegir. */
const ELEGIR_HORAS = 'elegir-horas';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/** La opción de esperar hasta ese objetivo, con el motivo si no se puede (con la ventana abierta, el juego está en pausa). */
function opcion(id: string, letra: string, texto: string, objetivo: ObjetivoDeEspera, duracion?: number): Opcion {
	const { player } = useStore.getState();
	const motivo = Actividades.motivoParaEmpezar(player, 'esperar', { objetivo, ...(duracion === undefined ? {} : { duracion }) });
	return { id, letra, texto, motivo };
}

/**
 * Cuánto esperar (PLW-2 de `specs/archivo/52-partidas-largas.md`): una hora, hasta el amanecer, hasta el anochecer, hasta que pase algo
 * o, con `Wait…`, las horas que se elijan. Con el mouse, la letra o las flechas. Elegir cierra la ventana y el jugador empieza
 * a esperar; el mundo se ve pasar acelerado.
 */
export default function VentanaEsperar(): React.JSX.Element {
	const [eligiendoHoras, setEligiendoHoras] = useState(false);
	const opciones: Opcion[] = eligiendoHoras
		? HORAS_DE_ESPERA.map((horas, i) => opcion(`horas-${ horas }`, 'abcdefghij'[i], textoDeHoras(horas * HORA), 'horas', horas * HORA))
		: [
			opcion('una-hora', 'a', 'Wait 1 hour', 'horas', HORA),
			opcion('amanecer', 'b', 'Wait until dawn', 'amanecer'),
			opcion('anochecer', 'c', 'Wait until dusk', 'anochecer'),
			opcion('algo', 'd', 'Wait until something happens', 'algo'),
			{ id: ELEGIR_HORAS, letra: 'e', texto: 'Wait…' },
		];

	function elegir(elegida: Opcion): void {
		if (elegida.id === ELEGIR_HORAS) {
			setEligiendoHoras(true);
			return;
		}
		cerrar();
		if (elegida.id.startsWith('horas-')) {
			esperarUnRato('horas', Number(elegida.id.slice('horas-'.length)) * HORA);
		} else if (elegida.id === 'una-hora') {
			esperarUnRato('horas', HORA);
		} else {
			esperarUnRato(elegida.id as ObjetivoDeEspera);
		}
	}

	return (
		<Ventana
			titulo="Wait"
			alCerrar={ cerrar }
			alPresionarTecla={ (tecla) => {
				// La tecla que la abrió también la cierra, como la de descansar.
				if (comandoDeTecla(tecla) !== 'esperarUnRato') return false;
				cerrar();
				return true;
			} }
		>
			<ListaDeOpciones
				key={ eligiendoHoras ? 'horas' : 'objetivos' }
				etiqueta={ eligiendoHoras ? 'How many hours?' : 'How long?' }
				opciones={ opciones }
				alElegir={ elegir }
			/>
		</Ventana>
	);
}
