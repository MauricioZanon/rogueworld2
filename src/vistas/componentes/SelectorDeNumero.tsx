import React, { useRef, useState } from 'react';
import { TECLA_SALIR, Tecla, mostrarTecla } from '../gamescreen/controllers/teclas';
import { useTeclado } from './useTeclado';

type Props = {
	/** Qué número se elige (`Health`, `Reputation with villagers`). */
	etiqueta: string;
	minimo: number;
	maximo: number;
	/** Con el que empieza; por defecto, el mínimo. */
	inicial?: number;
	/** Cuánto suman y restan `PageUp` y `PageDown`. */
	pasoGrande?: number;
	/** Algo que decir del número elegido. */
	detalle?: (valor: number) => string;
	alConfirmar: (valor: number) => void;
	alCancelar: () => void;
};

const TECLA_ACEPTAR: Tecla = 'Enter';
const MAS: string[] = ['ArrowUp', 'ArrowRight', '+'];
const MENOS: string[] = ['ArrowDown', 'ArrowLeft'];
const SIGNO = '-';

/**
 * Elegir un número entre `minimo` y `maximo` (DBG-5 de `specs/archivo/menu-de-debug.md`): como el `SelectorDeCantidad`, pero el mínimo
 * puede ser negativo, empieza en `inicial` y tiene un paso grande. Con el teclado: las flechas suman y restan uno, `PageUp` y
 * `PageDown` el paso grande, Inicio y Fin van al mínimo y al máximo, los dígitos escriben el número (el primero reemplaza al
 * que había), `-` le cambia el signo, Retroceso borra, Enter acepta y Escape cancela. Nunca sale del rango. Se queda con
 * todas las teclas salvo Tab.
 */
export default function SelectorDeNumero({
	etiqueta, minimo, maximo, inicial = minimo, pasoGrande = 10, detalle, alConfirmar, alCancelar,
}: Props): React.JSX.Element {

	const [texto, setTexto] = useState(String(limitar(inicial, minimo, maximo)));
	// Las teclas pueden llegar antes de que React vuelva a renderizar: se leen de acá.
	const actual = useRef({ texto, reemplazar: true });
	const valor = textoAValor(texto);

	function cambiar(nuevo: string, reemplazar = false): void {
		actual.current = { texto: nuevo, reemplazar };
		setTexto(nuevo);
	}

	function fijar(numero: number): void {
		cambiar(String(limitar(numero, minimo, maximo)), true);
	}

	function sumar(paso: number): void {
		fijar((textoAValor(actual.current.texto) ?? 0) + paso);
	}

	function escribir(digito: string): void {
		const { texto: anterior, reemplazar } = actual.current;
		// Al reemplazar, el signo se conserva.
		const signo = anterior.startsWith(SIGNO) ? SIGNO : '';
		const base = reemplazar ? signo : anterior;
		const nuevo = base + digito;
		const numero = textoAValor(nuevo);
		// Sin pasarse: escribir de más deja el máximo (o el mínimo).
		cambiar(numero === null ? nuevo : String(limitar(numero, minimo, maximo)));
	}

	function cambiarSigno(): void {
		if (minimo >= 0) return;
		const { texto: anterior } = actual.current;
		const nuevo = anterior.startsWith(SIGNO) ? anterior.slice(1) : SIGNO + anterior;
		const numero = textoAValor(nuevo);
		cambiar(numero === null ? nuevo : String(limitar(numero, minimo, maximo)));
	}

	function confirmar(): void {
		const numero = textoAValor(actual.current.texto);
		if (numero !== null) alConfirmar(limitar(numero, minimo, maximo));
	}

	useTeclado((evento) => {
		const { key } = evento;
		if (/^\d$/.test(key)) escribir(key);
		else if (key === SIGNO) cambiarSigno();
		else if (MAS.includes(key)) sumar(1);
		else if (MENOS.includes(key)) sumar(-1);
		else if (key === 'PageUp') sumar(pasoGrande);
		else if (key === 'PageDown') sumar(-pasoGrande);
		else if (key === 'Home') fijar(minimo);
		else if (key === 'End') fijar(maximo);
		else if (key === 'Backspace') cambiar(actual.current.texto.slice(0, -1));
		else if (key === TECLA_ACEPTAR) confirmar();
		else if (key === TECLA_SALIR) alCancelar();
		else return key !== 'Tab';
		return true;
	});

	return (
		<div className="selector-de-cantidad" role="group" aria-label={ etiqueta }>
			<div className="selector-fila">
				<span>{ etiqueta }:</span>
				<button className="boton-dialogo" aria-label="Less" title={ `Less (${ mostrarTecla('ArrowDown') })` } onClick={ () => sumar(-1) }>−</button>
				<input
					className="selector-campo"
					aria-label={ etiqueta }
					type="text"
					inputMode="numeric"
					value={ texto }
					onChange={ (evento) => cambiar(evento.target.value.replace(/[^\d-]/g, '')) }
				/>
				<button className="boton-dialogo" aria-label="More" title={ `More (${ mostrarTecla('ArrowUp') })` } onClick={ () => sumar(1) }>+</button>
				<span className="selector-maximo">{ minimo } to { maximo }</span>
			</div>
			{ detalle && valor !== null && <div className="selector-detalle">{ detalle(valor) }</div> }
			<div className="dialogo-botones">
				<button className="boton-dialogo" disabled={ valor === null } onClick={ confirmar }>OK ({ mostrarTecla(TECLA_ACEPTAR) })</button>
				<button className="boton-dialogo" onClick={ alCancelar }>Cancel ({ mostrarTecla(TECLA_SALIR) })</button>
			</div>
		</div>
	);
}

/** El número del texto, o `null` si no es uno (vacío, o solo el signo). */
function textoAValor(texto: string): number | null {
	return /^-?\d+$/.test(texto) ? Number(texto) : null;
}

function limitar(valor: number, minimo: number, maximo: number): number {
	return Math.max(minimo, Math.min(maximo, valor));
}
