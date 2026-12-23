import React, { useState } from 'react';
import DialogoDeConfirmacion from '../../componentes/DialogoDeConfirmacion';
import ListaDeOpciones from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { abandonar, accionesDelEncargo, cerrarEncargos, opcionesDeEncargos, preguntaParaAbandonar, verEnElMapa } from '../controllers/controlEncargos';
import { Tecla, teclasDe } from '../controllers/teclas';

/**
 * Los encargos activos del jugador (`Jobs`, ENI-2 de `specs/archivo/59-encargos.md`): cada uno con su progreso y los días que le quedan, y al
 * resaltarlo, quién lo paga. Elegir uno muestra sus acciones: verlo en el mapa o abandonarlo, que pregunta antes. Su tecla también la
 * cierra.
 */
export default function VentanaEncargos(): React.JSX.Element {
	const [elegido, setElegido] = useState<string | null>(null);
	const [abandonando, setAbandonando] = useState(false);
	const opciones = opcionesDeEncargos();
	const cual = opciones.find(({ id }) => id === elegido);

	function cerrarConSuTecla(tecla: Tecla): boolean {
		if (!teclasDe('encargos').includes(tecla)) return false;
		cerrarEncargos();
		return true;
	}

	return (
		<Ventana titulo="Jobs" clase="ventana-encargos" alCerrar={ cerrarEncargos } alPresionarTecla={ cerrarConSuTecla }>
			{ opciones.length
				? <ListaDeOpciones etiqueta="Jobs" opciones={ opciones } alElegir={ ({ id }) => setElegido(id) } />
				: <p>You have no jobs. Ask for work in a village.</p> }
			{ cual && (
				<div className="inventario-acciones">
					<div className="inventario-acciones-titulo">{ cual.texto }:</div>
					<ListaDeOpciones
						key={ cual.id }
						etiqueta="Actions"
						opciones={ accionesDelEncargo() }
						alElegir={ ({ id }) => (id === 'mapa' ? verEnElMapa(cual.id) : setAbandonando(true)) }
					/>
				</div>
			) }
			{ cual && abandonando && (
				<DialogoDeConfirmacion
					pregunta={ preguntaParaAbandonar(cual.id) }
					alResponder={ (si) => {
						setAbandonando(false);
						if (si) abandonar(cual.id);
					} }
				/>
			) }
		</Ventana>
	);
}
