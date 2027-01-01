import React from 'react';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { pedirDondeMinar } from '../controllers/accionesDelJugador';
import { COMANDOS } from '../controllers/comandos';
import { elegirDelMenu } from '../controllers/menuContextual';
import { COMANDOS_DEL_MENU, MINAR, accionesDelLugar, comandoCubiertoPorElLugar, motivosDelMenuDeAcciones, nombreEnElMenu } from '../controllers/menuDeAcciones';
import PlayerViewController from '../controllers/PlayerViewController';
import { IdComando, teclasDe } from '../controllers/teclas';

/** El prefijo del id de las opciones del grupo `Here`: el resto es su índice en `accionesDelLugar`. */
const DEL_LUGAR = 'lugar:';

/**
 * El menú de acciones (PANT-3, PANT-4): primero lo que se puede hacer por estar donde está el jugador (`Here`, MENL-2 de
 * `specs/archivo/mejoras-de-interfaz.md`: abrir la puerta de al lado, beber del río), después cada comando común con su tecla,
 * los que se pueden usar ahora y después los demás, con el motivo. Elegir uno (con un clic, su tecla o las flechas y
 * Enter) cierra el menú y hace lo mismo que su tecla; uno de `Here`, esa acción en ese tile, como el menú contextual. La
 * tecla del menú y Escape lo cierran. Con el juego en pausa, todo se calcula al dibujarlo.
 */
export default function VentanaAcciones(): React.JSX.Element {

	const cerrar = (): void => useStore.getState().setVentana(null);
	const motivos = motivosDelMenuDeAcciones();
	const lugar = accionesDelLugar(useStore.getState().player);
	const comandos = COMANDOS_DEL_MENU.filter((id) => !comandoCubiertoPorElLugar(id, lugar));
	const opcion = (id: IdComando): Opcion => ({
		id,
		texto: nombreEnElMenu(id),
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
					...lugar.map(({ texto }, i): Opcion => ({ id: `${ DEL_LUGAR }${ i }`, texto, grupo: 'Here' })),
					...comandos.filter((id) => !motivos[id]).map(opcion),
					...comandos.filter((id) => motivos[id]).map(opcion),
				] }
				alElegir={ ({ id }) => {
					cerrar();
					if (id.startsWith(DEL_LUGAR)) {
						const { accion, posicion } = lugar[Number(id.slice(DEL_LUGAR.length))];
						if (accion === MINAR) pedirDondeMinar();
						else elegirDelMenu(posicion, accion);
						return;
					}
					PlayerViewController.resolverBoton(id as IdComando);
				} }
			/>
		</Ventana>
	);
}
