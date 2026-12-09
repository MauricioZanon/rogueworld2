import * as PIXI from "pixi.js";
import React, { useEffect, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import Entidad from '../../entidades/Entidad';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, modificarTx, modificarTy, obtenerGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { PuntoEnElMapa, useStore } from '../../store/store';
import { comenzarNuevaPartida } from '../../utils/partida/nuevaPartida';
import { Partida } from '../../utils/partida/Partida';
import SideBarVC from './components/SideBarVC';
import PlayerViewController from './controllers/PlayerViewController';
import './estilosGameScreen.css';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { capturarTeclado } from '../componentes/teclado';
import CapaDeVentanas from './components/CapaDeVentanas';
import TooltipDelMapa from './components/TooltipDelMapa';
import BarraDeAcciones from './components/BarraDeAcciones';
import { avanzarElJuego } from './utils/avanzarElJuego';
import PlanificadorDeDibujado from './utils/PlanificadorDeDibujado';
import { sincronizarSidebar } from './utils/sincronizarSidebar';
import { queSeVe } from './utils/queSeVe';
import { escucharCombate } from './utils/mensajesDeCombate';
import { escucharItems } from './utils/mensajesDeItems';
import { escucharCamino } from './utils/mensajesDeCamino';
import { escucharEfectos } from './utils/mensajesDeEfectos';
import { escucharActividades } from './utils/mensajesDeActividades';
import { escucharSkills } from './utils/mensajesDeSkills';
import { CELDAS_DEL_MAPA, Grilla, ajustarGrilla, celdaEnLaGrilla, posicionEnCanvas } from './utils/celdas';
import { sincronizarTooltip } from './utils/tooltip';

/** La app de PIXI de la pantalla montada: se crea al montarla y se destruye al desmontarla. */
let app: PIXI.Application | null = null;

/**
 * El mapa muestra siempre las mismas celdas (TAM-2): la resolución decide cuánto mide cada una (par) y el margen que
 * sobra alrededor de la grilla, que queda centrada.
 */
const cantidadTilesX = CELDAS_DEL_MAPA.x;
const cantidadTilesY = CELDAS_DEL_MAPA.y;
let grilla: Grilla = { tamaño: 18, margenX: 0, margenY: 0 };
let tamañoTiles = grilla.tamaño;
let fondos: PIXI.Graphics[][];
let simbolos: PIXI.Text[][];
let tiles: Tile[][];
const luzBase = {
	decimal: 0,
	hexa: "",
};
/** Color de los tiles que el jugador recuerda pero no ve. */
const COLOR_RECORDADO = '#5a5a5a';
/** El recuadro del modo mirar (tecla l) y la celda en la que está dibujado (`''` si no se dibuja). */
let cursor: PIXI.Graphics;
let celdaDelCursor = '';
const COLOR_CURSOR = 0xffd700;
/** La celda bajo el mouse (`null` si no está sobre el mapa) y el punto del mapa en que está el puntero. */
type CeldaSeñalada = { i: number; j: number; punto: PuntoEnElMapa };
let señalada: CeldaSeñalada | null = null;
/** El recuadro tenue de la celda bajo el mouse (MOUSE-3) y la celda en la que está dibujado. */
let recuadroDelPuntero: PIXI.Graphics;
let celdaDelRecuadro = '';
const COLOR_RECUADRO_PUNTERO = 0xffffff;
const ALFA_RECUADRO_PUNTERO = 0.35;
/** Decide qué celdas redibujar en cada frame (ninguna si nada cambió en pantalla). Uno nuevo por cada app: la primera vez dibuja todo. */
let planificadorDeDibujado: PlanificadorDeDibujado;
/** Cambió el tamaño del canvas: el game loop ajusta la grilla (una vez por frame, no por evento). */
let tamañoCambiado = false;

export default function GameScreenVC(): React.JSX.Element {

	const contenedor = useRef<HTMLDivElement>(null);
	const history = useHistory();

	// La consola muestra las muertes que ve el jugador, los items que recoge y suelta, por qué deja de seguir un
	// camino, sus efectos y sus actividades, mientras la pantalla de juego está montada.
	useEffect(() => escucharCombate(), []);
	useEffect(() => escucharItems(), []);
	useEffect(() => escucharCamino(), []);
	useEffect(() => escucharEfectos(), []);
	useEffect(() => escucharActividades(), []);
	useEffect(() => escucharSkills(), []);
	// Cerrar la ventana guarda la partida en curso (PART-4).
	useEffect(() => Partida.guardarAlCerrar(), []);

	// Mientras la pantalla está montada, el controlador del jugador es el dueño del teclado de abajo: las ventanas que se abren encima se lo quitan
	// mientras están abiertas. Con la partida terminada, Escape vuelve al menú (el sidebar también tiene el botón).
	const historyActual = useRef(history);
	historyActual.current = history;
	useEffect(() => capturarTeclado(
		(evento) => PlayerViewController.resolverKeyDown(evento, () => historyActual.current.push('/')),
		{ alFondo: true }
	), []);

	// La app se crea en cada montaje y se destruye al desmontar: así una segunda partida tiene su canvas, y el game
	// loop no sigue corriendo en el menú.
	useEffect(() => {
		// Sin jugador (por ejemplo, después de un hot reload que vació el store): una partida nueva, con todo reiniciado.
		if (!useStore.getState().player) {
			comenzarNuevaPartida();
		}
		crearApp(contenedor.current);
		armarGrilla();
		tamañoCambiado = false;
		// El canvas sigue el tamaño de su contenedor (`resizeTo`): al redimensionar la ventana cambia el tamaño de las
		// celdas, no su cantidad (TAM-2).
		app.renderer.on('resize', () => tamañoCambiado = true);
		escucharPuntero(app.view as HTMLCanvasElement);
		app.ticker.maxFPS = 15;
		app.ticker.add(gameLoop);
		return () => {
			app.destroy(true, { children: true });
			app = null;
			señalada = null;
			useStore.getState().setTooltip(null);
		};
	}, []);

	function gameLoop(): void {
		if (tamañoCambiado) {
			tamañoCambiado = false;
			ajustarAlTamaño();
		}
		dibujarTiles();
		dibujarCursor();
		// El tile bajo el mouse puede cambiar sin moverlo (se mueve el jugador, o lo que hay en el tile).
		sincronizarTooltip(señalada && tiles?.[señalada.i]?.[señalada.j] ? { tile: tiles[señalada.i][señalada.j], punto: señalada.punto } : null);
		dibujarRecuadroDelPuntero();
		// Con una ventana abierta, el juego está en pausa.
		avanzarElJuego();
		// En el mismo frame en que muere el jugador, en el modo normal se borra la partida guardada (PART-6); si sigue,
		// el autoguardado (PART-5).
		Partida.alTerminar().catch((error) => console.error('No se pudo borrar la partida guardada:', error));
		Partida.autoguardarSiHaceFalta(performance.now());
		// En cada frame y no solo al redibujar: el reloj puede avanzar sin que cambie nada en pantalla.
		sincronizarSidebar();
	}
	
	function crearApp(contenedorDelCanvas: HTMLDivElement) {
		app = new PIXI.Application({
			antialias: true,
			resizeTo: contenedorDelCanvas,
		});
		contenedorDelCanvas.appendChild(app.view as unknown as Node);
	}

	/**
	 * Arma la grilla de celdas para el tamaño actual del canvas: borra la anterior, crea los fondos, los símbolos y los
	 * recuadros del tamaño que entra, y redibuja todo en el próximo frame (con el jugador en el centro). La partida no se
	 * toca.
	 */
	function armarGrilla(): void {
		app.stage.removeChildren().forEach((hijo) => hijo.destroy({ children: true }));
		grilla = ajustarGrilla(app.screen.width, app.screen.height);
		tamañoTiles = grilla.tamaño;
		app.stage.position.set(grilla.margenX, grilla.margenY);
		inicializarFondos();
		inicializarSimbolos();
		inicializarCursor();
		// Uno nuevo dibuja todo la primera vez, y vuelve a pedir los tiles en pantalla.
		planificadorDeDibujado = new PlanificadorDeDibujado();
		tiles = [];
		celdaDelCursor = '';
		celdaDelRecuadro = '';
		señalada = null;
	}

	/**
	 * Al redimensionar: si cambió el tamaño de las celdas, rearma la grilla; si no, solo la vuelve a centrar (el margen
	 * pudo cambiar).
	 */
	function ajustarAlTamaño(): void {
		const nueva = ajustarGrilla(app.screen.width, app.screen.height);
		if (nueva.tamaño !== grilla.tamaño) {
			armarGrilla();
		} else {
			grilla = nueva;
			app.stage.position.set(grilla.margenX, grilla.margenY);
		}
	}
	
	function inicializarFondos(): void {
		fondos = [];
		for (let i = 0; i < cantidadTilesX; i++) {
			fondos[i] = [];
			for (let j = 0; j < cantidadTilesY; j++) {
				const fondo = new PIXI.Graphics();
				fondo.beginFill(0x000000);
				fondo.drawRect(tamañoTiles * i, tamañoTiles * j, tamañoTiles, tamañoTiles);
				fondo.endFill();
				app.stage.addChild(fondo);
				fondos[i][j] = fondo;
			}
		}
	}

	function inicializarSimbolos(): void {
		simbolos = [];
		for (let i = 0; i < cantidadTilesX; i++) {
			simbolos[i] = [];
			for (let j = 0; j < cantidadTilesY; j++) {
				const simbolo = new PIXI.Text("");
				simbolo.position.set(tamañoTiles * i, tamañoTiles * j);
				simbolo.anchor.set(0.5);
				// Los clics no los atiende PIXI: la celda sale de la posición del puntero (`escucharPuntero`).
				simbolo.eventMode = 'none';
				simbolo.x += tamañoTiles / 2;
				simbolo.y += tamañoTiles / 2;
				simbolo.style = {
					fontFamily: "\"Courier New\", Courier, monospace",
					fontWeight: "bolder",
					align: "center",
					fontSize: tamañoTiles,
					dropShadowAlpha: 0.66,
					dropShadowAngle: 0,
					dropShadowDistance: 2,
					padding: 55,
				};
				simbolos[i][j] = simbolo;
				fondos[i][j].addChild(simbolo);
			}
		}
	}
	
	/** Los recuadros, encima de todas las celdas (se agregan al stage después de los fondos) y sin recibir clics. */
	function inicializarCursor(): void {
		recuadroDelPuntero = new PIXI.Graphics();
		recuadroDelPuntero.eventMode = 'none';
		app.stage.addChild(recuadroDelPuntero);
		cursor = new PIXI.Graphics();
		cursor.eventMode = 'none';
		app.stage.addChild(cursor);
	}

	/**
	 * El mouse en el mapa (MOUSE-5): la celda sale de la posición del puntero sobre el canvas, no de un evento por
	 * celda, así que también funciona en las celdas negras. Clic izquierdo: la acción por defecto; clic derecho: el
	 * menú contextual (y no el del navegador); pasar el mouse: el tooltip, que actualiza el game loop.
	 */
	function escucharPuntero(lienzo: HTMLCanvasElement): void {
		lienzo.addEventListener('pointermove', (evento) => {
			señalada = celdaDelEvento(lienzo, evento);
		});
		lienzo.addEventListener('pointerleave', () => {
			señalada = null;
		});
		lienzo.addEventListener('pointerdown', (evento) => {
			if (evento.button !== 0) return;
			const tile = tileDeLaCelda(celdaDelEvento(lienzo, evento));
			if (tile) PlayerViewController.resolverClick(tile);
		});
		lienzo.addEventListener('contextmenu', (evento) => {
			evento.preventDefault();
			const celda = celdaDelEvento(lienzo, evento);
			const tile = tileDeLaCelda(celda);
			if (tile) PlayerViewController.resolverClickDerecho(tile, celda.punto);
		});
	}

	function celdaDelEvento(lienzo: HTMLCanvasElement, evento: MouseEvent): CeldaSeñalada | null {
		const rect = lienzo.getBoundingClientRect();
		const x = evento.clientX - rect.left;
		const y = evento.clientY - rect.top;
		// Por si el CSS estira el canvas: la celda se calcula en sus píxeles, no en los de la pantalla.
		const enCanvas = posicionEnCanvas(x, y, rect.width, rect.height, lienzo.width, lienzo.height);
		// La grilla está centrada: el margen no es ninguna celda.
		const celda = celdaEnLaGrilla(enCanvas.x, enCanvas.y, grilla);
		if (!celda) return null;
		return { ...celda, punto: { x, y, ancho: rect.width, alto: rect.height } };
	}

	/** El tile de la pantalla en esa celda, o `null` (fuera del mapa, o antes del primer frame). */
	function tileDeLaCelda(celda: CeldaSeñalada | null): Tile | null {
		return (celda && tiles?.[celda.i]?.[celda.j]) ?? null;
	}

	/** El recuadro tenue de la celda bajo el mouse: solo si hay tooltip (un tile conocido) y ninguna ventana abierta. */
	function dibujarRecuadroDelPuntero(): void {
		const { tooltip, ventana } = useStore.getState();
		const celda = tooltip && !ventana ? señalada : null;
		const clave = celda ? `${ celda.i },${ celda.j }` : '';
		if (clave === celdaDelRecuadro) return;
		celdaDelRecuadro = clave;
		recuadroDelPuntero.clear();
		if (celda) {
			recuadroDelPuntero.lineStyle(1, COLOR_RECUADRO_PUNTERO, ALFA_RECUADRO_PUNTERO)
				.drawRect((tamañoTiles * celda.i) + 0.5, (tamañoTiles * celda.j) + 0.5, tamañoTiles - 1, tamañoTiles - 1);
		}
	}

	/** El recuadro del modo mirar, sobre la celda del tile que se mira. Solo se redibuja si cambió de celda. */
	function dibujarCursor(): void {
		const { player, mirada } = useStore.getState();
		let celda: { i: number; j: number } | null = null;
		if (mirada) {
			const origen = obtenerGlobal(calcularPos00(player));
			const destino = obtenerGlobal(mirada.posicion);
			const i = destino.x - origen.x;
			const j = destino.y - origen.y;
			if (destino.z === origen.z && i >= 0 && i < cantidadTilesX && j >= 0 && j < cantidadTilesY) {
				celda = { i, j };
			}
		}
		const clave = celda ? `${ celda.i },${ celda.j }` : '';
		if (clave === celdaDelCursor) return;
		celdaDelCursor = clave;
		cursor.clear();
		if (celda) {
			cursor.lineStyle(2, COLOR_CURSOR)
				.drawRect((tamañoTiles * celda.i) + 1, (tamañoTiles * celda.j) + 1, tamañoTiles - 2, tamañoTiles - 2);
		}
	}

	function dibujarTiles(): void {
		// Se lee del store en cada frame: el game loop vive más que el primer render (por ejemplo, en una segunda partida).
		const player = useStore.getState().player;
		calcularLuzBase(player);
		const { tilesVisibles } = player.visionComp;
		const estado = { tilesVisibles, posicion: player.posicion, luz: luzBase.decimal };
		// Solo se redibujan las celdas que cambiaron: todas si se movió el jugador, ninguna si no pasó nada en pantalla.
		const celdas = planificadorDeDibujado.planificar(estado, () => tiles = obtenerMapa(player));
		for (const { i, j, tile } of celdas) {
			const vista = queSeVe(tile, player.visionComp);
			if (vista.tipo === 'visible') {
				actualizarFondo(tile, i, j);
				actualizarSimbolo(tile, i, j);
			} else if (vista.tipo === 'recordado') {
				dibujarRecordado(vista.simbolo, i, j);
			} else {
				borrarTile(i, j);
			}
		}
	}

	function calcularLuzBase(player: Entidad): void {
		const playerBajoTierra = player.posicion.cz > 0;
		// TODO cambiar el 1 y FF a 0 y 00 cuando se implementen las fuentes de luz
		luzBase.decimal = playerBajoTierra ? 1 : Tiempo.obtenerLuzNatural();
		// Dos dígitos siempre: con uno solo el color quedaría inválido (#rrggbb + a).
		luzBase.hexa = playerBajoTierra ? "FF" : Math.floor(luzBase.decimal * 255).toString(16).padStart(2, "0");
	}
	
	function obtenerMapa(player: Entidad): Tile[][] {
		return Mapa.obtenerAreaCuadrada(calcularPos00(player), cantidadTilesY, cantidadTilesX);
	}
	
	function calcularPos00(player: Entidad): PosicionLocal {
		const resultado: PosicionLocal = { ...player.posicion };
		const deltaX: number = Math.ceil(-(cantidadTilesX / 2));
		const deltaY: number = Math.ceil(-(cantidadTilesY / 2));
		modificarTx(resultado, deltaX);
		modificarTy(resultado, deltaY);
		return resultado;
	}
	
	function actualizarFondo(tile: Tile, x: number, y: number): void {
		fondos[x][y].clear()
			.beginFill(tile.colorFondo, luzBase.decimal)
			.drawRect(tamañoTiles * x, tamañoTiles * y, tamañoTiles, tamañoTiles)
			.endFill();
	}
	
	function actualizarSimbolo(tile: Tile, x: number, y: number): void {
		const simbolo = simbolos[x][y];
		simbolo.text = tile.simbolo;
		simbolo.style.fill = tile.colorSimbolo + luzBase.hexa;
		simbolo.style.dropShadow = !!tile.actor;
	}
	
	/** Fondo negro y sin actores. Con la misma luz que el resto: de noche lo recordado no brilla más que lo visible. */
	function dibujarRecordado(simbolo: string, x: number, y: number): void {
		fondos[x][y].clear();
		const texto = simbolos[x][y];
		texto.text = simbolo;
		texto.style.fill = COLOR_RECORDADO + luzBase.hexa;
		texto.style.dropShadow = false;
	}

	function borrarTile(x: number, y: number): void {
		fondos[x][y].clear();
		simbolos[x][y].text = "";
	}
	
	return (
		// Mapa a la izquierda, la barra de acciones debajo y el sidebar a la derecha (PANT-1).
		<div className="pantalla-de-juego">
			{ /* Las ventanas se dibujan sobre el mapa, centradas, y su fondo lo tapa: el mapa no recibe clics. */ }
			<div className="zona-del-mapa">
				<div id='player-view-container' ref={ contenedor } />
				<TooltipDelMapa />
				<CapaDeVentanas />
			</div>
			<BarraDeAcciones />
			<SideBarVC />
		</div>
	);

}
