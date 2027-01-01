import React from 'react';
import { HORAS_DE_PESCA } from '../../../entidades/actividades/pescar';
import { Actividades } from '../../../entidades/actividades/Actividades';
import Mapa from '../../../mapa/Mapa';
import type { PosicionLocal } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { pescarUnRato, textoDeHoras } from '../controllers/accionesDelJugador';
import { textoDeLaPesca } from '../utils/describirPesca';

const HORA = 3_600_000;

function cerrar(): void {
	useStore.getState().setVentana(null);
}

type Props = {
	/** El agua donde se pesca. */
	posicion: PosicionLocal,
};

/**
 * Cuántas horas pescar (PEI-3 de `specs/archivo/67-pesca-y-botes.md`), con la chance de que pique y la carnada que va a usar. Con el mouse, la letra o
 * las flechas. Elegir cierra la ventana y el jugador empieza; algo que lo interrumpa, o quedarse sin peces, la termina antes.
 */
export default function VentanaPescar({ posicion }: Props): React.JSX.Element {
	const { player } = useStore.getState();
	const opciones: Opcion[] = HORAS_DE_PESCA.map((horas, i) => ({
		id: String(horas),
		letra: 'abcdefghij'[i],
		texto: `Fish for ${ textoDeHoras(horas * HORA) }`,
		motivo: Actividades.motivoParaEmpezar(player, 'pescar', { origen: posicion, duracion: horas * HORA }),
	}));

	return (
		<Ventana titulo="Fish" alCerrar={ cerrar }>
			{ textoDeLaPesca(player, Mapa.obtenerTile(posicion)).map((linea) => <p key={ linea }>{ linea }</p>) }
			<ListaDeOpciones
				etiqueta="How long?"
				opciones={ opciones }
				alElegir={ ({ id }) => {
					cerrar();
					pescarUnRato(posicion, Number(id) * HORA);
				} }
			/>
		</Ventana>
	);
}
