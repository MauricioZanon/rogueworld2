import React from 'react';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { COMANDOS } from '../controllers/comandos';
import { COMANDOS_DEL_MENU, motivosDelMenuDeAcciones } from '../controllers/menuDeAcciones';
import PlayerViewController from '../controllers/PlayerViewController';
import { IdComando, teclasDe } from '../controllers/teclas';

/**
 * El menú de acciones (PANT-3, PANT-4): cada comando común con su tecla; primero los que se pueden usar ahora y después los
 * demás, con el motivo. Elegir uno (con un clic, su tecla o las flechas y Enter) cierra el menú y hace lo mismo que su
 * tecla. La tecla del menú y Escape lo cierran. Con el juego en pausa, los motivos se calculan al dibujarlo.
 */
export default function VentanaAcciones(): React.JSX.Element {

	const cerrar = (): void => useStore.getState().setVentana(null);
	const motivos = motivosDelMenuDeAcciones();
	const opcion = (id: IdComando): Opcion => ({
		id,
		texto: COMANDOS[id].nombre,
		teclas: teclasDe(id),
		motivo: motivos[id],
		grupo: motivos[id] ? 'Not now' : 'You can',
	});

	return (
		<Ventana
			titulo={ COMANDOS.acciones.nombre }
			alCerrar={ cerrar }
			alPresionarTecla={ (tecla) => {
				if (!teclasDe('acciones').includes(tecla)) return false;
				cerrar();
				return true;
			} }
		>
			<ListaDeOpciones
				etiqueta={ COMANDOS.acciones.nombre }
				opciones={ [
					...COMANDOS_DEL_MENU.filter((id) => !motivos[id]),
					...COMANDOS_DEL_MENU.filter((id) => motivos[id]),
				].map(opcion) }
				alElegir={ ({ id }) => {
					cerrar();
					PlayerViewController.resolverBoton(id as IdComando);
				} }
			/>
		</Ventana>
	);
}
