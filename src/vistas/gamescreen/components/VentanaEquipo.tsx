import React, { useState } from 'react';
import { Ranura } from '../../../entidades/equipo';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import { useTeclado } from '../../componentes/useTeclado';
import Ventana from '../../componentes/Ventana';
import {
	RanuraMostrada, cerrarEquipo, equiparItem, letrasDelEquipo, quitarDeLaRanura, resolverTeclaDelEquipo, vistaDelEquipo
} from '../controllers/controlEquipo';
import { TECLA_SALIR, teclaDeEvento } from '../controllers/teclas';

/**
 * El equipo del jugador (EQI-1, EQI-2): su ataque, su armadura y, con un arma a distancia, su disparo, y las siete ranuras con lo que tiene puesto. Elegir
 * una ranura (clic, letra o flechas y Enter) muestra sus opciones: quitar lo que tiene y los items del inventario que
 * van ahí, cada uno con lo que cambiaría (EQI-4) mientras está resaltado. Escape en las opciones vuelve a las ranuras.
 * Equipar o quitar consume el turno y cierra la ventana. Lee al jugador al dibujarse: con la ventana abierta el juego
 * está en pausa, así que solo cambia por lo que se haga en ella.
 */
export default function VentanaEquipo(): React.JSX.Element {

	const jugador = useStore((state) => state.player);
	const [elegida, setElegida] = useState<Ranura | null>(null);
	const vista = vistaDelEquipo(jugador);
	const ranuraElegida = vista.ranuras.find((ranura) => ranura.ranura === elegida);

	const opciones: Opcion[] = vista.ranuras.map((ranura) => ({
		id: ranura.ranura,
		letra: ranura.letra,
		texto: <><span className="equipo-ranura">{ ranura.nombre }:</span> { ranura.item ?? <span className="equipo-vacia">empty</span> }</>,
		motivo: ranura.motivo,
	}));

	return (
		<Ventana titulo="Equipment" clase="ventana-equipo" alCerrar={ cerrarEquipo } alPresionarTecla={ resolverTeclaDelEquipo }>
			<div className="equipo-resumen">
				<span>{ vista.ataque }</span> · <span title={ vista.explicacionArmadura }>{ vista.armadura }</span>
				{ vista.distancia && <div>{ vista.distancia }</div> }
			</div>
			<ListaDeOpciones etiqueta="Slots" opciones={ opciones } alElegir={ (opcion) => setElegida(opcion.id as Ranura) } />
			{ ranuraElegida && (
				// Con la key, al elegir otra ranura sus opciones vuelven a montarse con la primera resaltada.
				<OpcionesDeLaRanura key={ ranuraElegida.ranura } ranura={ ranuraElegida } alVolver={ () => setElegida(null) } />
			) }
		</Ventana>
	);
}

type PropsOpciones = { ranura: RanuraMostrada; alVolver: () => void };

/** Quitar lo que tiene la ranura y los items que se pueden poner en ella. Escape vuelve a la lista de ranuras. */
function OpcionesDeLaRanura({ ranura, alVolver }: PropsOpciones): React.JSX.Element {

	// Se monta después que su lista: recibe las teclas antes, y solo se queda con Escape.
	useTeclado((evento) => {
		if (teclaDeEvento(evento) !== TECLA_SALIR) return false;
		alVolver();
		return true;
	});

	const letras = letrasDelEquipo();
	const opciones: Opcion[] = [];
	if (ranura.item && !ranura.motivo) {
		opciones.push({ id: 'quitar', texto: `Remove ${ ranura.item }`, motivo: ranura.motivoParaQuitar });
	}
	ranura.candidatos.forEach((candidato) => opciones.push({
		id: String(candidato.indice),
		texto: <><span style={ { color: candidato.color } }>{ candidato.simbolo }</span> { candidato.nombre }</>,
		detalle: candidato.comparacion,
		motivo: candidato.motivo,
	}));
	opciones.forEach((opcion, i) => opcion.letra = letras[i]);

	function elegir(opcion: Opcion): void {
		if (opcion.id === 'quitar') {
			quitarDeLaRanura(ranura.ranura);
		} else {
			equiparItem(Number(opcion.id));
		}
	}

	return (
		<div className="inventario-acciones">
			<div className="inventario-acciones-titulo">{ ranura.nombre }:</div>
			<ListaDeOpciones etiqueta={ `${ ranura.nombre } options` } opciones={ opciones } alElegir={ elegir } />
		</div>
	);
}
