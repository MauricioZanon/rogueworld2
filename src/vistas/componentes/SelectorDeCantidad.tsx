import React, { useRef, useState } from 'react';
import { TECLA_SALIR, Tecla, mostrarTecla } from '../gamescreen/controllers/teclas';
import { useTeclado } from './useTeclado';

type Props = {
	/** La mayor cantidad que se puede elegir (la menor es 1). */
	maximo: number;
	/** Con la que empieza; por defecto, el máximo. */
	inicial?: number;
	/** Algo que decir de la cantidad elegida (por ejemplo, cuánto pesa). */
	detalle?: (cantidad: number) => string;
	alConfirmar: (cantidad: number) => void;
	alCancelar: () => void;
};

const TECLA_ACEPTAR: Tecla = 'Enter';
const MAS: string[] = ['ArrowUp', 'ArrowRight', '+'];
const MENOS: string[] = ['ArrowDown', 'ArrowLeft', '-'];
const PRIMERA = 'Home';
const TODAS = 'End';

/**
 * Elegir cuántas unidades de una pila (PILI-2 de `specs/archivo/pilas-de-items.md`): un número entre 1 y `maximo`, con botones
 * para restar, sumar y elegir todas, un campo para escribirlo y los botones para aceptar o cancelar. Con el teclado:
 * las flechas suman y restan uno, Inicio va a 1, Fin al máximo, los dígitos escriben el número (el primero reemplaza al
 * que había), Retroceso borra, Enter acepta y Escape cancela. Nunca pasa del máximo; vacío, no se puede aceptar.
 * Mientras está montado se queda con todas las teclas salvo Tab: dentro de una ventana, tapa lo que esté debajo, y
 * Escape cancela sin cerrar la ventana.
 */
export default function SelectorDeCantidad({ maximo, inicial = maximo, detalle, alConfirmar, alCancelar }: Props): React.JSX.Element {

	const [texto, setTexto] = useState(String(limitar(inicial, maximo)));
	// Las teclas pueden llegar antes de que React vuelva a renderizar: el texto y si el próximo dígito lo reemplaza se
	// leen de acá.
	const actual = useRef({ texto, reemplazar: true });
	const cantidad = texto === '' ? null : Number(texto);

	function cambiar(nuevo: string, reemplazar = false): void {
		const digitos = nuevo.replace(/\D/g, '');
		const valor = digitos === '' ? '' : String(limitar(Number(digitos), maximo, 0));
		const limpio = valor === '0' ? '' : valor;
		actual.current = { texto: limpio, reemplazar };
		setTexto(limpio);
	}

	function sumar(paso: number): void {
		const valor = actual.current.texto === '' ? 0 : Number(actual.current.texto);
		cambiar(String(limitar(valor + paso, maximo)), true);
	}

	function escribir(digito: string): void {
		const { texto: anterior, reemplazar } = actual.current;
		cambiar(reemplazar ? digito : anterior + digito);
	}

	function confirmar(): void {
		if (actual.current.texto !== '') alConfirmar(Number(actual.current.texto));
	}

	useTeclado((evento) => {
		const { key } = evento;
		if (/^\d$/.test(key)) escribir(key);
		else if (MAS.includes(key)) sumar(1);
		else if (MENOS.includes(key)) sumar(-1);
		else if (key === PRIMERA) cambiar('1', true);
		else if (key === TODAS) cambiar(String(maximo), true);
		else if (key === 'Backspace') cambiar(actual.current.texto.slice(0, -1));
		else if (key === TECLA_ACEPTAR) confirmar();
		else if (key === TECLA_SALIR) alCancelar();
		// Tab mueve el foco; las demás no hacen nada, tampoco en lo que está debajo.
		else return key !== 'Tab';
		return true;
	});

	return (
		<div className="selector-de-cantidad" role="group" aria-label="Elegir la cantidad">
			<div className="selector-fila">
				<button className="boton-dialogo" aria-label="Uno menos" title={ `Uno menos (${ mostrarTecla('ArrowDown') })` } onClick={ () => sumar(-1) }>−</button>
				<input
					className="selector-campo"
					aria-label="Cantidad"
					type="text"
					inputMode="numeric"
					value={ texto }
					onChange={ (evento) => cambiar(evento.target.value) }
				/>
				<button className="boton-dialogo" aria-label="Uno más" title={ `Uno más (${ mostrarTecla('ArrowUp') })` } onClick={ () => sumar(1) }>+</button>
				<span className="selector-maximo">de { maximo }</span>
				<button className="boton-dialogo" aria-label="Todo" title={ `Todo (${ mostrarTecla(TODAS) })` } onClick={ () => cambiar(String(maximo), true) }>
					Todo ({ mostrarTecla(TODAS) })
				</button>
			</div>
			{ detalle && cantidad !== null && <div className="selector-detalle">{ detalle(cantidad) }</div> }
			<div className="dialogo-botones">
				<button className="boton-dialogo" disabled={ cantidad === null } onClick={ confirmar }>Aceptar ({ mostrarTecla(TECLA_ACEPTAR) })</button>
				<button className="boton-dialogo" onClick={ alCancelar }>Cancelar ({ mostrarTecla(TECLA_SALIR) })</button>
			</div>
		</div>
	);
}

/** El valor entre `minimo` y `maximo`. */
function limitar(valor: number, maximo: number, minimo = 1): number {
	return Math.max(minimo, Math.min(maximo, valor));
}
