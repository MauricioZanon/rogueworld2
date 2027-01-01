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
import CabanaFactory from '../cabana/CabanaFactory';
import MolinoFactory from '../molino/MolinoFactory';
import PesqueraFactory from '../pesquera/PesqueraFactory';
import PuestoFactory from '../puesto/PuestoFactory';
import FortinFactory from '../fortin/FortinFactory';
import AldeaSaqueadaFactory from '../saqueada/AldeaSaqueadaFactory';
import GuaridaDelTrolFactory from '../guaridaDelTrol/GuaridaDelTrolFactory';
import PuebloFactory from '../pueblo/PuebloFactory';
import FortalezaGoblinFactory from '../fortaleza/FortalezaGoblinFactory';
import TumuloFactory from '../tumulo/TumuloFactory';
import TorreDelHechiceroFactory from '../torreDelHechicero/TorreDelHechiceroFactory';
import SalonEnanoFactory from '../salonEnano/SalonEnanoFactory';
import NidoDeGuivernosFactory from '../nido/NidoDeGuivernosFactory';
import CiudadelaFactory from '../ciudadela/CiudadelaFactory';
import RuinasEnanasFactory from '../ruinasEnanas/RuinasEnanasFactory';
import NidoDeAranasFactory from '../nidoDeAranas/NidoDeAranasFactory';
import { conFactor, ContextoDeFabrica, Fabrica } from './contexto';
import { NombreDeFabrica } from './nombresDeFabricas';

/** Los grupos que deambulan por la cripta de un cementerio de nivel 1; cada nivel suma `GRUPOS_POR_NIVEL`. */
const GRUPOS_DEL_CEMENTERIO = 3;
/** Los grupos que suma cada nivel en un cementerio y en un dungeon (que en el nivel 1 no tiene ninguno). */
const GRUPOS_POR_NIVEL = 2;
/** La chance de que un nicho de la cripta tenga un guardián. */
const CHANCE_DE_GUARDIAN_EN_NICHO = 0.15;

/**
 * Las fábricas de locaciones, por el nombre que usa `locaciones.json` (spec `specs/archivo/30-locaciones-procedurales.md`, LOCG-2, LOCF-1 y
 * LOCN). Cada una construye con el `RNG` en curso: `construirRegion` la llama dentro de la secuencia de su región.
 */
export const FABRICAS: Record<NombreDeFabrica, Fabrica> = {
	cueva: ({ centro }) => crearCueva(entradaLibreCerca(centro)).estructura(),
	dungeon: (contexto) => crearDungeon(
		entradaLibreCerca(contexto.centro), conFactor(GRUPOS_POR_NIVEL * (contexto.nivel - 1), contexto), contexto
	).estructura(),
	cementerio: (contexto) => crearCementerio(
		{ ...contexto.centro }, conFactor(GRUPOS_DEL_CEMENTERIO + (GRUPOS_POR_NIVEL * (contexto.nivel - 1)), contexto), contexto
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
	// Las de `specs/archivo/62-locaciones-por-nivel.md`.
	cabana: (contexto) => new CabanaFactory(contexto).construir(),
	molino: (contexto) => new MolinoFactory(contexto).construir(),
	puesto: (contexto) => new PuestoFactory(contexto).construir(),
	fortin: (contexto) => new FortinFactory(contexto).construir(),
	saqueada: (contexto) => new AldeaSaqueadaFactory(contexto).construir(),
	guarida_del_trol: (contexto) => new GuaridaDelTrolFactory(contexto).construir(),
	pueblo: (contexto) => new PuebloFactory(contexto).construir(),
	fortaleza: (contexto) => new FortalezaGoblinFactory(contexto).construir(),
	tumulo: (contexto) => new TumuloFactory(contexto).construir(),
	torre_del_hechicero: (contexto) => new TorreDelHechiceroFactory(contexto).construir(),
	salon_enano: (contexto) => new SalonEnanoFactory(contexto).construir(),
	nido: (contexto) => new NidoDeGuivernosFactory(contexto).construir(),
	ciudadela: (contexto) => new CiudadelaFactory(contexto).construir(),
	// La de `specs/archivo/67-pesca-y-botes.md`.
	pesquera: (contexto) => new PesqueraFactory(contexto).construir(),
	// Las del subsuelo profundo (`specs/archivo/63-subsuelo-profundo.md`): su centro ya está bajo tierra.
	ruinas_enanas: (contexto) => new RuinasEnanasFactory(contexto).construir(),
	nido_de_aranas: (contexto) => new NidoDeAranasFactory(contexto).construir(),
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

/** Lo que le importa del contexto a una fábrica que recibe su entrada aparte. */
type ContextoSinCentro = Partial<Omit<ContextoDeFabrica, 'centro'>>;

/** Un dungeon con su entrada en esa posición y esos grupos de guardianes (LOCF-2): con el `RNG` en curso. */
export function crearDungeon(posicionEntrada: PosicionLocal, grupos = 0, { nivel, faccion, botin }: ContextoSinCentro = {}): DungeonFactory {
	const dungeon = new DungeonFactory({
		posicionEntrada: posicionEntrada,
		preferenciasHabitacion: {
			maximo: 20,
			minimo: 12,
		},
		grupos,
		nivel,
		faccion,
		botin,
	});
	dungeon.crearDungeon();
	return dungeon;
}

/** Un cementerio con su escalera en esa posición y esos grupos en los pasillos (LOCF-2): con el `RNG` en curso. */
export function crearCementerio(
	posicionEntrada: PosicionLocal, gruposErrantes = GRUPOS_DEL_CEMENTERIO, { nivel, faccion, factor = 1 }: ContextoSinCentro = {}
): CementerioFactory {
	const cementerio = new CementerioFactory({
		posicionEntrada,
		celdasCripta: { minimo: 16, maximo: 24 },
		gruposErrantes,
		chanceDeGuardianEnNicho: CHANCE_DE_GUARDIAN_EN_NICHO * factor,
		factor,
		nivel,
		faccion,
	});
	cementerio.crearCementerio();
	return cementerio;
}
