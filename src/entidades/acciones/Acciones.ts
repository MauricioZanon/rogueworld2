import type Tile from '../../mapa/Tile';
import type Entidad from '../Entidad';
import Abrir from './Abrir';
import Accionar from './Accionar';
import Apagar from './Apagar';
import Arrojar from './Arrojar';
import Ascender from './Ascender';
import Atacar from './Atacar';
import Avanzar from './Avanzar';
import Bump from './Bump';
import { abrirConLlave, cerrarConLlave } from './Cerraduras';
import Cerrar from './Cerrar';
import Descender from './Descender';
import Destrabar from './Destrabar';
import Desequipar from './Desequipar';
import Disparar from './Disparar';
import Encender from './Encender';
import Equipar from './Equipar';
import Esperar from './Esperar';
import GolpearPuerta from './GolpearPuerta';
import Incendiar from './Incendiar';
import Morir from './Morir';
import Recargar from './Recargar';
import Recoger from './Recoger';
import Soltar from './Soltar';
import Usar from './Usar';

/**
 * Las acciones que puede hacer una entidad en su turno devuelven `true` si consumieron el turno.
 * Ninguna reprograma a la entidad: de eso se encarga el `EventManager`. Las de las barreras (spec
 * `specs/archivo/cerraduras-y-barreras.md`) se llaman a través de una función: sus módulos importan el `EventManager` (el ruido), que
 * llega a la IA y de vuelta a este archivo, y en ese ciclo la referencia directa podría quedar `undefined`.
 */
export default {
	abrir: Abrir,
	abrirConLlave: (actor: Entidad, tile: Tile): boolean => abrirConLlave(actor, tile),
	accionar: (actor: Entidad, tile: Tile): boolean => Accionar(actor, tile),
	apagar: Apagar,
	arrojar: Arrojar,
	ascender: Ascender,
	atacar: Atacar,
	avanzar: Avanzar,
	bump: Bump,
	cerrar: Cerrar,
	cerrarConLlave: (actor: Entidad, tile: Tile): boolean => cerrarConLlave(actor, tile),
	descender: Descender,
	destrabar: (actor: Entidad, tile: Tile): boolean => Destrabar(actor, tile),
	desequipar: Desequipar,
	disparar: Disparar,
	encender: Encender,
	equipar: Equipar,
	esperar: Esperar,
	golpearPuerta: (actor: Entidad, tile: Tile): boolean => GolpearPuerta(actor, tile),
	incendiar: Incendiar,
	morir: Morir,
	recargar: Recargar,
	recoger: Recoger,
	soltar: Soltar,
	usar: Usar,
};
