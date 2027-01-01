import type Tile from '../../mapa/Tile';
import type Entidad from '../Entidad';
import type Item from '../Item';
import type { Encargo, EncargoActivo } from '../encargos/tipos';
import type { ComoLanzar } from '../magia/hechizos';
import Abrir from './Abrir';
import { abrirSello } from './AbrirSello';
import Accionar from './Accionar';
import { alquilarCama } from './AlquilarCama';
import { comerDelSuelo, darDeComer } from './Alimentar';
import Apagar from './Apagar';
import Arrojar from './Arrojar';
import Ascender from './Ascender';
import Atacar from './Atacar';
import Avanzar from './Avanzar';
import Bump from './Bump';
import { abrirConLlave, cerrarConLlave } from './Cerraduras';
import Cerrar from './Cerrar';
import { comprar, vender } from './Comerciar';
import { comprarGanado } from './ComprarGanado';
import Descender from './Descender';
import Destrabar from './Destrabar';
import Desequipar from './Desequipar';
import Disparar from './Disparar';
import Encender from './Encender';
import { aceptarEncargo, cobrarEncargo } from './Encargos';
import { aprenderHechizo, aprenderReceta, tomarLeccion } from './Ensenar';
import Equipar from './Equipar';
import Esperar from './Esperar';
import GolpearPuerta from './GolpearPuerta';
import Incendiar from './Incendiar';
import Lanzar, { TiradasDeHechizo } from './Lanzar';
import Llenar from './Llenar';
import Morir from './Morir';
import { comprarMontura, desmontar, engancharCarro, montar, soltarCarro } from './Montar';
import { desembarcar, embarcar } from './Navegar';
import { faenar, sacar } from './Ordenar';
import Rearmar from './Rearmar';
import Recargar from './Recargar';
import Recoger from './Recoger';
import Reparar from './Reparar';
import { alimentar, contratar, darle, despedir, liberar, mandarACasa, pedirle, unirse } from './Seguidores';
import Sembrar from './Sembrar';
import Soltar from './Soltar';
import Trabar from './Trabar';
import Usar from './Usar';

/**
 * Las acciones que puede hacer una entidad en su turno devuelven `true` si consumieron el turno.
 * Ninguna reprograma a la entidad: de eso se encarga el `EventManager`. Las de las barreras (spec
 * `specs/archivo/20-cerraduras-y-barreras.md`) se llaman a través de una función: sus módulos importan el `EventManager` (el ruido), que
 * llega a la IA y de vuelta a este archivo, y en ese ciclo la referencia directa podría quedar `undefined`.
 */
export default {
	aceptarEncargo: (actor: Entidad, aldeano: Entidad, encargo: Encargo): boolean => aceptarEncargo(actor, aldeano, encargo),
	abrir: Abrir,
	abrirConLlave: (actor: Entidad, tile: Tile): boolean => abrirConLlave(actor, tile),
	abrirSello: (actor: Entidad, guardian: Entidad): boolean => abrirSello(actor, guardian),
	accionar: (actor: Entidad, tile: Tile): boolean => Accionar(actor, tile),
	alquilarCama: (actor: Entidad, posadero: Entidad): boolean => alquilarCama(actor, posadero),
	apagar: Apagar,
	aprenderReceta: (alumno: Entidad, maestro: Entidad, receta: string): boolean => aprenderReceta(alumno, maestro, receta),
	aprenderHechizo: (alumno: Entidad, maestro: Entidad, hechizo: string): boolean => aprenderHechizo(alumno, maestro, hechizo),
	arrojar: Arrojar,
	ascender: Ascender,
	atacar: Atacar,
	avanzar: Avanzar,
	bump: Bump,
	cerrar: Cerrar,
	cobrarEncargo: (actor: Entidad, aldeano: Entidad, encargo: EncargoActivo): boolean => cobrarEncargo(actor, aldeano, encargo),
	comprar: (actor: Entidad, mercader: Entidad, item: Item, cantidad?: number): boolean => comprar(actor, mercader, item, cantidad),
	comprarMontura: (actor: Entidad, mercader: Entidad, id: string): boolean => comprarMontura(actor, mercader, id),
	cerrarConLlave: (actor: Entidad, tile: Tile): boolean => cerrarConLlave(actor, tile),
	descender: Descender,
	alimentar: (actor: Entidad, otro: Entidad): boolean => (otro.domable ? darDeComer(actor, otro) : alimentar(actor, otro)),
	comerDelSuelo: (animal: Entidad, tile: Tile, jugador?: Entidad): boolean => comerDelSuelo(animal, tile, jugador),
	comprarGanado: (actor: Entidad, mercader: Entidad, id: string): boolean => comprarGanado(actor, mercader, id),
	faenar: (actor: Entidad, animal: Entidad): boolean => faenar(actor, animal),
	sacar: (actor: Entidad, animal: Entidad): boolean => sacar(actor, animal),
	contratar: (actor: Entidad, otro: Entidad): boolean => contratar(actor, otro),
	darle: (jefe: Entidad, actor: Entidad, item: Item, cantidad?: number): boolean => darle(jefe, actor, item, cantidad),
	liberar: (actor: Entidad, otro: Entidad): boolean => liberar(actor, otro),
	mandarACasa: (actor: Entidad, otro: Entidad): boolean => mandarACasa(actor, otro),
	pedirle: (jefe: Entidad, actor: Entidad, item: Item, cantidad?: number): boolean => pedirle(jefe, actor, item, cantidad),
	despedir: (jefe: Entidad, actor: Entidad): boolean => despedir(jefe, actor),
	desembarcar: (actor: Entidad, tile: Tile): boolean => desembarcar(actor, tile),
	desmontar: (actor: Entidad): boolean => desmontar(actor),
	destrabar: (actor: Entidad, tile: Tile): boolean => Destrabar(actor, tile),
	desequipar: Desequipar,
	disparar: Disparar,
	empezarReparacion: (actor: Entidad, item: Item): boolean => Reparar(actor, item),
	embarcar: (actor: Entidad, tile: Tile): boolean => embarcar(actor, tile),
	encender: Encender,
	engancharCarro: (actor: Entidad, tile: Tile): boolean => engancharCarro(actor, tile),
	equipar: Equipar,
	esperar: Esperar,
	golpearPuerta: (actor: Entidad, tile: Tile): boolean => GolpearPuerta(actor, tile),
	incendiar: Incendiar,
	lanzar: (actor: Entidad, como: ComoLanzar, tile?: Tile, tiradas?: TiradasDeHechizo): boolean => Lanzar(actor, como, tile, tiradas),
	llenar: (actor: Entidad, frasco: Item | undefined, tile: Tile): boolean => Llenar(actor, frasco, tile),
	montar: (actor: Entidad, tile: Tile): boolean => montar(actor, tile),
	morir: Morir,
	rearmar: (actor: Entidad, tile: Tile): boolean => Rearmar(actor, tile),
	recargar: Recargar,
	recoger: Recoger,
	sembrar: (actor: Entidad, semilla: Item | undefined, tile: Tile): boolean => Sembrar(actor, semilla, tile),
	soltar: Soltar,
	soltarCarro: (actor: Entidad): boolean => soltarCarro(actor),
	tomarLeccion: (alumno: Entidad, maestro: Entidad, skill: string): boolean => tomarLeccion(alumno, maestro, skill),
	trabar: (actor: Entidad, tile: Tile): boolean => Trabar(actor, tile),
	unirse: (actor: Entidad, jefe: Entidad): boolean => unirse(actor, jefe),
	usar: Usar,
	vender: (actor: Entidad, mercader: Entidad, item: Item, cantidad?: number): boolean => vender(actor, mercader, item, cantidad),
};
