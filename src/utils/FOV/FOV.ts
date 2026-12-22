import Entidad from '../../entidades/Entidad';
import { anotarLoVisible } from '../../entidades/enciclopedia/conocimiento';
import { descubrirAlrededor } from '../../entidades/mapaDelMundo/descubiertos';
import { Stats } from '../../entidades/stats/stats';
import { VisionComp } from '../../entidades/componentes/VisionComp';
import { MemoriaDeTiles } from '../../entidades/vision/memoria';
import { FuentesDeLuz } from '../../mapa/fuentesDeLuz';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerGlobal, obtenerLocal, toString } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { tipoDeTiempoEn } from '../../mapa/meteorologia/meteorologia';
import { EventManager } from '../event-manager/eventManager';
import { Tiempo } from '../tiempo/Tiempo';
import { hayLineaDeVision } from './lineaDeVision';
import { BRILLO_EN_LA_OSCURIDAD, UMBRAL_DE_LUZ, estaIluminado, fuentesCerca, iluminar, luzNatural, luzNaturalEn } from './luz';

export { hayLineaDeVision, trayectoria } from './lineaDeVision';

type Slope = {
	X: number
	Y: number
}

/*
	OCTANTES:	RECORRIDO (desde el centro hacia el extremo)
	 \2 1/		  \> </
	 3\ /0		  V\ /V
		4/ \7		  ^/ \^
	 /5 6\		  /> <\
*/

/**
 * Recalcula el FOV después de que el actor se movió, solo si alguien lo usa. Hoy solo se usa el del jugador:
 * calcular el de cada NPC en cada paso era casi todo el costo de un turno. Los NPC ven al jugador con `puedeVer`,
 * que usa el campo visual del jugador.
 */
export function actualizarVision(actor: Entidad): void {
	if (actor.flags.has('JUGADOR')) {
		calcularFOV(actor);
	}
}

/**
 * Hasta cuántos tiles ve el actor (TIEE-1 de `specs/archivo/31-clima-y-temperatura.md`): su `rangoVision` o, si es menor, el `alcance`
 * del tiempo que hace en su tile (la niebla, la lluvia). Sin posición, su `rangoVision`.
 */
export function alcanceDeLaVista(actor: Entidad): number {
	const rango = Stats.valor(actor, 'rangoVision');
	if (!actor.posicion) return rango;
	const tiempo = tipoDeTiempoEn(actor.posicion);
	return tiempo ? Math.min(rango, tiempo.alcance) : rango;
}

/**
 * Recalcula el FOV del jugador si ve el tile, después de que el tile cambió de opacidad (por ejemplo, al abrir o
 * cerrar una puerta). Un tile que el jugador no ve no le cambia lo que ve: lo que hay detrás tampoco se ve. Quien llama
 * desde el turno del jugador (el final de una actividad, en `reprogramar`) lo pasa: ahí no está en la cola de turnos y
 * `EventManager.obtenerJugador` no lo encuentra.
 */
export function refrescarVisionDelJugador(tile: Tile, jugador = EventManager.obtenerJugador()): void {
	if (jugador?.visionComp?.tilesVisibles?.has(tile)) {
		calcularFOV(jugador);
	}
}

/**
 * Recalcula el FOV del jugador si cambió la luz desde la última vez (LUZ-5 de `specs/archivo/16-luz-y-fuego.md`): una fogata o un
 * fuego que aparece o se apaga, una luz que se enciende, se apaga o se mueve con quien la lleva, una puerta, o la luz
 * natural (estando en la superficie), por la hora o por el tiempo que hace. Lo llama el `EventManager` después de cada
 * acción y de cada avance del reloj.
 */
export function refrescarVisionSiCambioLaLuz(): void {
	const jugador = EventManager.obtenerJugador();
	const vision = jugador?.visionComp;
	if (!vision || !jugador.posicion) return;
	const calculada = vision.luzCalculada;
	if (calculada?.version === FuentesDeLuz.obtenerVersion() && calculada.natural === luzNaturalEn(jugador.posicion)
		&& calculada.alcance === alcanceDeLaVista(jugador) && !cambioElTiempoALoLejos(vision, jugador.posicion.cz)) return;
	calcularFOV(jugador);
}

/**
 * Si cambió la luz natural de algún tile del campo visual: puede nublarse lejos del jugador sin que cambie la luz donde
 * está. Los mira todos, pero una sola vez por minuto de juego: el tiempo cambia de a minutos.
 */
function cambioElTiempoALoLejos(vision: VisionComp, z: number): boolean {
	const { luzCalculada, naturales } = vision;
	const minuto = minutoDelTiempo(z);
	if (!luzCalculada || !naturales || luzCalculada.minuto === minuto) return false;
	luzCalculada.minuto = minuto;
	for (const [tile, natural] of naturales) {
		if (luzNaturalEn(tile.posicion) !== natural) return true;
	}
	return false;
}

/** El minuto de juego del tiempo que hace; de noche y bajo tierra, donde no cambia lo que se ve, siempre 0. */
function minutoDelTiempo(z: number): number {
	return luzNatural(z) >= UMBRAL_DE_LUZ ? Math.floor(Tiempo.obtenerTranscurrido() / 60_000) : 0;
}

/**
 * Si `b` entra en el círculo de ese radio alrededor de `a` (euclídeo, redondeado a medio tile, como la luz de las fuentes),
 * en el mismo nivel.
 */
function dentroDelCirculo(a: PosicionLocal, b: PosicionLocal, radio: number): boolean {
	const desde = obtenerGlobal(a);
	const hasta = obtenerGlobal(b);
	return desde.z === hasta.z && Math.hypot(hasta.x - desde.x, hasta.y - desde.y) <= radio + 0.5;
}

/**
 * Si `observador` ve a `objetivo`: están en el mismo nivel, a una distancia dentro del rango de visión del
 * observador, y además:
 * - si el observador tiene su FOV calculado (el jugador), el tile del objetivo está en lo que ve (que ya tiene en cuenta
 *   la luz);
 * - si no, hay línea de visión entre los dos (si el objetivo tiene su FOV calculado, el jugador, el tile del
 *   observador está en su campo visual: la geometría es simétrica) y el tile del objetivo está iluminado o a la
 *   `visionEnLaOscuridad` del observador (LUZ-4 de `specs/archivo/16-luz-y-fuego.md`). Un goblin a oscuras ve al jugador que lleva
 *   una antorcha sin que el jugador lo vea a él.
 */
export function puedeVer(observador: Entidad, objetivo: Entidad): boolean {
	// Sin `visionComp` no ve nada; con rango 0, tampoco.
	const rango = observador.visionComp ? alcanceDeLaVista(observador) : 0;
	if (!rango || !observador.posicion || !objetivo.posicion) {
		return false;
	}
	// Un emboscador oculto, para el jugador, no está (IAE-1 de `specs/archivo/51-ia-tactica.md`).
	if (objetivo.aiComp?.oculto && observador.flags.has('JUGADOR')) {
		return false;
	}
	if (!dentroDelCirculo(observador.posicion, objetivo.posicion, rango)) {
		return false;
	}
	const distancia = distanciaEntre(observador.posicion, objetivo.posicion);
	const tileDelObjetivo = Mapa.obtenerTile(objetivo.posicion);
	const visiblesDelObservador = observador.visionComp?.tilesVisibles;
	if (visiblesDelObservador) {
		return visiblesDelObservador.has(tileDelObjetivo);
	}
	const campoDelObjetivo = objetivo.visionComp?.campoVisual;
	const enLinea = campoDelObjetivo
		? campoDelObjetivo.has(Mapa.obtenerTile(observador.posicion))
		: hayLineaDeVision(observador.posicion, objetivo.posicion);
	return enLinea && distinguible(observador, tileDelObjetivo, distancia);
}

/**
 * Si el actor ve el tile (ADI-1 de `specs/archivo/14-ia-ampliada.md`). Con su FOV calculado (el jugador), si el tile está en él; si no
 * (un NPC), con un actor en el tile, si lo ve (`puedeVer`); sin actor, si está dentro de su rango de visión, hay
 * línea de visión y el tile está iluminado o cerca (LUZ-4 de `specs/archivo/16-luz-y-fuego.md`).
 */
export function veElTile(actor: Entidad, tile: Tile): boolean {
	const visibles = actor.visionComp?.tilesVisibles;
	if (visibles) return visibles.has(tile);
	if (tile.actor && tile.actor !== actor) return puedeVer(actor, tile.actor);
	const rango = actor.visionComp ? alcanceDeLaVista(actor) : 0;
	if (!rango || !actor.posicion) return false;
	if (!dentroDelCirculo(actor.posicion, tile.posicion, rango)) return false;
	const distancia = distanciaEntre(actor.posicion, tile.posicion);
	return hayLineaDeVision(actor.posicion, tile.posicion) && distinguible(actor, tile, distancia);
}

/** Si el observador distingue lo que hay en el tile, que tiene en línea de visión: está iluminado o lo bastante cerca. */
function distinguible(observador: Entidad, tile: Tile, distancia: number): boolean {
	return distancia <= Stats.valor(observador, 'visionEnLaOscuridad') || estaIluminado(tile);
}

/**
 * Calcula lo que ve la entidad desde su posición (LUZ-3 de `specs/archivo/16-luz-y-fuego.md`): el campo visual (`campoVisual`, los
 * tiles a su rango que no tapan las paredes), de él lo que ve (`tilesVisibles`: lo iluminado y lo que está a su
 * `visionEnLaOscuridad`) con el brillo con que se ve cada uno (`brillo`), y lo recuerda. Con `recordar: false` no toca la memoria:
 * cargar una partida no cambia cuándo se vio cada chunk, que ya está guardado (si no, cargar y seguir no daría lo mismo que no
 * haber guardado: `specs/archivo/52-partidas-largas.md`, PLP-2).
 */
export function calcularFOV(entity: Entidad, { recordar: conMemoria = true }: { recordar?: boolean } = {}): void {
	const vc: VisionComp = entity.visionComp;
	const origen: Tile = Mapa.obtenerTile(entity.posicion);
	// Sets nuevos en cada cálculo: quien dibuja detecta el cambio comparando la referencia.
	const campo = new Set([origen]);
	const rango = alcanceDeLaVista(entity);

	for(let i = 0; i < 8; i++) {
		calcular(i, origen, campo, rango, 1, {X: 1, Y: 1}, {X: 1, Y: 0});
	}
	// El recorrido por octantes llena un cuadrado: se ve solo lo que está en el círculo.
	campo.forEach((tile) => {
		if (!dentroDelCirculo(entity.posicion, tile.posicion, rango)) campo.delete(tile);
	});
	vc.campoVisual = campo;
	verConLaLuz(entity, vc, origen, rango);
	if (conMemoria) recordar(vc);
	// El jugador descubre el mapa del mundo a su alrededor, aunque no lo vea, y anota en la enciclopedia lo que ve.
	if (entity.flags.has('JUGADOR')) {
		descubrirAlrededor(entity);
		anotarLoVisible(entity);
	}
}

/** De lo que hay en el campo visual, lo que se ve con la luz que hay, y su brillo. */
function verConLaLuz(entity: Entidad, vc: VisionComp, origen: Tile, rango: number): void {
	const artificial = iluminar(fuentesCerca(origen.posicion, rango));
	const enLaOscuridad = Stats.valor(entity, 'visionEnLaOscuridad');
	const visibles = new Set<Tile>();
	const brillo = new Map<Tile, number>();
	const naturales = new Map<Tile, number>();
	vc.campoVisual.forEach((tile) => {
		// La de cada tile: puede estar nublado allá y despejado acá.
		const natural = luzNaturalEn(tile.posicion);
		naturales.set(tile, natural);
		const deLasFuentes = luzDeLaCaraVisible(tile, artificial, vc.campoVisual);
		if (natural >= UMBRAL_DE_LUZ || deLasFuentes !== undefined) {
			visibles.add(tile);
			brillo.set(tile, Math.max(natural, deLasFuentes ?? 0));
		} else if (distanciaEntre(origen.posicion, tile.posicion) <= enLaOscuridad) {
			visibles.add(tile);
			brillo.set(tile, Math.max(natural, BRILLO_EN_LA_OSCURIDAD));
		}
	});
	vc.tilesVisibles = visibles;
	vc.brillo = brillo;
	vc.naturales = naturales;
	vc.luzCalculada = {
		version: FuentesDeLuz.obtenerVersion(),
		natural: luzNaturalEn(origen.posicion),
		alcance: rango,
		minuto: minutoDelTiempo(origen.posicion.cz),
	};
}

/**
 * La luz de las fuentes en el tile, tal como la ve el observador. Un tile opaco (una pared, una puerta cerrada) tiene
 * dos caras: una fuente del otro lado lo alcanza, pero la cara que ve el observador sigue a oscuras. Cuenta como
 * iluminado solo si también lo está un tile transparente de al lado que el observador ve: el piso frente a esa cara.
 */
function luzDeLaCaraVisible(tile: Tile, artificial: Map<Tile, number>, campoVisual: Set<Tile>): number | undefined {
	const luz = artificial.get(tile);
	if (luz === undefined || !esOpaco(tile)) return luz;
	const caraIluminada = Mapa.obtenerTilesAdyacentes(tile.posicion)
		.some((vecino) => !esOpaco(vecino) && campoVisual.has(vecino) && artificial.has(vecino));
	return caraIluminada ? luz : undefined;
}

/** Guarda en la memoria cómo se ve ahora cada tile visible (ver `VisionComp.memoria`). */
function recordar(vc: VisionComp): void {
	vc.memoria ??= new MemoriaDeTiles();
	const ahora = Tiempo.obtenerTranscurrido();
	vc.tilesVisibles.forEach((tile) => {
		// Lo de adentro de un cofre no se ve: se recuerda el cofre (CTN-1 de `specs/archivo/24-contenedores.md`).
		const simbolo = (tile.itemVisible ?? tile.feature ?? tile.terrenoEfectivo)?.renderComp.simbolo;
		if (simbolo) vc.memoria.set(tile, simbolo, ahora);
	});
	// Lo que vuelve a ver de un chunk resumido lo vuelve a recordar tile a tile (PLE-2 de `specs/archivo/52-partidas-largas.md`).
	if (vc.resumen?.chunks.size) {
		vc.tilesVisibles.forEach(({ posicion }) => vc.resumen.chunks.delete(toString(posicion)));
	}
}

function esOpaco(tile: Tile): boolean {
	return tile?.terreno.flags.has("OPACO");
}

const correccionSlopeInicial = 0.15;
const correccionNuevoSlope = 0.25;
	
function calcular(octante: number, origen: Tile, tilesVisibles: Set<Tile>, rango: number, x: number, top: Slope, bottom: Slope) {

	while(x <= rango) {
		const topY = top.X == 1 ? x : Math.round(((((x * 2) + correccionSlopeInicial) * top.Y) + top.X - correccionSlopeInicial) / (top.X * 2));
		const bottomY = bottom.Y == 0 ? 0 : Math.round(((((x * 2) - correccionSlopeInicial) * bottom.Y) + bottom.X) / (bottom.X * 2));
		
		let interrumpeVision = -1; // 0:false, 1:true, -1:not applicable
		for (let y = topY; y >= bottomY; y--) {
			const posGlobal = obtenerGlobal(origen.posicion);
			
			switch (octante) {
				case 0:
					posGlobal.x += x;
					posGlobal.y -= y;
					break;
				case 1:
					posGlobal.x += y;
					posGlobal.y -= x;
					break;
				case 2:
					posGlobal.x -= y;
					posGlobal.y -= x;
					break;
				case 3:
					posGlobal.x -= x;
					posGlobal.y -= y;
					break;
				case 4:
					posGlobal.x -= x;
					posGlobal.y += y;
					break;
				case 5:
					posGlobal.x -= y;
					posGlobal.y += x;
					break;
				case 6:
					posGlobal.x += y;
					posGlobal.y += x;
					break;
				case 7:
					posGlobal.x += x;
					posGlobal.y += y;
					break;
			}
			
			const tileEvaluado: Tile = Mapa.obtenerTile(obtenerLocal(posGlobal));
			tilesVisibles.add(tileEvaluado);

			if (esOpaco(tileEvaluado)) {
				if (interrumpeVision == 0) {
					const newBottom: Slope = {X: (x) + correccionNuevoSlope, Y: (y) + correccionNuevoSlope};
					if (y == bottomY) {
						bottom = newBottom;
						break;
					} else {
						calcular(octante, origen, tilesVisibles, rango, x+1, top, newBottom);
					}
				}
				interrumpeVision = 1;
			} else {
				if (interrumpeVision == 1){
					top = {X: (x) + correccionNuevoSlope, Y: (y) + correccionNuevoSlope};
				}
				interrumpeVision = 0;
			}
		}

		if (interrumpeVision != 0) {
			break; // if the column ended in a clear tile, continue processing the current sector
		}
		x++;
	}
}
