import Definiciones from '../entidades/Definiciones';
import type Entidad from '../entidades/Entidad';
import EntidadFactory from '../entidades/EntidadFactory';
import { comerUnDia, DIAS_SIN_COMER, daEn, esCria, Existencias, LUGAR_POR_ANIMAL, mediodiaDe, producir } from '../entidades/ganado';
import { podridoEn } from '../entidades/perecedero';
import { jefeDe } from '../entidades/registroDeSeguidores';
import { desvincular, ordenar, vincular } from '../entidades/seguidores';
import type { IdEntidad } from '../types/types';
import { EventManager } from '../utils/event-manager/eventManager';
import { Eventos } from '../utils/eventos/Eventos';
import RNG from '../utils/RNG/RNG';
import { diaDeJuego, estacionEn } from '../utils/tiempo/calendario';
import { Tiempo } from '../utils/tiempo/Tiempo';
import { versionDelTerreno } from './chunksCargados';
import { Direcciones } from './Direcciones';
import { estaTechado } from './habitaciones';
import { claveDelInvierno, terrenoEfectivoEn } from './invierno';
import Mapa from './Mapa';
import { distanciaEntre, obtenerGlobal } from './Posicion';
import type Tile from './Tile';

/**
 * Los corrales (spec `specs/archivo/68-domar-y-criar.md`, puntos 2 y 3): qué tiles encierra un cerco, y lo que pasa adentro cada día (comer, dar, criar,
 * morir de hambre o irse). Como los lazos, se calcula por fecha: cada animal guarda hasta qué día se calculó y lo que falta se resuelve al
 * despertarlo o cada hora de juego, todo el corral junto. No usa la secuencia del `RNG`.
 */

/** Hasta cuántos tiles tiene un corral (COR-2). */
export const TAMAÑO_MAXIMO_DEL_CORRAL = 100;
/** El canal de `RNG.getAleatorioDePosicion` de lo que pasa en un corral. */
export const CANAL_DE_GANADO = 20;
/** Lo que pastan y de dónde comen lo demás. */
export const PASTO = 'grass_floor';
export const COMEDERO = 'trough';
/** A cuántos tiles de la tranquera quedan, como mucho, los que se van de un corral abierto (COR-6). */
const DISTANCIA_AL_IRSE = 6;
/** Hasta cuántos días se calcula para decir cuánto dura el forraje. */
export const DIAS_DE_PRONOSTICO = 120;

/** Un corral (COR-2): sus tiles y si está cerrado, o tiene una puerta abierta. */
export type Corral = { readonly tiles: ReadonlySet<Tile>, readonly cerrado: boolean };

const cache: { version: number, corrales: Map<Tile, Corral | null> } = { version: -1, corrales: new Map() };

function encierra(terreno: Entidad | null | undefined): boolean {
	return !terreno || terreno.flags.has('INTRANSITABLE');
}

/**
 * El corral del tile (COR-2): los tiles transitables conectados a él, en las ocho direcciones, si los rodean cercos, muros y puertas; una
 * puerta abierta también es el borde, pero no lo cierra. `null` si es campo abierto: más de `TAMAÑO_MAXIMO_DEL_CORRAL` tiles, o da al agua.
 */
export function corralDe(tile: Tile): Corral | null {
	if (encierra(tile.terreno) || tile.terreno.cerrar) return null;
	if (cache.version !== versionDelTerreno()) {
		cache.version = versionDelTerreno();
		cache.corrales.clear();
	}
	if (!cache.corrales.has(tile)) {
		const { tiles, corral } = recorrer(tile);
		// Leer un tile puede cargar su chunk: lo que se guardó vale para la versión de ahora.
		cache.version = versionDelTerreno();
		tiles.forEach((uno) => cache.corrales.set(uno, corral));
	}
	return cache.corrales.get(tile);
}

function recorrer(desde: Tile): { tiles: Set<Tile>, corral: Corral | null } {
	const tiles = new Set([desde]);
	let cerrado = true;
	// Un `Set` recorre también lo que se le agrega mientras tanto.
	for (const tile of tiles) {
		for (const direccion of Direcciones.TODAS) {
			const vecino = Mapa.obtenerTile(tile.posicion, direccion);
			if (tiles.has(vecino)) continue;
			if (vecino.terreno?.flags.has('AGUA') && encierra(vecino.terreno)) return { tiles, corral: null };
			if (encierra(vecino.terreno)) continue;
			if (vecino.terreno.cerrar) {
				cerrado = false;
				continue;
			}
			if (tiles.size >= TAMAÑO_MAXIMO_DEL_CORRAL) return { tiles, corral: null };
			tiles.add(vecino);
		}
	}
	return { tiles, corral: { tiles, cerrado } };
}

/** El corral al que da el tile: el suyo o, si es una puerta o un cerco, el que tiene al lado. */
export function corralAlQueDa(tile: Tile): Corral | null {
	const propio = corralDe(tile);
	if (propio || !(tile.terreno?.abrir || tile.terreno?.cerrar)) return propio;
	const vecinos = Direcciones.TODAS.map((direccion) => corralDe(Mapa.obtenerTile(tile.posicion, direccion))).filter((uno) => uno);
	return vecinos.find((uno) => ganadoDelCorral(uno).length || comederosDe(uno).length) ?? null;
}

/** Los mansos del corral, en el orden en que existen. Están en sus tiles, también los dormidos. */
export function ganadoDelCorral({ tiles }: Corral): Entidad[] {
	return [...tiles].map(({ actor }) => actor).filter((actor) => actor?.corral).sort(porAntiguedad);
}

function idDe(actor: Entidad): number {
	return (actor as { idInstancia?: number }).idInstancia;
}

function porAntiguedad(a: Entidad, b: Entidad): number {
	return idDe(a) - idDe(b);
}

function comederosDe({ tiles }: Corral): Tile[] {
	return [...tiles].filter(({ feature }) => feature?.id === COMEDERO);
}

/** El pasto que alimenta ese día: con nieve, ninguno. La temperatura se mira en un solo tile. */
function pastoDe({ tiles }: Corral, momento: number): number {
	const conPasto = [...tiles].filter(({ terreno }) => terreno.id === PASTO);
	if (!conPasto.length || terrenoEfectivoEn(conPasto[0].terreno, conPasto[0].posicion, momento).id !== PASTO) return 0;
	return conPasto.length;
}

/** Lo que hay en los comederos ese día y come alguno de esos animales. */
function existenciasDe(comederos: readonly Tile[], animales: readonly Entidad[], momento: number): Existencias {
	const ids = new Set(animales.flatMap(({ ganado }) => Object.keys(ganado.forraje)));
	return [...ids].map((id) => ({
		id, cantidad: comederos.flatMap(({ items }) => items).filter((item) => item.id === id && !podridoEn(item, momento)).reduce((total, { cantidad }) => total + cantidad, 0),
	}));
}

/** Saca de los comederos lo que se comieron. */
function gastarDeLosComederos(comederos: readonly Tile[], antes: Existencias, quedan: Existencias, momento: number): void {
	antes.forEach(({ id, cantidad }, i) => {
		let faltan = cantidad - quedan[i].cantidad;
		comederos.forEach((tile) => [...tile.items].filter((item) => item.id === id && !podridoEn(item, momento)).forEach((item) => {
			const unidades = Math.min(faltan, item.cantidad);
			if (unidades > 0) tile.quitarItem(item, unidades);
			faltan -= unidades;
		}));
	});
}

/** Lo que le pasó al ganado, para la consola (GNI-3). */
export type NovedadDelGanado = { tipo: 'nacio' | 'murio' | 'seFue', especie: Entidad, cantidad: number };

type Novedades = Map<string, NovedadDelGanado>;

function anotar(novedades: Novedades, tipo: NovedadDelGanado['tipo'], { id }: Entidad): void {
	const clave = `${ tipo } ${ id }`;
	const ya = novedades.get(clave);
	if (ya) ya.cantidad++;
	else novedades.set(clave, { tipo, especie: Definiciones.obtener(id), cantidad: 1 });
}

/**
 * Calcula los días enteros que pasaron para esos animales y los que comparten su corral (GAN-2). `ausente`: el jugador no estaba; los que se
 * van de un corral abierto ya se fueron. Emite `novedadesDelGanado`, con todo junto, si pasó algo.
 */
export function revisarGanado(animales: readonly Entidad[], { ausente = false } = {}): void {
	const hasta = diaDeJuego() - 1;
	const porJefe = new Map<Entidad, Novedades>();
	animales.forEach((animal) => {
		const jefe = jefeDe(animal);
		if (!jefe || !animal.posicion || !animal.aiComp.estaActivo || !(animal.corral?.dia < hasta)) return;
		if (!porJefe.has(jefe)) porJefe.set(jefe, new Map());
		revisarCorral(animal, hasta, ausente, porJefe.get(jefe));
	});
	porJefe.forEach((novedades, jefe) => {
		if (novedades.size) Eventos.emitir('novedadesDelGanado', { jefe, novedades: [...novedades.values()], ausente });
	});
}

function revisarCorral(animal: Entidad, hasta: number, ausente: boolean, novedades: Novedades): void {
	const corral = corralDe(Mapa.obtenerTile(animal.posicion));
	if (!corral) {
		while (animal.corral.dia < hasta) unDiaSuelto(animal, ++animal.corral.dia);
		return;
	}
	let dia = Math.min(...ganadoDelCorral(corral).map(({ corral: estado }) => estado.dia));
	while (dia < hasta) {
		dia++;
		const quedan = ganadoDelCorral(corral).filter(({ corral: estado }) => estado.dia < dia);
		if (quedan.length) unDiaEnElCorral(corral, quedan, dia, ausente, novedades);
	}
	// Los que se fueron siguieron solos.
	while (animal.corral && animal.corral.dia < hasta) unDiaSuelto(animal, ++animal.corral.dia);
}

/** Un día a campo abierto: se las arregla para comer y no se muere de hambre, pero solo da si pastó. No cría. */
function unDiaSuelto(animal: Entidad, dia: number): void {
	const momento = mediodiaDe(dia);
	const estado = animal.corral;
	const tile = Mapa.obtenerTile(animal.posicion);
	estado.sinComer = 0;
	const pasta = estacionEn(momento) !== 'invierno' && [tile, ...Direcciones.TODAS.map((direccion) => Mapa.obtenerTile(animal.posicion, direccion))]
		.some(({ terreno, posicion }) => terreno?.id === PASTO && terrenoEfectivoEn(terreno, posicion, momento).id === PASTO);
	if (pasta) dar(animal, [tile], 1, momento);
}

function unDiaEnElCorral(corral: Corral, animales: readonly Entidad[], dia: number, ausente: boolean, novedades: Novedades): void {
	const momento = mediodiaDe(dia);
	const comederos = comederosDe(corral);
	const antes = existenciasDe(comederos, animales, momento);
	const existencias = antes.map((uno) => ({ ...uno }));
	const comieron = comerUnDia(animales, animales.map(({ corral: estado }) => estado), { ...techoYPasto(corral, momento), existencias });
	gastarDeLosComederos(comederos, antes, existencias, momento);
	animales.forEach((animal, i) => {
		const estado = animal.corral;
		estado.dia = dia;
		estado.sinComer = comieron[i] ? 0 : estado.sinComer + 1;
		if (comieron[i]) {
			dar(animal, [...corral.tiles], animales.filter(({ id }) => id === animal.id).length, momento);
		} else if (!corral.cerrado) {
			irse(animal, corral, ausente, novedades);
		} else if (estado.sinComer >= DIAS_SIN_COMER) {
			morirDeHambre(animal, momento);
			anotar(novedades, 'murio', animal);
		}
	});
	if (corral.cerrado) criar(corral, animales.filter((animal, i) => comieron[i] && !esCria(animal, momento)), momento, dia, novedades);
}

function techoYPasto(corral: Corral, momento: number): { pasto: number, techados: number, invierno: boolean } {
	return { pasto: pastoDe(corral, momento), techados: [...corral.tiles].filter(estaTechado).length, invierno: estacionEn(momento) === 'invierno' };
}

/** Suma para dar (GAN-1, GAN-2). Lo que no hay que sacarle lo deja en el suelo, en uno de esos tiles: hasta `maximo` por cada uno de los `cuantos` que hay. */
function dar(animal: Entidad, tiles: readonly Tile[], cuantos: number, momento: number): void {
	const { produce, corral: estado } = animal;
	if (!daEn(animal, momento)) return;
	if (produce.accion) {
		if (producir(animal, estado, momento)) estado.listo++;
		return;
	}
	const conItem = tiles.filter((tile) => !tile.feature?.contenedor && tile.items.some(({ id }) => id === produce.da));
	const hay = conItem.reduce((total, { items }) => total + items.filter(({ id }) => id === produce.da).reduce((suma, { cantidad }) => suma + cantidad, 0), 0);
	if (!producir(animal, estado, momento, hay >= produce.maximo * cuantos)) return;
	const item = EntidadFactory.crearItem(produce.da as IdEntidad, produce.cantidad ?? 1);
	if (item.revisadoEn !== undefined) item.revisadoEn = momento;
	// Todos en el mismo lugar: un nido.
	(conItem[0] ?? elegirTile(tiles.filter(({ feature }) => !feature), animal, momento) ?? tiles[0]).agregarItem(item);
}

/** Uno de esos tiles, siempre el mismo para el mismo animal y el mismo día. */
function elegirTile(tiles: readonly Tile[], animal: Entidad, momento: number): Tile | undefined {
	if (!tiles.length) return undefined;
	const { x, y } = obtenerGlobal(animal.posicion);
	return tiles[Math.floor(RNG.getAleatorioDePosicion(x, y, diaDeJuego(momento), CANAL_DE_GANADO) * tiles.length)];
}

/** Muere de hambre (COR-6): lo saca del mundo y deja su cadáver, que se pudre desde ese día. */
function morirDeHambre(animal: Entidad, momento: number): void {
	const tile = Mapa.obtenerTile(animal.posicion);
	const cadaver = EntidadFactory.crearItem((esCria(animal, momento) ? animal.ganado.cria.cadaver : animal.cadaver) as IdEntidad);
	if (cadaver.revisadoEn !== undefined) cadaver.revisadoEn = momento;
	sacarDelMundo(animal);
	tile.agregarItem(cadaver);
}

/** Lo saca del mapa, de la cola y de los de su jefe, sin que nadie se entere. */
function sacarDelMundo(animal: Entidad): void {
	Mapa.sacarSinCargar(animal);
	EventManager.quitar(animal);
	animal.aiComp.estaActivo = false;
	desvincular(animal, 'muerte');
}

/** Un corral abierto con hambre se vacía (COR-6): se va a campo abierto, cerca. Si el jugador está, camina (`GanadoAI`); si no, ya está ahí. */
function irse(animal: Entidad, corral: Corral, ausente: boolean, novedades: Novedades): void {
	const yaSeIba = animal.seguidor.orden === 'esperar' && !!animal.seguidor.lugar && !corral.tiles.has(Mapa.obtenerTile(animal.seguidor.lugar));
	const afuera = lugaresAfuera(corral, animal);
	const destino = yaSeIba && !ausente ? undefined : elegirTile(afuera, animal, mediodiaDe(animal.corral.dia));
	if (!destino) return;
	ordenar(animal, 'esperar', { lugar: destino.posicion });
	if (ausente) {
		Mapa.obtenerTile(animal.posicion).actor = null;
		destino.actor = animal;
	}
	if (!yaSeIba) anotar(novedades, 'seFue', animal);
}

/** Los tiles libres a los que se llega por una puerta abierta del corral, a `DISTANCIA_AL_IRSE` pasos o menos y lejos de ella. */
function lugaresAfuera({ tiles }: Corral, animal: Entidad): Tile[] {
	const vecinosDe = (tile: Tile): Tile[] => Direcciones.TODAS.map((direccion) => Mapa.obtenerTile(tile.posicion, direccion)).filter((uno) => !encierra(uno.terreno));
	const puertas = [...new Set([...tiles].flatMap(vecinosDe))].filter(({ terreno }) => !!terreno.cerrar);
	const vistos = new Set(puertas);
	let borde = puertas;
	for (let paso = 0; paso < DISTANCIA_AL_IRSE; paso++) {
		borde = [...new Set(borde.flatMap(vecinosDe))].filter((tile) => !vistos.has(tile) && !tiles.has(tile));
		borde.forEach((tile) => vistos.add(tile));
	}
	const libres = [...vistos].filter((tile) => !puertas.includes(tile) && tile.estaLibre(animal) && !tile.feature);
	const lejos = libres.filter((tile) => puertas.every((puerta) => distanciaEntre(puerta.posicion, tile.posicion) >= DISTANCIA_AL_IRSE / 2));
	return lejos.length ? lejos : libres;
}

/**
 * Las crías (GAN-3): por cada pareja de adultos de una especie que comieron, un día más, sin contar el invierno; a los `cria.dias`, una, si el corral
 * tiene `LUGAR_POR_ANIMAL` tiles para cada uno. Nace al lado de los suyos y es de su dueño.
 */
function criar(corral: Corral, adultos: readonly Entidad[], momento: number, dia: number, novedades: Novedades): void {
	if (estacionEn(momento) === 'invierno') return;
	new Set(adultos.map(({ id }) => id)).forEach((especie) => {
		const suyos = adultos.filter(({ id }) => id === especie);
		const { dias } = suyos[0].ganado.cria;
		if (suyos.length >= 2) suyos.forEach(({ corral: estado }) => {
			estado.cria = Math.min(dias, estado.cria + 1);
		});
		const listos = suyos.filter(({ corral: estado }) => estado.cria >= dias);
		for (let i = 0; i + 1 < listos.length; i += 2) {
			if (!nacer(corral, listos[i], momento, dia)) return;
			listos[i].corral.cria = 0;
			listos[i + 1].corral.cria = 0;
			anotar(novedades, 'nacio', listos[i]);
		}
	});
}

/** Nace una cría en el tile libre del corral más cercano a su madre. Devuelve si había lugar. */
function nacer(corral: Corral, madre: Entidad, momento: number, dia: number): boolean {
	if (corral.tiles.size < LUGAR_POR_ANIMAL * (ganadoDelCorral(corral).length + 1)) return false;
	const libres = [...corral.tiles].filter((tile) => tile.estaLibre(madre) && !tile.feature);
	if (!libres.length) return false;
	const cria = EntidadFactory.crearEntidad(madre.id as IdEntidad);
	cria.nacioEn = momento;
	libres.reduce((mejor, tile) => (distanciaEntre(tile.posicion, madre.posicion) < distanciaEntre(mejor.posicion, madre.posicion) ? tile : mejor)).actor = cria;
	vincular(cria, jefeDe(madre));
	cria.corral.dia = dia;
	return true;
}

/** El último pronóstico y para qué se calculó: se pide en cada frame con el mouse encima. */
let pronostico: { clave: string, dias: number } = { clave: '', dias: 0 };

/** Por cuántos días más comen todos los del corral con el pasto y el forraje que hay (GNI-2), hasta `DIAS_DE_PRONOSTICO`. No cambia nada. */
export function diasDeForraje(corral: Corral): number {
	const animales = ganadoDelCorral(corral);
	const hoy = diaDeJuego();
	const existencias = existenciasDe(comederosDe(corral), animales, Tiempo.obtenerTranscurrido());
	const clave = JSON.stringify([versionDelTerreno(), hoy, existencias, animales.map((animal) => [idDe(animal), animal.corral.racion]), claveDelInvierno()]);
	if (pronostico.clave === clave) return pronostico.dias;
	const estados = animales.map(({ corral: estado }) => ({ ...estado }));
	let dias = 0;
	while (dias < DIAS_DE_PRONOSTICO && comerUnDia(animales, estados, { ...techoYPasto(corral, mediodiaDe(hoy + dias)), existencias }).every((comio) => comio)) dias++;
	pronostico = { clave, dias };
	return dias;
}
