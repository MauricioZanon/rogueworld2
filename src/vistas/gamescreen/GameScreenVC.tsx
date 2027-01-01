import * as PIXI from "pixi.js";
import React, { useEffect, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import { duerme } from '../../entidades/actividades/durmiendo';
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
import { capturarTeclado } from '../componentes/teclado';
import CapaDeVentanas from './components/CapaDeVentanas';
import TooltipDelMapa from './components/TooltipDelMapa';
import BarraDeHechizos from './components/BarraDeHechizos';
import { avanzarElJuego } from './utils/avanzarElJuego';
import PlanificadorDeDibujado from './utils/PlanificadorDeDibujado';
import { sincronizarSidebar } from './utils/sincronizarSidebar';
import { queSeVe } from './utils/queSeVe';
import { ALFA_RECORDADO, alfaHexa, brilloDe } from './utils/brillo';
import { escucharCombate } from './utils/mensajesDeCombate';
import { escucharItems } from './utils/mensajesDeItems';
import { escucharCamino } from './utils/mensajesDeCamino';
import { escucharEfectos } from './utils/mensajesDeEfectos';
import { escucharNecesidades } from './utils/mensajesDeNecesidades';
import { escucharActividades } from './utils/mensajesDeActividades';
import { escucharSkills } from './utils/mensajesDeSkills';
import { escucharIA } from './utils/mensajesDeIA';
import { escucharLuces } from './utils/mensajesDeLuz';
import { escucharElTiempo } from './utils/mensajesDelTiempo';
import { escucharRecolecciones } from './utils/mensajesDeRecoleccion';
import { escucharAldea } from './utils/mensajesDeAldea';
import { escucharAprendizaje } from './utils/mensajesDeAprendizaje';
import { escucharCrafteos } from './utils/mensajesDeCrafteo';
import { escucharBarreras } from './utils/mensajesDeBarreras';
import { escucharDesarmados } from './utils/mensajesDeConstruccion';
import { escucharMagia } from './utils/mensajesDeMagia';
import { escucharPesca } from './utils/mensajesDePesca';
import { escucharTrampas } from './utils/mensajesDeTrampas';
import { escucharCorrer } from './utils/mensajesDeCorrer';
import { escucharSigilo } from './utils/mensajesDeSigilo';
import { escucharMonturas } from './utils/mensajesDeMonturas';
import { escucharConsejos } from './utils/consejos';
import { bordesDeSeguidores } from './utils/bordesDeSeguidores';
import { COLORES_CONSOLA } from './utils/MensajeConsola';
import { escucharGanado } from './utils/mensajesDeGanado';
import { escucharSeguidores } from './utils/mensajesDeSeguidores';
import { marcasDeSospecha } from './utils/marcasDeSospecha';
import { CELDAS_DEL_MAPA, Grilla, ajustarGrilla, celdaEnLaGrilla, posicionEnCanvas } from './utils/celdas';
import { olvidarMovimientoDelPuntero, registrarMovimientoDelPuntero, sincronizarTooltip } from './utils/tooltip';
import { CeldaDelTiempo, efectosDelTiempo } from './utils/efectosDelTiempo';
import { IdTiempo, tiempoEn, tiempoForzado } from '../../mapa/meteorologia/meteorologia';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { Opciones } from '../../utils/opciones/Opciones';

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
/** Color de los tiles que el jugador recuerda pero no ve (con `ALFA_RECORDADO`). */
const COLOR_RECORDADO = '#5a5a5a' + alfaHexa(ALFA_RECORDADO);
/**
 * El recuadro del modo mirar (tecla x) o del de apuntar, y la celda y el color con que está dibujado (`''` si no se
 * dibuja).
 */
let cursor: PIXI.Graphics;
let celdaDelCursor = '';
const COLOR_CURSOR = 0xffd700;
/** El cursor de apuntar, si no se puede disparar o arrojar ahí. */
const COLOR_CURSOR_BLOQUEADO = 0xff4040;
/** Los puntos de la trayectoria de un disparo o de lo que se arroja, y la trayectoria con que están dibujados. */
let marcasDeTrayectoria: PIXI.Graphics;
let trayectoriaDibujada = '';
const COLOR_TRAYECTORIA = 0xffd700;
const ALFA_TRAYECTORIA = 0.8;
/** Lo que alcanzaría un hechizo apuntado (HEZI-4 de `specs/archivo/34-mana-y-hechizos.md`): un recuadro translúcido en cada tile, con los puntos. */
const COLOR_AREA = 0xff8c00;
const ALFA_AREA = 0.3;
/**
 * El modo construir (CONI-4 de `specs/archivo/23-construccion-y-muebles.md`): un recuadro tenue en cada lugar posible y, en la celda del
 * cursor, el símbolo de lo que se construye, translúcido; y con qué están dibujados.
 */
let marcasDeLugares: PIXI.Graphics;
let vistaPrevia: PIXI.Text;
let construccionDibujada = '';
const COLOR_LUGAR = 0x7cfc00;
const ALFA_LUGAR = 0.45;
const ALFA_VISTA_PREVIA = 0.6;
/**
 * Las marcas de los NPC que están notando al jugador (SIGI-3 de `specs/archivo/39-sigilo.md`): un texto chico centrado en la esquina de arriba
 * a la derecha de cada celda (así no tapa el símbolo del NPC), y con qué están dibujadas.
 */
let capaDeSospecha: PIXI.Container;
/** El borde de los seguidores del jugador (SEI-5 de `specs/archivo/66-seguidores.md`), y con qué está dibujado. */
let bordesDeAliados: PIXI.Graphics;
let bordesDibujados = '';
let sospechaDibujada = '';
const COLORES_DE_SOSPECHA = { '?': '#ffe75c', '!': '#ffa62b' } as const;
/** El alto de la marca, en fracción de la celda. */
const TAMAÑO_DE_SOSPECHA = 0.75;
/** La celda bajo el mouse (`null` si no está sobre el mapa) y el punto del mapa en que está el puntero. */
type CeldaSeñalada = { i: number; j: number; punto: PuntoEnElMapa };
let señalada: CeldaSeñalada | null = null;
/** El recuadro tenue de la celda bajo el mouse (MOUSE-3) y la celda en la que está dibujado. */
let recuadroDelPuntero: PIXI.Graphics;
let celdaDelRecuadro = '';
const COLOR_RECUADRO_PUNTERO = 0xffffff;
const ALFA_RECUADRO_PUNTERO = 0.35;
/**
 * El tiempo que hace sobre el mapa (`utils/efectosDelTiempo.ts`): la lluvia, la nieve, la niebla, las nubes y los
 * relámpagos, encima de las celdas y debajo de los recuadros. Se redibuja en cada frame: está animado.
 */
let capaDelTiempo: PIXI.Graphics;
/**
 * El tiempo de cada celda de la pantalla, y con qué se calculó: los tiles en pantalla (cambian al moverse el jugador),
 * el minuto del juego y el tiempo forzado por el menú de debug. Así no se calcula en cada frame.
 */
let tiempoDeLasCeldas: { tiles: Tile[][] | null; clave: string; ids: (IdTiempo | null)[][]; conEfectos: boolean } = { tiles: null, clave: '', ids: [], conEfectos: false };
const MS_POR_MINUTO = 60_000;
/** El grosor de una gota, en fracción de la celda. */
const GROSOR_DE_GOTA = 1 / 12;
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
	useEffect(() => escucharNecesidades(), []);
	useEffect(() => escucharActividades(), []);
	useEffect(() => escucharSkills(), []);
	useEffect(() => escucharIA(), []);
	useEffect(() => escucharLuces(), []);
	useEffect(() => escucharElTiempo(), []);
	useEffect(() => escucharRecolecciones(), []);
	useEffect(() => escucharCrafteos(), []);
	useEffect(() => escucharAprendizaje(), []);
	useEffect(() => escucharBarreras(), []);
	useEffect(() => escucharDesarmados(), []);
	useEffect(() => escucharAldea(), []);
	useEffect(() => escucharMagia(), []);
	useEffect(() => escucharSigilo(), []);
	useEffect(() => escucharCorrer(), []);
	useEffect(() => escucharMonturas(), []);
	useEffect(() => escucharTrampas(), []);
	useEffect(() => escucharPesca(), []);
	useEffect(() => escucharSeguidores(), []);
	useEffect(() => escucharGanado(), []);
	// Los consejos de primera vez (CONS-6 de `specs/archivo/25-ayuda-en-el-juego.md`).
	useEffect(() => escucharConsejos(), []);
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
			olvidarMovimientoDelPuntero();
			useStore.getState().setTooltip(null);
		};
	}, []);

	function gameLoop(): void {
		if (tamañoCambiado) {
			tamañoCambiado = false;
			ajustarAlTamaño();
		}
		dibujarTiles();
		dibujarElTiempo();
		dibujarSeguidores();
		dibujarSospechas();
		dibujarCursor();
		// El tile bajo el mouse puede cambiar sin moverlo (lo que hay en el tile); al pasar el turno sin moverlo, el tooltip se va.
		sincronizarTooltip(señalada && tiles?.[señalada.i]?.[señalada.j] ? { tile: tiles[señalada.i][señalada.j], punto: señalada.punto } : null);
		dibujarRecuadroDelPuntero();
		dibujarTrayectoria();
		dibujarConstruccion();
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
		tiempoDeLasCeldas = { tiles: null, clave: '', ids: [], conEfectos: false };
		celdaDelCursor = '';
		celdaDelRecuadro = '';
		trayectoriaDibujada = '';
		construccionDibujada = '';
		sospechaDibujada = '';
		bordesDibujados = '';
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
		capaDelTiempo = new PIXI.Graphics();
		capaDelTiempo.eventMode = 'none';
		app.stage.addChild(capaDelTiempo);
		bordesDeAliados = new PIXI.Graphics();
		bordesDeAliados.eventMode = 'none';
		app.stage.addChild(bordesDeAliados);
		capaDeSospecha = new PIXI.Container();
		capaDeSospecha.eventMode = 'none';
		app.stage.addChild(capaDeSospecha);
		recuadroDelPuntero = new PIXI.Graphics();
		recuadroDelPuntero.eventMode = 'none';
		app.stage.addChild(recuadroDelPuntero);
		marcasDeTrayectoria = new PIXI.Graphics();
		marcasDeTrayectoria.eventMode = 'none';
		app.stage.addChild(marcasDeTrayectoria);
		marcasDeLugares = new PIXI.Graphics();
		marcasDeLugares.eventMode = 'none';
		app.stage.addChild(marcasDeLugares);
		vistaPrevia = new PIXI.Text('');
		vistaPrevia.eventMode = 'none';
		vistaPrevia.anchor.set(0.5);
		vistaPrevia.alpha = ALFA_VISTA_PREVIA;
		vistaPrevia.style = {
			fontFamily: "\"Courier New\", Courier, monospace",
			fontWeight: "bolder",
			align: "center",
			fontSize: tamañoTiles,
			padding: 55,
		};
		app.stage.addChild(vistaPrevia);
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
			const anterior = señalada;
			señalada = celdaDelEvento(lienzo, evento);
			// El tooltip se ve hasta que empieza otro turno del jugador sin mover el mouse (TOOL-1 de `specs/archivo/mejoras-de-interfaz.md`).
			registrarMovimientoDelPuntero();
			// Apuntando, el cursor sigue al puntero (punto 3 de `specs/archivo/13-ataques-a-distancia.md`), solo al cambiar de celda.
			if (señalada && (señalada.i !== anterior?.i || señalada.j !== anterior?.j)) {
				const tile = tileDeLaCelda(señalada);
				if (tile) PlayerViewController.resolverPunteroSobre(tile);
			}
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

	/**
	 * La marca (`?` o `!`) en la esquina de la celda de cada NPC que está notando al jugador (`marcasDeSospecha`), encima de las
	 * celdas y del tiempo. Solo se redibuja si cambió.
	 */
	function dibujarSospechas(): void {
		const { player, verTodo } = useStore.getState();
		const marcas = marcasDeSospecha(player, verTodo)
			.map(({ posicion, simbolo }) => ({ celda: celdaEnPantalla(player, posicion), simbolo }))
			.filter(({ celda }) => celda !== null);
		const clave = marcas.map(({ celda, simbolo }) => `${ celda.i },${ celda.j },${ simbolo }`).join(';');
		if (clave === sospechaDibujada) return;
		sospechaDibujada = clave;
		capaDeSospecha.removeChildren().forEach((hijo) => hijo.destroy());
		for (const { celda, simbolo } of marcas) {
			const marca = new PIXI.Text(simbolo, {
				fontFamily: '"Courier New", Courier, monospace',
				fontWeight: 'bolder',
				fontSize: Math.max(8, Math.round(tamañoTiles * TAMAÑO_DE_SOSPECHA)),
				fill: COLORES_DE_SOSPECHA[simbolo],
				stroke: '#000000',
				strokeThickness: 3,
			});
			marca.eventMode = 'none';
			marca.anchor.set(0.5);
			marca.position.set(tamañoTiles * (celda.i + 1), tamañoTiles * celda.j);
			capaDeSospecha.addChild(marca);
		}
	}

	/** Un borde del color de los aliados en la celda de cada seguidor que el jugador ve. Solo se redibuja si cambió alguna celda. */
	function dibujarSeguidores(): void {
		const { player, verTodo } = useStore.getState();
		const celdas = bordesDeSeguidores(player, verTodo).map((posicion) => celdaEnPantalla(player, posicion)).filter((celda) => celda !== null);
		const clave = celdas.map(({ i, j }) => `${ i },${ j }`).join(';');
		if (clave === bordesDibujados) return;
		bordesDibujados = clave;
		bordesDeAliados.clear().lineStyle({ width: Math.max(1, Math.round(tamañoTiles / 12)), color: COLORES_CONSOLA.aliado, alignment: 0 });
		celdas.forEach(({ i, j }) => bordesDeAliados.drawRect(tamañoTiles * i, tamañoTiles * j, tamañoTiles, tamañoTiles));
	}

	/**
	 * El recuadro del modo mirar o del de apuntar (en rojo si ahí no se puede), sobre la celda del tile. Solo se
	 * redibuja si cambió de celda o de color.
	 */
	function dibujarCursor(): void {
		const { player, mirada, apuntado, construccion, cursorDebug } = useStore.getState();
		const posicion = cursorDebug?.posicion ?? apuntado?.posicion ?? construccion?.posicion ?? mirada?.posicion;
		const celda = posicion ? celdaEnPantalla(player, posicion) : null;
		const color = cursorDebug?.motivo || apuntado?.motivo || construccion?.motivo ? COLOR_CURSOR_BLOQUEADO : COLOR_CURSOR;
		const clave = celda ? `${ celda.i },${ celda.j },${ color }` : '';
		if (clave === celdaDelCursor) return;
		celdaDelCursor = clave;
		cursor.clear();
		if (celda) {
			cursor.lineStyle(2, color)
				.drawRect((tamañoTiles * celda.i) + 1, (tamañoTiles * celda.j) + 1, tamañoTiles - 2, tamañoTiles - 2);
		}
	}

	/**
	 * La trayectoria del modo apuntar o, si no, la del disparo que anticipa el tooltip: un punto en cada tile por el
	 * que pasa, sin el del objetivo (lo marca el cursor o el recuadro del puntero). Apuntando un hechizo, un recuadro
	 * translúcido en cada tile que alcanzaría. Solo se redibuja si cambió.
	 */
	function dibujarTrayectoria(): void {
		const { player, apuntado, tooltip, ventana } = useStore.getState();
		const trayectoria = apuntado?.trayectoria ?? (ventana ? undefined : tooltip?.trayectoria) ?? [];
		const celdas = trayectoria.slice(0, -1)
			.map((posicion) => celdaEnPantalla(player, posicion))
			.filter((celda) => celda !== null);
		const area = (apuntado?.area ?? [])
			.map((posicion) => celdaEnPantalla(player, posicion))
			.filter((celda) => celda !== null);
		const clave = [...celdas, null, ...area].map((celda) => (celda ? `${ celda.i },${ celda.j }` : '|')).join(';');
		if (clave === trayectoriaDibujada) return;
		trayectoriaDibujada = clave;
		marcasDeTrayectoria.clear();
		for (const celda of area) {
			marcasDeTrayectoria.beginFill(COLOR_AREA, ALFA_AREA)
				.drawRect((tamañoTiles * celda.i) + 1, (tamañoTiles * celda.j) + 1, tamañoTiles - 2, tamañoTiles - 2)
				.endFill();
		}
		for (const celda of celdas) {
			marcasDeTrayectoria.beginFill(COLOR_TRAYECTORIA, ALFA_TRAYECTORIA)
				.drawCircle((tamañoTiles * celda.i) + (tamañoTiles / 2), (tamañoTiles * celda.j) + (tamañoTiles / 2), Math.max(2, tamañoTiles / 8))
				.endFill();
		}
	}

	/**
	 * El modo construir (CONI-4): un recuadro tenue en cada lugar posible y el símbolo de lo que se construye, con su color y
	 * translúcido, en la celda del cursor. Solo se redibuja si cambió.
	 */
	function dibujarConstruccion(): void {
		const { player, construccion } = useStore.getState();
		const lugares = (construccion?.lugares ?? []).map((lugar) => celdaEnPantalla(player, lugar)).filter((celda) => celda !== null);
		const cursorEn = construccion ? celdaEnPantalla(player, construccion.posicion) : null;
		const clave = construccion
			? `${ lugares.map((celda) => `${ celda.i },${ celda.j }`).join(';') }|${ cursorEn?.i },${ cursorEn?.j }|${ construccion.simbolo }`
			: '';
		if (clave === construccionDibujada) return;
		construccionDibujada = clave;
		marcasDeLugares.clear();
		for (const celda of lugares) {
			marcasDeLugares.lineStyle(1, COLOR_LUGAR, ALFA_LUGAR)
				.drawRect((tamañoTiles * celda.i) + 2.5, (tamañoTiles * celda.j) + 2.5, tamañoTiles - 5, tamañoTiles - 5);
		}
		vistaPrevia.text = cursorEn ? construccion.simbolo : '';
		if (cursorEn) {
			vistaPrevia.style.fill = construccion.color;
			vistaPrevia.position.set((tamañoTiles * cursorEn.i) + (tamañoTiles / 2), (tamañoTiles * cursorEn.j) + (tamañoTiles / 2));
		}
	}

	/** La celda de la pantalla en que se dibuja esa posición, o `null` si no está en pantalla (u otro nivel). */
	function celdaEnPantalla(player: Entidad, posicion: PosicionLocal): { i: number; j: number } | null {
		const origen = obtenerGlobal(calcularPos00(player));
		const destino = obtenerGlobal(posicion);
		const i = destino.x - origen.x;
		const j = destino.y - origen.y;
		if (destino.z !== origen.z || i < 0 || i >= cantidadTilesX || j < 0 || j >= cantidadTilesY) return null;
		return { i, j };
	}

	function dibujarTiles(): void {
		// Se lee del store en cada frame: el game loop vive más que el primer render (por ejemplo, en una segunda partida).
		const player = useStore.getState().player;
		const { tilesVisibles } = player.visionComp;
		// Dormido no se ve nada (DOR-5 de `specs/archivo/15-necesidades.md`): al dormirse y al despertar cambia toda la pantalla.
		const durmiendo = duerme(player);
		// "Ver todo", del menú de debug (DBGM-4 de `specs/archivo/menu-de-debug.md`): todo visible, con la luz que tenga o a pleno día.
		const { verTodo } = useStore.getState();
		const estado = { tilesVisibles, posicion: player.posicion, durmiendo, verTodo };
		// Solo se redibujan las celdas que cambiaron: todas si se movió el jugador, ninguna si no pasó nada en pantalla.
		const celdas = planificadorDeDibujado.planificar(estado, () => tiles = obtenerMapa(player));
		for (const { i, j, tile } of celdas) {
			const vista = queSeVe(tile, player.visionComp, durmiendo, verTodo);
			if (vista.tipo === 'visible') {
				// Cada tile con su luz (LUZI-1 de `specs/archivo/16-luz-y-fuego.md`): la del sol, la de una antorcha o la penumbra.
				const brillo = brilloDe(tile, player.visionComp);
				actualizarFondo(tile, i, j, brillo);
				actualizarSimbolo(tile, i, j, brillo);
			} else if (vista.tipo === 'recordado') {
				dibujarRecordado(vista.simbolo, i, j);
			} else {
				borrarTile(i, j);
			}
		}
	}

	/**
	 * El tiempo que hace sobre las celdas visibles (ver `utils/efectosDelTiempo.ts`), animado con el tiempo real: también
	 * con el juego en pausa. Nada si el jugador duerme, bajo tierra o con los efectos apagados en las opciones.
	 */
	function dibujarElTiempo(): void {
		capaDelTiempo.clear();
		const { player, verTodo } = useStore.getState();
		// Dormido no se ve nada (DOR-5).
		if (!Opciones.efectosDelTiempo() || !tiles?.length || duerme(player)) return;
		const { ids, conEfectos } = tiempoEnPantalla();
		if (!conEfectos) return;
		const vision = player.visionComp;
		const celda = (i: number, j: number): CeldaDelTiempo => {
			const tile = tiles[i]?.[j];
			if (!tile || queSeVe(tile, vision, false, verTodo).tipo !== 'visible') return null;
			return { tiempo: ids[i][j], brillo: brilloDe(tile, vision) };
		};
		const origen = obtenerGlobal(calcularPos00(player));
		const area = { ancho: cantidadTilesX, alto: cantidadTilesY };
		const { velos, gotas, copos } = efectosDelTiempo(celda, area, origen, performance.now() / 1000);
		const t = tamañoTiles;
		for (const velo of velos) {
			capaDelTiempo.beginFill(velo.color, velo.alfa).drawRect(t * velo.i, t * velo.j, t, t).endFill();
		}
		const grosor = Math.max(1, t * GROSOR_DE_GOTA);
		for (const gota of gotas) {
			capaDelTiempo.lineStyle(grosor, gota.color, gota.alfa).moveTo(t * gota.x1, t * gota.y1).lineTo(t * gota.x2, t * gota.y2);
		}
		capaDelTiempo.lineStyle(0);
		for (const copo of copos) {
			capaDelTiempo.beginFill(copo.color, copo.alfa).drawCircle(t * copo.x, t * copo.y, Math.max(1, t * copo.radio)).endFill();
		}
	}

	/**
	 * El tiempo de cada celda de la pantalla, y si alguna tiene algo para dibujar (no lo tienen el despejado ni bajo
	 * tierra). Se vuelve a calcular si cambiaron los tiles, el minuto o el tiempo forzado.
	 */
	function tiempoEnPantalla(): { ids: (IdTiempo | null)[][]; conEfectos: boolean } {
		const clave = `${ Math.floor(Tiempo.obtenerTranscurrido() / MS_POR_MINUTO) }|${ tiempoForzado() }`;
		if (tiempoDeLasCeldas.tiles !== tiles || tiempoDeLasCeldas.clave !== clave) {
			const ids = tiles.map((columna) => columna.map((tile) => tiempoEn(tile.posicion)));
			const conEfectos = ids.some((columna) => columna.some((id) => id !== null && id !== 'despejado'));
			tiempoDeLasCeldas = { tiles, clave, ids, conEfectos };
		}
		return tiempoDeLasCeldas;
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
	
	function actualizarFondo(tile: Tile, x: number, y: number, brillo: number): void {
		fondos[x][y].clear()
			.beginFill(tile.colorFondo, brillo)
			.drawRect(tamañoTiles * x, tamañoTiles * y, tamañoTiles, tamañoTiles)
			.endFill();
	}
	
	function actualizarSimbolo(tile: Tile, x: number, y: number, brillo: number): void {
		const simbolo = simbolos[x][y];
		simbolo.text = tile.simbolo;
		simbolo.style.fill = tile.colorSimbolo + alfaHexa(brillo);
		simbolo.style.dropShadow = !!tile.actorVisible;
	}
	
	/** Fondo negro, sin actores y en gris, siempre igual: lo que se recuerda no tiene luz. */
	function dibujarRecordado(simbolo: string, x: number, y: number): void {
		fondos[x][y].clear();
		const texto = simbolos[x][y];
		texto.text = simbolo;
		texto.style.fill = COLOR_RECORDADO;
		texto.style.dropShadow = false;
	}

	function borrarTile(x: number, y: number): void {
		fondos[x][y].clear();
		simbolos[x][y].text = "";
	}
	
	return (
		// Mapa a la izquierda y el sidebar a la derecha (PANT-1).
		<div className="pantalla-de-juego">
			{ /* Las ventanas se dibujan sobre el mapa, centradas, y su fondo lo tapa: el mapa no recibe clics. */ }
			<div className="zona-del-mapa">
				<div id='player-view-container' ref={ contenedor } />
				<TooltipDelMapa />
				<CapaDeVentanas />
			</div>
			<BarraDeHechizos />
			<SideBarVC />
		</div>
	);

}
