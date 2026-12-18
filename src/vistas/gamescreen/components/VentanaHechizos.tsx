import React from 'react';
import { MAXIMO_EN_LA_BARRA, hechizosDisponibles } from '../../../entidades/magia/pergaminos';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { empezarALanzar, motivoGeneral, paraMostrar, textoDelHechizoDisponible } from '../controllers/lanzar';
import { IdComando, comandoDeTecla, teclasDe } from '../controllers/teclas';
import { describirHechizo } from '../utils/describirHechizo';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/**
 * Los hechizos que el jugador puede lanzar (HEZI-3 de `specs/archivo/34-mana-y-hechizos.md`, APHI-1 de `specs/archivo/35-aprender-hechizos.md`): todos,
 * los que conoce en `Known` y los de sus pergaminos en `Scrolls`, con su letra y la tecla de la barra (los nueve primeros), deshabilitados con el motivo, y al lado lo que se sabe de cada uno (`describirHechizo`). Elegir uno cierra la ventana y lo
 * lanza o entra en el modo apuntar. Como el juego está en pausa mientras está abierta, todo se calcula al dibujarla.
 */
export default function VentanaHechizos(): React.JSX.Element {
	const { player } = useStore.getState();
	const letras = 'abcdefghijklmnopqrstuvwxyz';
	const opciones: Opcion[] = hechizosDisponibles(player).map((disponible, i) => ({
		id: disponible.hechizo.id,
		letra: letras[i],
		grupo: disponible.conocido ? 'Known' : 'Scrolls',
		texto: textoDelHechizoDisponible(paraMostrar(disponible)),
		// Las teclas de la barra, solo para los que están en ella (APHI-1 de `specs/archivo/35-aprender-hechizos.md`).
		...(i < MAXIMO_EN_LA_BARRA ? { teclas: teclasDe(`hechizo_${ i + 1 }` as IdComando) } : {}),
		motivo: motivoGeneral(player, disponible),
		detalle: describirHechizo(player, disponible.hechizo, { pergamino: !disponible.conocido }),
	}));

	return (
		<Ventana
			titulo="Cast a spell"
			clase="ventana-personaje"
			alCerrar={ cerrar }
			alPresionarTecla={ (tecla) => {
				// La tecla que la abrió también la cierra, como la del inventario.
				if (comandoDeTecla(tecla) !== 'lanzar') return false;
				cerrar();
				return true;
			} }
		>
			<ListaDeOpciones etiqueta="Spells" opciones={ opciones } alElegir={ (opcion) => empezarALanzar(opcion.id) } detalleAlLado />
		</Ventana>
	);
}
