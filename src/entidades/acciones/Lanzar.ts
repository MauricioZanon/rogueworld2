import { DatosHechizo } from '../../datos/esquemas/hechizos';
import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import RNG from '../../utils/RNG/RNG';
import { salvarAlInvulnerable } from '../debug/interruptores';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { Fuego, seMojaElFuego } from '../fuego/Fuego';
import { quitarDelInventario } from '../inventario';
import { alcanzados, chanceDeLanzar, ComoLanzar, ELEGIR_UN_OBJETIVO, esDañino, motivoParaLanzar, potenciaDe } from '../magia/hechizos';
import { Mana } from '../magia/mana';
import { descubrirRasgo } from '../enciclopedia/descubrirRasgo';
import { anotarDaño, contraLosRasgos } from '../rasgos';
import { quemarCaidos } from '../../mapa/caidos';
import { RegistroDeHechizos } from '../magia/RegistroDeHechizos';
import { Skills } from '../skills/Skills';
import { Stats } from '../stats/stats';
import { buscarAlAtacante, ofenderYProvocar } from './golpear';
import Morir, { comoJefe } from './Morir';

/** La causa de la muerte de quien se mata con el contragolpe de un hechizo. */
export const CAUSA_DEL_CONTRAGOLPE = 'a backfiring spell';

/**
 * Tiradas fijas para los tests, de 0 a 1 como `RNG.getRandom()`: sale bien si `lanzar` es menor que la chance, y el
 * contragolpe pasa si `contragolpe` es menor que la chance de fallar. Sin ellas, el `RNG`.
 */
export type TiradasDeHechizo = { lanzar?: number, contragolpe?: number };

/** Por qué no se puede lanzar, contando que todo hechizo que no es propio necesita un tile. */
export function motivoParaNoLanzar(actor: Entidad, como: ComoLanzar, tile?: Tile): string | undefined {
	const motivo = motivoParaLanzar(actor, como, tile);
	if (motivo) return motivo;
	return !tile && RegistroDeHechizos.obtener(como.hechizo).objetivo !== 'propio' ? ELEGIR_UN_OBJETIVO : undefined;
}

/**
 * Lanza un hechizo (HEZ-5 de `specs/archivo/34-mana-y-hechizos.md`), de memoria o de un pergamino. Con un motivo (`motivoParaNoLanzar`), no hace nada y devuelve `false`. Si
 * no, el turno cuesta el `tiempo` del hechizo, practica su escuela y tira: si sale bien, gasta el maná y, si lo leyó, una unidad del pergamino,
 * y hace lo suyo en lo que alcanza; si falla, gasta la mitad del maná y, con otra tirada, se lleva el contragolpe. Avisa con
 * `lanzamiento`, `hechizoAlcanzo` y, si alguien muere, `muerte`.
 */
export default function Lanzar(actor: Entidad, como: ComoLanzar, tile?: Tile, tiradas: TiradasDeHechizo = {}): boolean {
	if (motivoParaNoLanzar(actor, como, tile)) return false;
	const hechizo = RegistroDeHechizos.obtener(como.hechizo);
	if (actor.aiComp) actor.aiComp.multiplicadorDeCosto = hechizo.tiempo ?? 1;
	const chance = chanceDeLanzar(actor, hechizo);
	const sale = (tiradas.lanzar ?? RNG.getRandom()) < chance / 100;
	Skills.practicar(actor, hechizo.escuela);
	if (sale) {
		salirBien(actor, hechizo, como, tile);
	} else {
		fallar(actor, hechizo, como, chance, tiradas, tile);
	}
	return true;
}

function salirBien(actor: Entidad, hechizo: DatosHechizo, { pergamino }: ComoLanzar, tile?: Tile): void {
	Mana.gastar(actor, hechizo.costo);
	if (pergamino) quitarDelInventario(actor, pergamino, 1);
	const { tiles, actores } = alcanzados(actor, hechizo, tile);
	Eventos.emitir('lanzamiento', { actor, hechizo, exito: true, ...(pergamino ? { pergamino } : {}), ...(tile ? { tile } : {}) });
	actores.forEach((objetivo) => alcanzar(actor, objetivo, hechizo));
	tiles.forEach((alcanzado) => cambiarTile(actor, alcanzado, hechizo));
}

/**
 * Lo que le hace el hechizo a un actor alcanzado: le quita efectos, lo daña (sin armadura), lo cura y le aplica efectos. El daño
 * y la curación, con la potencia del que lo lanza (CONH-7 de `specs/archivo/35-aprender-hechizos.md`). Lastimar a otro es atacarlo (HEZ-6).
 */
function alcanzar(lanzador: Entidad, objetivo: Entidad, hechizo: DatosHechizo): void {
	const salud = objetivo.statsComp?.salud;
	if (!salud || salud.actual <= 0) return;
	const { daño: tiradaDeDaño, curacion, aplica = [], quita = [] } = hechizo.hace;
	const ataca = objetivo !== lanzador && esDañino(hechizo);
	if (ataca) ofenderYProvocar(lanzador, objetivo);
	quita.forEach((id) => Efectos.quitar(objetivo, id));
	const potencia = potenciaDe(lanzador, hechizo);
	// Lo que resiste (CRR-2 de `specs/archivo/61-criaturas.md`): un hechizo siempre cuenta como magia para quien la necesita.
	const tipo = hechizo.hace.tipo ?? 'magia';
	const { factor, resistido } = contraLosRasgos(objetivo, { tipo, magico: true });
	const daño = tiradaDeDaño ? Math.round(RNG.getRandomEntre(tiradaDeDaño.min, tiradaDeDaño.max) * potencia * factor) : 0;
	salud.actual -= daño;
	salvarAlInvulnerable(objetivo);
	if (daño > 0) anotarDaño(objetivo, tipo);
	const loResiste = !!tiradaDeDaño && resistido;
	if (loResiste) descubrirRasgo(objetivo, `resiste:${ tipo }`);
	if (salud.actual <= 0) {
		const tile = Mapa.obtenerTile(objetivo.posicion);
		Eventos.emitir('hechizoAlcanzo', { lanzador, objetivo, hechizo, daño, curado: 0, efectos: [], mata: true });
		Morir(objetivo, tipo);
		Eventos.emitir('muerte', { atacante: lanzador, objetivo, tile, ...comoJefe(objetivo) });
		return;
	}
	const antes = salud.actual;
	if (curacion) salud.actual = Math.max(antes, Math.min(Stats.valor(objetivo, 'saludMaxima'), antes + Math.round(curacion * potencia)));
	Eventos.emitir('hechizoAlcanzo', { lanzador, objetivo, hechizo, daño, curado: salud.actual - antes, efectos: [...aplica], mata: false, ...(loResiste ? { resistido: true } : {}) });
	aplica.forEach((id) => Efectos.aplicar(objetivo, id));
	if (ataca) buscarAlAtacante(objetivo, lanzador);
}

/** Cambia el terreno del tile si es de uno que el hechizo transforma, y le prende fuego si el hechizo incendia y puede arder. */
function cambiarTile(lanzador: Entidad, tile: Tile, { hace }: DatosHechizo): void {
	const cambio = hace.transforma?.find(({ de }) => de === tile.terreno.id);
	if (cambio) {
		tile.terreno = EntidadFactory.obtenerDefinicion(cambio.a as IdEntidad);
		refrescarVisionDelJugador(tile, lanzador.flags.has('JUGADOR') ? lanzador : undefined);
	}
	if (hace.incendia && Fuego.puedeArder(tile) && !seMojaElFuego(tile)) {
		Fuego.prender(tile);
	}
	// El fuego de un hechizo también quema al que se iba a levantar (CRR-4 de `specs/archivo/61-criaturas.md`).
	if (hace.incendia || hace.tipo === 'fuego') quemarCaidos(tile);
}

/** Falla (HEZ-5): la mitad del maná y, con otra tirada contra la chance de fallar, el contragolpe. */
function fallar(actor: Entidad, hechizo: DatosHechizo, { pergamino }: ComoLanzar, chance: number, tiradas: TiradasDeHechizo, tile?: Tile): void {
	Mana.gastar(actor, Math.ceil(hechizo.costo / 2));
	const base = { actor, hechizo, exito: false, ...(pergamino ? { pergamino } : {}), ...(tile ? { tile } : {}) };
	const hayContragolpe = (tiradas.contragolpe ?? RNG.getRandom()) < (100 - chance) / 100;
	if (!hayContragolpe) {
		Eventos.emitir('lanzamiento', base);
		return;
	}
	const { daño: tiradaDeDaño, aplica = [] } = hechizo.contragolpe;
	const daño = tiradaDeDaño ? RNG.getRandomEntre(tiradaDeDaño.min, tiradaDeDaño.max) : 0;
	const salud = actor.statsComp?.salud;
	if (salud) salud.actual -= daño;
	salvarAlInvulnerable(actor);
	const muere = !!salud && salud.actual <= 0;
	Eventos.emitir('lanzamiento', { ...base, contragolpe: { daño, efectos: muere ? [] : [...aplica] } });
	if (muere) {
		const tileDelActor = Mapa.obtenerTile(actor.posicion);
		Morir(actor);
		Eventos.emitir('muerte', { objetivo: actor, tile: tileDelActor, causa: CAUSA_DEL_CONTRAGOLPE, ...comoJefe(actor) });
		return;
	}
	aplica.forEach((id) => Efectos.aplicar(actor, id));
}
