import React, { useState } from 'react';
import { VerboDeUso } from '../../../datos/esquemas/componentes';
import { VistaInventario } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import SelectorDeCantidad from '../../componentes/SelectorDeCantidad';
import Ventana from '../../componentes/Ventana';
import { abrirEnciclopedia } from '../controllers/controlEnciclopedia';
import { equiparItem } from '../controllers/controlEquipo';
import {
	arrojarItem, cerrarInventario, encenderItem, leerItem, llenarItem, recargarItem, repararDelInventario, resolverTeclaDelInventario, sembrarItem, soltarItem, usarItem
} from '../controllers/controlInventario';
import { lanzarItem } from '../controllers/lanzar';
import { IdComando, teclasDe } from '../controllers/teclas';

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

type Props = { vista: VistaInventario };

const TITULOS: Record<VistaInventario['modo'], string> = {
	ver: 'Inventory',
	soltar: 'Drop what?',
	usar: 'Use what?',
	comer: 'Eat or drink what?',
	arrojar: 'Throw what?',
};

/** El título: el del modo o, arrojando a alguien desde el menú contextual, `Throw what at the goblin?`. */
function tituloDe(vista: VistaInventario): string {
	return vista.objetivo?.nombre ? `Throw what at the ${ vista.objetivo.nombre }?` : TITULOS[vista.modo];
}

/** Cómo se llama la acción de uso de cada verbo, y el comando cuyas teclas la eligen (USOI-3). */
const ACCIONES_DE_USO: Record<VerboDeUso, { texto: string; comando: IdComando }> = {
	comer: { texto: 'Eat', comando: 'comer' },
	beber: { texto: 'Drink', comando: 'comer' },
	usar: { texto: 'Use', comando: 'usar' },
};

/**
 * El inventario (VENT-5): los items por categoría (MEN-2 de `specs/mejoras-menores.md`), con sus letras, y el peso; al resaltar uno se ve su descripción (USOI-4) en una
 * columna al lado de la lista, como en la pantalla del personaje: la ventana tiene un tamaño fijo. Viendo,
 * elegir un item muestra sus acciones (comer, beber o usar, si es usable (USOI-3); leer, si se lee (API-2 de
 * `specs/archivo/22-aprender-recetas.md`); lanzar, si es un pergamino (HEZI-5 de `specs/archivo/34-mana-y-hechizos.md`); equipar, si es equipable, con lo
 * que cambiaría mientras está resaltada (EQI-3, EQI-4), y soltar) en otra lista, que recibe las teclas antes que la de
 * los items; soltando, elegirlo lo suelta; usando o comiendo, solo están los usables o lo que se come y se bebe
 * (los que no se pueden usar ahora, deshabilitados con el motivo), y elegirlo lo usa (USOI-2). Soltar una pila de más
 * de una unidad pregunta cuántas con el selector de cantidad (PILI-3), que empieza en todas; Escape vuelve a la lista.
 * Cerrar (Escape, el botón o la tecla del inventario) vuelve al juego.
 * `elegido` y `soltando` son posiciones en el inventario (`ItemMostrado.indice`).
 */
export default function VentanaInventario({ vista }: Props): React.JSX.Element {

	const [elegido, setElegido] = useState<number | null>(null);
	/** El item del que se está eligiendo cuántas soltar. */
	const [soltando, setSoltando] = useState<number | null>(null);
	const itemElegido = vista.items.find((item) => item.indice === elegido);
	const itemSoltando = vista.items.find((item) => item.indice === soltando);
	const usando = vista.modo === 'usar' || vista.modo === 'comer';

	const opciones: Opcion[] = vista.items.map((item) => ({
		id: String(item.indice),
		letra: item.letra,
		grupo: item.categoria,
		texto: <><span style={ { color: item.color } }>{ item.simbolo }</span> { item.nombre }</>,
		detalle: item.descripcion,
		...(usando ? { motivo: item.uso?.motivo ?? item.lectura?.motivo ?? item.pergamino?.motivo } : {}),
		...(vista.modo === 'arrojar' ? { motivo: item.arrojar?.motivo } : {}),
	}));

	const accionDeUso = itemElegido?.uso && ACCIONES_DE_USO[itemElegido.uso.verbo];
	const acciones: Opcion[] = [
		...(accionDeUso
			? [{ id: 'usar', texto: accionDeUso.texto, teclas: teclasDe(accionDeUso.comando), motivo: itemElegido.uso.motivo }]
			: []),
		...(itemElegido?.lectura
			? [{ id: 'leer', texto: 'Read', teclas: teclasDe('usar'), motivo: itemElegido.lectura.motivo }]
			: []),
		...(itemElegido?.pergamino
			? [{ id: 'lanzar', texto: 'Cast', teclas: teclasDe('lanzar'), motivo: itemElegido.pergamino.motivo }]
			: []),
		...(itemElegido?.estudio
			? [{ id: 'leer', texto: 'Study', motivo: itemElegido.estudio.motivo }]
			: []),
		...(itemElegido?.luz
			? [{ id: 'encender', texto: 'Light', teclas: teclasDe('luz'), motivo: itemElegido.luz.motivo }]
			: []),
		...(itemElegido?.luz?.recarga
			? [{ id: 'recargar', texto: 'Refill', motivo: itemElegido.luz.recarga.motivo }]
			: []),
		...(itemElegido?.comparacion
			? [{ id: 'equipar', texto: 'Equip', teclas: teclasDe('equipo'), detalle: itemElegido.comparacion, motivo: itemElegido.motivoParaEquipar }]
			: []),
		// Los dos, AGRU-3 de `specs/archivo/55-agricultura-y-conservacion.md`.
		...(itemElegido?.llenar
			? [{ id: 'llenar', texto: 'Fill the flask', motivo: itemElegido.llenar.motivo }]
			: []),
		...(itemElegido?.sembrar
			? [{ id: 'sembrar', texto: 'Sow', motivo: itemElegido.sembrar.motivo }]
			: []),
		// DUI-2 de `specs/archivo/54-desgaste-y-reparacion.md`.
		...(itemElegido?.reparar
			? [{ id: 'reparar', texto: 'Repair', motivo: itemElegido.reparar.motivo }]
			: []),
		{ id: 'arrojar', texto: 'Throw', teclas: teclasDe('arrojar'), motivo: itemElegido?.arrojar?.motivo },
		{ id: 'soltar', texto: 'Drop', teclas: teclasDe('soltar') },
		// Su entrada de la enciclopedia (ENCV-5 de `specs/archivo/25-ayuda-en-el-juego.md`).
		{ id: 'buscar', texto: 'Look up', teclas: teclasDe('enciclopedia') },
	];

	function elegirAccion(opcion: Opcion): void {
		if (opcion.id === 'usar') {
			usarItem(elegido);
		} else if (opcion.id === 'leer') {
			leerItem(elegido);
		} else if (opcion.id === 'lanzar') {
			lanzarItem(elegido);
		} else if (opcion.id === 'encender') {
			encenderItem(elegido);
		} else if (opcion.id === 'recargar') {
			recargarItem(elegido);
		} else if (opcion.id === 'llenar') {
			llenarItem(elegido);
		} else if (opcion.id === 'sembrar') {
			sembrarItem(elegido);
		} else if (opcion.id === 'reparar') {
			repararDelInventario(elegido);
		} else if (opcion.id === 'equipar') {
			equiparItem(elegido);
		} else if (opcion.id === 'arrojar') {
			arrojarItem(elegido);
		} else if (opcion.id === 'buscar') {
			abrirEnciclopedia({ categoria: 'items', id: itemElegido.idDefinicion });
		} else {
			soltar(elegido);
		}
	}

	/** Un item suelto se suelta directo; de una pila, se pregunta cuántas. */
	function soltar(indice: number): void {
		if (vista.items.find((item) => item.indice === indice)?.cantidad > 1) {
			setSoltando(indice);
		} else {
			soltarItem(indice);
		}
	}

	function elegirItem(opcion: Opcion): void {
		const indice = Number(opcion.id);
		if (vista.modo === 'soltar') {
			soltar(indice);
		} else if (vista.modo === 'arrojar') {
			arrojarItem(indice, vista.objetivo?.posicion);
		} else if (usando && vista.items.find((item) => item.indice === indice)?.lectura) {
			leerItem(indice);
		} else if (usando && vista.items.find((item) => item.indice === indice)?.pergamino) {
			lanzarItem(indice);
		} else if (usando) {
			usarItem(indice);
		} else {
			setElegido(indice);
		}
	}

	function soltarCantidad(cantidad: number): void {
		const indice = soltando;
		setSoltando(null);
		soltarItem(indice, cantidad);
	}

	return (
		<Ventana
			titulo={ tituloDe(vista) }
			clase="ventana-inventario"
			alCerrar={ cerrarInventario }
			alPresionarTecla={ (tecla) => resolverTeclaDelInventario(tecla, vista.modo) }
		>
			<div className="inventario-peso" title={ vista.explicacionPeso }>Weight: { redondear(vista.peso) } / { vista.pesoMaximo } kg{ vista.encumbrance && ` (${ vista.encumbrance })` }</div>
			{ vista.items.length === 0
				? <div>You aren&apos;t carrying anything.</div>
				: <ListaDeOpciones etiqueta="Items" opciones={ opciones } alElegir={ elegirItem } detalleAlLado /> }
			{ itemSoltando && (
				<div className="inventario-acciones">
					<div className="inventario-acciones-titulo">How many do you drop? ({ itemSoltando.nombre })</div>
					{ /* Con la key, al elegir otra pila el selector vuelve a empezar en todas. */ }
					<SelectorDeCantidad
						key={ soltando }
						maximo={ itemSoltando.cantidad }
						detalle={ (cantidad) => `${ redondear(cantidad * itemSoltando.pesoUnitario) } kg` }
						alConfirmar={ soltarCantidad }
						alCancelar={ () => setSoltando(null) }
					/>
				</div>
			) }
			{ !itemSoltando && vista.modo === 'ver' && itemElegido && (
				<div className="inventario-acciones">
					<div className="inventario-acciones-titulo">{ itemElegido.nombre }:</div>
					{ /* Con la key, al elegir otro item la lista vuelve a montarse con su primera acción resaltada. */ }
					<ListaDeOpciones key={ elegido } etiqueta="Actions" opciones={ acciones } alElegir={ elegirAccion } />
				</div>
			) }
		</Ventana>
	);
}
