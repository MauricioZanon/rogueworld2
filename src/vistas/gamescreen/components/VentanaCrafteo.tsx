import React, { useState } from 'react';
import { itemQueLleva } from '../../../entidades/reparacion';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import { TECLA_PESTAÑA, pasoDePestaña, pestañaAlPaso } from '../../componentes/tabs';
import Ventana from '../../componentes/Ventana';
import { craftear } from '../controllers/accionesDelJugador';
import {
	PESTAÑA_REPARAR, PISTA_PARA_APRENDER, PestañaDeCrafteo, nombreDeLaCategoria, pestañasDeLaPantalla, recetasParaLaPantalla,
	reparacionesParaLaPantalla
} from '../controllers/controlCrafteo';
import { repararItem } from '../controllers/controlInventario';
import { Tecla, mostrarTecla } from '../controllers/teclas';

const TECLA_BORRAR: Tecla = 'Backspace';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/** Una tecla que escribe en la búsqueda: un solo carácter que se ve (letras, números, espacios, signos). */
function escribe(tecla: Tecla): boolean {
	return tecla.length === 1;
}

/**
 * La pantalla de crafteo (spec `specs/archivo/21-recetas-y-crafteo.md`, CRI-2, CRI-3): pestañas de categorías (un clic, Tab o Shift+Tab), una búsqueda
 * que se escribe con el teclado (Backspace borra) y la lista de recetas, primero las que se pueden hacer; al resaltar
 * una, lo que pide y qué es, al lado (también lo que falta, que no va en la lista: MEN-7 de `specs/mejoras-menores.md`). Solo las recetas que conoce, y debajo cómo se aprenden otras (API-1 de `specs/archivo/22-aprender-recetas.md`).
 * Elegir una (un clic o Enter) cierra la pantalla y empieza a hacerla (o, si se construye, entra en el modo construir:
 * `controllers/construir.ts`). Con algo gastado, la pestaña `Repair` lista lo que se puede reparar (DUI-2 de
 * `specs/archivo/54-desgaste-y-reparacion.md`), y elegirlo empieza a repararlo. Las opciones no tienen
 * letras: todas las teclas que escriben van a la búsqueda. Lee al jugador al dibujarse; con la ventana abierta, el
 * juego está en pausa.
 */
export default function VentanaCrafteo(): React.JSX.Element {

	const jugador = useStore((state) => state.player);
	// La pestaña con que se abre (el comando Build: CONI-1 de `specs/archivo/23-construccion-y-muebles.md`), si tiene recetas que conoce.
	const ventana = useStore((state) => state.ventana);
	const pedida = ventana?.tipo === 'crafteo' ? ventana.categoria ?? null : null;
	const [categoria, setCategoria] = useState<PestañaDeCrafteo>(
		() => (pestañasDeLaPantalla(jugador).includes(pedida) ? pedida : null)
	);
	const [busqueda, setBusqueda] = useState('');

	const reparando = categoria === PESTAÑA_REPARAR;
	const recetas = reparando ? reparacionesParaLaPantalla(jugador, busqueda) : recetasParaLaPantalla(jugador, { categoria, busqueda });
	const opciones: Opcion[] = recetas.map(({ id, texto, grupo, motivo, detalle }) => ({ id, texto, grupo, motivo, detalle }));

	function elegir(opcion: Opcion): void {
		cerrar();
		if (reparando) {
			repararItem(itemQueLleva(jugador, Number(opcion.id)));
		} else {
			craftear(opcion.id);
		}
	}

	function resolverTecla(tecla: Tecla, evento: KeyboardEvent): boolean {
		const paso = pasoDePestaña(tecla, evento);
		if (paso) {
			setCategoria(pestañaAlPaso(pestañasDeLaPantalla(jugador), categoria, paso));
			return true;
		}
		if (tecla === TECLA_BORRAR) {
			setBusqueda(busqueda.slice(0, -1));
			return true;
		}
		if (escribe(tecla)) {
			setBusqueda(busqueda + tecla);
			return true;
		}
		return false;
	}

	return (
		<Ventana titulo="Craft" clase="ventana-crafteo" alCerrar={ cerrar } alPresionarTecla={ resolverTecla }>
			<div className="crafteo-categorias" role="tablist" aria-label="Categories">
				{ pestañasDeLaPantalla(jugador).map((otra) => (
					<button
						key={ otra ?? 'todas' }
						role="tab"
						aria-selected={ otra === categoria }
						className={ 'crafteo-categoria' + (otra === categoria ? ' elegida' : '') }
						onClick={ () => setCategoria(otra) }
					>
						{ nombreDeLaCategoria(otra) }
					</button>
				)) }
				<span className="crafteo-ayuda">({ mostrarTecla(TECLA_PESTAÑA) })</span>
			</div>
			<div className="crafteo-busqueda" aria-live="polite">
				Search: <span className="crafteo-texto-buscado">{ busqueda }</span>
				<span className="crafteo-ayuda">{ busqueda ? ` (${ mostrarTecla(TECLA_BORRAR) } deletes)` : ' type to filter' }</span>
			</div>
			{ opciones.length
				? <ListaDeOpciones key={ `${ categoria }-${ busqueda }` } etiqueta={ reparando ? 'Repairs' : 'Recipes' } opciones={ opciones } alElegir={ elegir } detalleAlLado motivosEnElDetalle />
				: <div className="crafteo-vacia">{ reparando ? 'Nothing to repair matches.' : 'No recipes match.' }</div> }
			<div className="crafteo-pista">{ PISTA_PARA_APRENDER }</div>
		</Ventana>
	);
}
