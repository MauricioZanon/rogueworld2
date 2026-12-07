import * as PIXI from "pixi.js";
import React, { useEffect, useState } from 'react';
import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, modificarTx, modificarTy, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { crearMundoInicial } from '../../mapa/builder/WorldBuilder';
import { useStore } from '../../store/store';
import SideBarVC from './components/SideBarVC';
import PlayerViewController from './controllers/PlayerViewController';
import './estilosGameScreen.css';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { aStar } from '../../utils/path-finding/AStar';
import { EventManager } from '../../utils/event-manager/eventManager';

let app: PIXI.Application;

let cantidadTilesX: number;
let cantidadTilesY: number;
let fondos: PIXI.Graphics[][];
let simbolos: PIXI.Text[][];
let tiles: Tile[][];
const luzBase = {
	decimal: 0,
	hexa: "",
};

export default function GameScreenVC(): React.JSX.Element {

	// Esto está como parche para que funcione el hot reload
	if(!useStore((state) => state.player)) {
		crearMundoInicial();
		useStore.getState().usarComoPlayer(EntidadFactory.crearEntidad('player'));
	}
	
	// tamañoTiles debe ser un número par
	const [tamañoTiles, setTamañoTiles] = useState(18);
	const player: Entidad = useStore((state) => state.player);
	
	// El teclado solo controla al jugador mientras la pantalla de juego está montada.
	useEffect(() => {
		window.addEventListener('keypress', PlayerViewController.resolverKeyDown);
		return () => window.removeEventListener('keypress', PlayerViewController.resolverKeyDown);
	}, []);

	useEffect(() => {
		if (!app) {
			crearApp();
			calcularCantidadDeTiles();
			inicializarFondos();
			inicializarSimbolos();
			app.ticker.maxFPS = 15;
			app.ticker.add(gameLoop);
		}
	});

	function gameLoop(): void {
		dibujarTiles();
		EventManager.avanzar();
	}
	
	function crearApp() {
		app = new PIXI.Application({
			antialias: true,
		});
		document.getElementById("player-view-container").appendChild(app.view as unknown as Node);
	}
	
	function calcularCantidadDeTiles() {
		cantidadTilesX = app.view.width / tamañoTiles;
		cantidadTilesY = app.view.height / tamañoTiles;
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
				fondo.on("click", () => onClick(i, j));
			}
		}
	}

	function onClick(i: number, j: number): void {
		const path = aStar(obtenerGlobal(player.posicion), obtenerGlobal(tiles[i][j].posicion));
		player.movimientoComp.path = path.map((t) => Mapa.obtenerTile(obtenerLocal(t)));
		// EventManager.avanzar();
	}

	function inicializarSimbolos(): void {
		simbolos = [];
		for (let i = 0; i < cantidadTilesX; i++) {
			simbolos[i] = [];
			for (let j = 0; j < cantidadTilesY; j++) {
				const simbolo = new PIXI.Text("");
				simbolo.position.set(tamañoTiles * i, tamañoTiles * j);
				simbolo.anchor.set(0.5);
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
	
	function dibujarTiles(): void {
		calcularLuzBase();
		tiles = obtenerMapa();
		for (let i = 0; i < tiles.length; i++) {
			for (let j = 0; j < tiles[0].length; j++) {
				const tile = tiles[i][j];
				if(player.visionComp.tilesVisibles?.includes(tile)) {
					actualizarFondo(tile, i, j);
					actualizarSimbolo(tile, i, j);
				} else {
					borrarTile(i, j);
				}
			}
		}
	}

	function calcularLuzBase(): void {
		const playerBajoTierra = player.posicion.cz > 0;
		// TODO cambiar el 1 y FF a 0 y 00 cuando se implementen las fuentes de luz
		luzBase.decimal = playerBajoTierra ? 1 : Tiempo.obtenerLuzNatural();
		luzBase.hexa = playerBajoTierra ? "FF" : (Math.floor(luzBase.decimal * 255)).toString(16).replace("#", "");
	}
	
	function obtenerMapa(): Tile[][] {
		return Mapa.obtenerAreaCuadrada(calcularPos00(), cantidadTilesY, cantidadTilesX);
	}
	
	function calcularPos00(): PosicionLocal {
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
	
	function borrarTile(x: number, y: number): void {
		fondos[x][y].clear();
		simbolos[x][y].text = "";
	}
	
	return (
		<>
			<slot id='player-view-container' />
			<SideBarVC />
		</>
	);

}
