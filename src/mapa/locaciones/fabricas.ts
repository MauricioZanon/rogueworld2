import AldeaFactory from '../aldea/AldeaFactory';
import BovedaArcanaFactory from '../boveda/BovedaArcanaFactory';
import CampamentoFactory from '../campamento/CampamentoFactory';
import CementerioFactory from '../cementerio/CementerioFactory';
import CirculoFactory from '../circulo/CirculoFactory';
import CuevaFactory, { PreferenciasCuevaConPasillos } from '../cueva/CuevaFactory';
import { TamañoCueva } from '../cueva/TamañoCueva';
import DungeonFactory from '../dungeon/DungeonFactory';
import ErmitaFactory from '../ermita/ErmitaFactory';
import GranjaFactory from '../granja/GranjaFactory';
import Mapa from '../Mapa';
import MinaFactory from '../mina/MinaFactory';
import PantanoMalditoFactory from '../pantano/PantanoMalditoFactory';
import { PosicionLocal } from '../Posicion';
import RuinasFactory from '../ruinas/RuinasFactory';
import RuinasSumergidasFactory from '../sumergidas/RuinasSumergidasFactory';
import TorreFactory from '../torre/TorreFactory';
import { conFactor, Fabrica } from './contexto';
import { NombreDeFabrica } from './nombresDeFabricas';

/** Los zombis de un cementerio de nivel 1. */
const ZOMBIS_DEL_CEMENTERIO = 6;
/** La chance de que un nicho de la cripta tenga un esqueleto. */
const CHANCE_DE_ESQUELETO_EN_NICHO = 0.3;

/**
 * Las fábricas de locaciones, por el nombre que usa `locaciones.json` (spec `specs/archivo/30-locaciones-procedurales.md`, LOCG-2, LOCF-1 y
 * LOCN). Cada una construye con el `RNG` en curso: `construirRegion` la llama dentro de la secuencia de su región.
 */
export const FABRICAS: Record<NombreDeFabrica, Fabrica> = {
	cueva: ({ centro }) => crearCueva(entradaLibreCerca(centro)).estructura(),
	dungeon: (contexto) => crearDungeon(entradaLibreCerca(contexto.centro), conFactor(2 * (contexto.nivel - 1), contexto)).estructura(),
	cementerio: (contexto) => crearCementerio(
		{ ...contexto.centro }, conFactor(ZOMBIS_DEL_CEMENTERIO + (2 * (contexto.nivel - 1)), contexto), contexto.factor
	).estructura(),
	granja: (contexto) => new GranjaFactory(contexto).construir(),
	ermita: (contexto) => new ErmitaFactory(contexto).construir(),
	campamento: (contexto) => new CampamentoFactory(contexto).construir(),
	mina: (contexto) => {
		const mina = new MinaFactory(contexto);
		mina.construir();
		return mina.estructura();
	},
	torre: (contexto) => new TorreFactory(contexto).construir(),
	ruinas: (contexto) => new RuinasFactory(contexto).construir(),
	aldea: (contexto) => new AldeaFactory(contexto).construir(),
	circulo: (contexto) => new CirculoFactory(contexto).construir(),
	sumergidas: (contexto) => new RuinasSumergidasFactory(contexto).construir(),
	pantano: (contexto) => new PantanoMalditoFactory(contexto).construir(),
	boveda: (contexto) => new BovedaArcanaFactory(contexto).construir(),
};

/** La posición del tile libre más cercano, como copia: las fábricas modifican la posición que reciben. */
function entradaLibreCerca(posicion: PosicionLocal): PosicionLocal {
	const tile = Mapa.buscarTileLibreCercano(posicion);
	if (!tile) {
		throw new Error(`No hay un tile libre cerca de ${ JSON.stringify(posicion) } para la entrada`);
	}
	return { ...tile.posicion };
}

/** Una cueva vacía con su entrada en esa posición (LOCF-2): con el `RNG` en curso. */
export function crearCueva(positionEntrada: PosicionLocal): CuevaFactory {
	const preferenciasCueva: PreferenciasCuevaConPasillos = {
		tamaño: TamañoCueva.GRANDE,
		posicionInicial: positionEntrada,
		largoMaximo: 15,
		largoMinimo: 5,
		chanceDeRotar: 0.15,
	};
	const cueva = new CuevaFactory();
	cueva.crearCueva(preferenciasCueva);
	return cueva;
}

/** Un dungeon con su entrada en esa posición (LOCF-2): con el `RNG` en curso. */
export function crearDungeon(posicionEntrada: PosicionLocal, esqueletos = 0): DungeonFactory {
	const dungeon = new DungeonFactory({
		posicionEntrada: posicionEntrada,
		preferenciasHabitacion: {
			maximo: 20,
			minimo: 12,
		},
		esqueletos,
	});
	dungeon.crearDungeon();
	return dungeon;
}

/** Un cementerio con su escalera en esa posición (LOCF-2): con el `RNG` en curso. */
export function crearCementerio(posicionEntrada: PosicionLocal, zombis = ZOMBIS_DEL_CEMENTERIO, factor = 1): CementerioFactory {
	const cementerio = new CementerioFactory({
		posicionEntrada,
		celdasCripta: { minimo: 16, maximo: 24 },
		cantidadZombis: zombis,
		chanceEsqueletoEnNicho: CHANCE_DE_ESQUELETO_EN_NICHO * factor,
		factor,
	});
	cementerio.crearCementerio();
	return cementerio;
}
