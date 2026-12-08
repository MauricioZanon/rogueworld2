import * as PIXI from "pixi.js";
import React, { useEffect, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import Entidad from '../../entidades/Entidad';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, modificarTx, modificarTy, obtenerGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { useStore } from '../../store/store';
import { comenzarNuevaPartida } from '../../utils/partida/nuevaPartida';
import SideBarVC from './components/SideBarVC';
import PlayerViewController from './controllers/PlayerViewController';
import './estilosGameScreen.css';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { capturarTeclado } from '../componentes/teclado';
import CapaDeVentanas from './components/CapaDeVentanas';
import { avanzarElJuego } from './utils/avanzarElJuego';
import PlanificadorDeDibujado from './utils/PlanificadorDeDibujado';
import { sincronizarSidebar } from './utils/sincronizarSidebar';
import { queSeVe } from './utils/queSeVe';
import { escucharCombate } from './utils/mensajesDeCombate';
import { escucharItems } from './utils/mensajesDeItems';
import { escucharCamino } from './utils/mensajesDeCamino';

/** La app de PIXI de la pantalla montada: se crea al montarla y se destruye al desmontarla. */
let app: PIXI.Application | null = null;

/** Debe ser un número par. */
const tamañoTiles = 18;
let cantidadTilesX: number;
let cantidadTilesY: number;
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
/** Decide qué celdas redibujar en cada frame (ninguna si nada cambió en pantalla). Uno nuevo por cada app: la primera vez dibuja todo. */
let planificadorDeDibujado: PlanificadorDeDibujado;

export default function GameScreenVC(): React.JSX.Element {

	const contenedor = useRef<HTMLDivElement>(null);
	const history = useHistory();

	// La consola muestra las muertes que ve el jugador, los items que recoge y suelta, y por qué deja de seguir un
	// camino, mientras la pantalla de juego está montada.
	useEffect(() => escucharCombate(), []);
	useEffect(() => escucharItems(), []);
	useEffect(() => escucharCamino(), []);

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
		calcularCantidadDeTiles();
		inicializarFondos();
		inicializarSimbolos();
		inicializarCursor();
		planificadorDeDibujado = new PlanificadorDeDibujado();
		celdaDelCursor = '';
		app.ticker.maxFPS = 15;
		app.ticker.add(gameLoop);
		return () => {
			app.destroy(true, { children: true });
			app = null;
		};
	}, []);

	function gameLoop(): void {
		dibujarTiles();
		dibujarCursor();
		// Con una ventana abierta, el juego está en pausa.
		avanzarElJuego();
		// En cada frame y no solo al redibujar: el reloj puede avanzar sin que cambie nada en pantalla.
		sincronizarSidebar();
	}
	
	function crearApp(contenedorDelCanvas: HTMLDivElement) {
		app = new PIXI.Application({
			antialias: true,
		});
		contenedorDelCanvas.appendChild(app.view as unknown as Node);
	}
	
	function calcularCantidadDeTiles() {
		// Enteros: la última columna o fila puede quedar cortada por el borde del canvas.
		cantidadTilesX = Math.ceil(app.view.width / tamañoTiles);
		cantidadTilesY = Math.ceil(app.view.height / tamañoTiles);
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

				fondo.eventMode = 'static';
				fondo.on("click", () => PlayerViewController.resolverClick(tiles[i][j]));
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
				// El texto es más alto que el tile: si recibiera clics, un clic cerca del borde caería en el tile vecino.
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
	
	/** Encima de todas las celdas (se agrega al stage después de los fondos) y sin recibir clics. */
	function inicializarCursor(): void {
		cursor = new PIXI.Graphics();
		cursor.eventMode = 'none';
		app.stage.addChild(cursor);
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
	
	/**
	 * Fondo negro y sin actores. Con la misma luz que el resto: de noche lo recordado no brilla más que lo visible.
	 * El fondo se dibuja (no alcanza con `clear()`): un `Graphics` vacío no recibe clics, y se puede caminar hasta un tile recordado.
	 */
	function dibujarRecordado(simbolo: string, x: number, y: number): void {
		fondos[x][y].clear()
			.beginFill(0x000000)
			.drawRect(tamañoTiles * x, tamañoTiles * y, tamañoTiles, tamañoTiles)
			.endFill();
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
		<>
			{ /* Las ventanas se dibujan sobre el mapa, centradas, y su fondo lo tapa: el mapa no recibe clics. */ }
			<div className="zona-del-mapa">
				<div id='player-view-container' ref={ contenedor } />
				<CapaDeVentanas />
			</div>
			<SideBarVC />
		</>
	);

}
