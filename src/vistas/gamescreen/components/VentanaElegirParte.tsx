import React from 'react';
import { partesQueTrata } from '../../../entidades/cuerpo';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { usarItem } from '../controllers/controlInventario';
import { descripcionDeParte, lineasDelCuerpo } from '../utils/describirCuerpo';

const LETRAS = 'abcdefghijklmnopqrstuvwxyz';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

type Props = { indice: number };

/**
 * En qué parte usar el item en esa posición del inventario (PCI-5 de `specs/archivo/50-partes-del-cuerpo.md`): las del jugador en las que sirve, para
 * elegir con un clic, la letra o las flechas y Enter. Escape cancela. El juego está en pausa mientras está abierta.
 */
export default function VentanaElegirParte({ indice }: Props): React.JSX.Element | null {
	const jugador = useStore((state) => state.player);
	const item = jugador?.inventarioComp?.items[indice];
	if (!item) return null;
	const detalles = new Map(lineasDelCuerpo(jugador).map(({ id, detalle }) => [id, detalle]));
	const opciones = partesQueTrata(item, jugador).map((parte, i): Opcion => ({
		id: parte.id,
		letra: LETRAS[i],
		texto: descripcionDeParte(jugador, parte),
		detalle: detalles.get(`parte:${ parte.id }`),
	}));
	return (
		<Ventana titulo={ `Use the ${ item.nombreComp.nombre } on…` } clase="ventana-partes" alCerrar={ cerrar }>
			<ListaDeOpciones etiqueta="Body parts" opciones={ opciones } alElegir={ (opcion) => usarItem(indice, { confirmado: true, parte: opcion.id }) } />
		</Ventana>
	);
}
