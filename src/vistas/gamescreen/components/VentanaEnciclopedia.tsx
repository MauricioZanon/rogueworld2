import React, { useMemo, useState } from 'react';
import { PESTAÑAS_DE_LA_ENCICLOPEDIA, PestañaDeLaEnciclopedia } from '../../../entidades/enciclopedia/conocimiento';
import { entradasDeLocaciones } from '../../../entidades/mapaDelMundo/conocimiento';
import { useStore } from '../../../store/store';
import ListaFiltrable, { OpcionFiltrable } from '../../componentes/ListaFiltrable';
import { TECLA_PESTAÑA, pasoDePestaña, pestañaAlPaso } from '../../componentes/tabs';
import Ventana from '../../componentes/Ventana';
import { NOMBRES_DE_LAS_CATEGORIAS, entradasConocidas } from '../controllers/controlEnciclopedia';
import { Tecla, mostrarTecla } from '../controllers/teclas';
import { entradaDeLaEnciclopedia } from '../utils/entradaDeLaEnciclopedia';

export const SIN_ENTRADAS = 'You haven\'t seen any yet.';
/** Las locaciones también se conocen de oídas. */
export const SIN_LOCACIONES = 'You don\'t know of any yet.';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/**
 * La enciclopedia (ENCV-2 de `specs/archivo/25-ayuda-en-el-juego.md`): una pestaña por categoría con cuántas entradas conoce el
 * personaje (un clic, Tab o Shift+Tab), una lista filtrable de las entradas ordenadas por nombre y, al lado, la resaltada con su
 * símbolo en su color. Abierta con un objetivo, empieza en su pestaña con esa entrada resaltada. Lee al jugador al
 * dibujarse; con la ventana abierta, el juego está en pausa. No cambia nada.
 */
export default function VentanaEnciclopedia(): React.JSX.Element {

	const jugador = useStore((state) => state.player);
	const ventana = useStore((state) => state.ventana);
	const objetivo = ventana?.tipo === 'enciclopedia' ? ventana.objetivo : undefined;
	const [categoria, setCategoria] = useState<PestañaDeLaEnciclopedia>(objetivo?.categoria ?? PESTAÑAS_DE_LA_ENCICLOPEDIA[0]);
	// Lo que sabe de las locaciones recorre su memoria: una vez por jugador (con la ventana abierta, el juego está en pausa).
	const locaciones = useMemo(() => entradasDeLocaciones(jugador), [jugador]);

	const ids = entradasConocidas(jugador, categoria, locaciones);
	const opciones: OpcionFiltrable[] = ids.map((id) => {
		const entrada = entradaDeLaEnciclopedia(categoria, id, jugador, locaciones);
		const simbolo = <span className="enciclopedia-simbolo" style={ { color: entrada.color } }>{ entrada.simbolo }</span>;
		return {
			id,
			texto: <>{ simbolo } { entrada.nombre }</>,
			busqueda: entrada.nombre,
			detalle: [<span key="titulo" className="enciclopedia-titulo">{ simbolo } { entrada.nombre }</span>, ...entrada.lineas],
		};
	});
	const inicial = objetivo?.categoria === categoria ? Math.max(0, ids.indexOf(objetivo.id)) : 0;

	function resolverTecla(tecla: Tecla, evento: KeyboardEvent): boolean {
		const paso = pasoDePestaña(tecla, evento);
		if (!paso) return false;
		setCategoria(pestañaAlPaso(PESTAÑAS_DE_LA_ENCICLOPEDIA, categoria, paso));
		return true;
	}

	return (
		<Ventana titulo="Encyclopedia" clase="ventana-enciclopedia" alCerrar={ cerrar } alPresionarTecla={ resolverTecla }>
			<div className="crafteo-categorias" role="tablist" aria-label="Categories">
				{ PESTAÑAS_DE_LA_ENCICLOPEDIA.map((otra) => (
					<button
						key={ otra }
						role="tab"
						aria-selected={ otra === categoria }
						className={ 'crafteo-categoria' + (otra === categoria ? ' elegida' : '') }
						onClick={ () => setCategoria(otra) }
					>
						{ NOMBRES_DE_LAS_CATEGORIAS[otra] } ({ entradasConocidas(jugador, otra, locaciones).length })
					</button>
				)) }
				<span className="crafteo-ayuda">({ mostrarTecla(TECLA_PESTAÑA) })</span>
			</div>
			{ opciones.length
				? <ListaFiltrable key={ categoria } etiqueta={ NOMBRES_DE_LAS_CATEGORIAS[categoria] } opciones={ opciones } alElegir={ () => undefined } detalleAlLado inicial={ inicial } />
				: <div className="crafteo-vacia">{ categoria === 'locaciones' ? SIN_LOCACIONES : SIN_ENTRADAS }</div> }
		</Ventana>
	);
}
