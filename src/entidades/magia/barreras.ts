import { DatosHechizo } from '../../datos/esquemas/hechizos';
import type Tile from '../../mapa/Tile';
import type Entidad from '../Entidad';
import { peligroPara, puedePisar } from '../transitabilidad';
import type { ComoLanzar } from './hechizos';
import { hechizosDisponibles } from './pergaminos';
import { RegistroDeHechizos } from './RegistroDeHechizos';

/**
 * Las barreras mágicas (spec `specs/archivo/barreras-magicas.md`): qué hechizos abren un terreno, dejan pasar por él o protegen de su peligro,
 * para que el jugador sepa qué le falta (BMI-1), y con qué hechizo de los que tiene puede abrir el de un tile (BMI-2). Sin
 * dependencias de `Acciones`.
 */

/** Los hechizos cuyo `transforma` cambia ese terreno (BMS-4), en el orden de `hechizos.json`: los que abren un sello o la roca viva. */
export function hechizosQueAbren(terreno: Entidad): DatosHechizo[] {
	return RegistroDeHechizos.todos().filter(({ hace }) => hace.transforma?.some(({ de }) => de === terreno.id));
}

/** Los hechizos que aplican alguno de esos efectos, en el orden de `hechizos.json`. */
function hechizosQueAplican(efectos: readonly string[]): DatosHechizo[] {
	if (!efectos.length) return [];
	return RegistroDeHechizos.todos().filter(({ hace }) => hace.aplica?.some((id) => efectos.includes(id)));
}

function efectosDe(condiciones: readonly ({ flag: string } | { efecto: string })[] | undefined): string[] {
	return (condiciones ?? []).flatMap((condicion) => ('efecto' in condicion ? [condicion.efecto] : []));
}

/** `break seal` o `water breathing or stoneskin`. */
function nombres(hechizos: DatosHechizo[]): string {
	return hechizos.map(({ nombre }) => nombre).join(' or ');
}

/**
 * Para un terreno con `paso` que el actor no pisa (BMI-1): los hechizos que lo abren (`The spell break seal could open it.`) y los
 * que aplican un efecto que lo deja pasar (`The spell water breathing would get you through.`). Si lo pisa, ninguna.
 */
export function pistasParaPasar(actor: Entidad, terreno: Entidad | null | undefined): string[] {
	if (!terreno?.paso || puedePisar(actor, terreno)) return [];
	const pistas: string[] = [];
	const abren = hechizosQueAbren(terreno);
	if (abren.length) pistas.push(`The spell ${ nombres(abren) } could open it.`);
	const dejanPasar = hechizosQueAplican(efectosDe(terreno.paso.con));
	if (dejanPasar.length) pistas.push(`The spell ${ nombres(dejanPasar) } would get you through.`);
	return pistas;
}

/** Para un peligro que el actor sufriría en el tile (BMI-1): los hechizos que aplican un efecto de su `salvo` (`The spell water breathing would protect you.`). */
export function pistasParaElPeligro(actor: Entidad, tile: Tile): string[] {
	const peligro = peligroPara(actor, tile);
	if (!peligro) return [];
	const protegen = hechizosQueAplican(efectosDe(peligro.salvo));
	return protegen.length ? [`The spell ${ nombres(protegen) } would protect you.`] : [];
}

/** Las dos juntas: lo que la magia haría por el actor en ese tile. */
export function pistasDeMagia(actor: Entidad, tile: Tile): string[] {
	return [...pistasParaPasar(actor, tile.terreno), ...pistasParaElPeligro(actor, tile)];
}

/**
 * Cómo lanzaría el actor, sobre el tile, un hechizo que transforma su terreno (BMI-2): el primero de `hechizosDisponibles` (de memoria o
 * de un pergamino) con objetivo `tile` que lo cambia, o `undefined` si no tiene ninguno.
 */
export function hechizoParaElTile(actor: Entidad, tile: Tile): ComoLanzar | undefined {
	if (!tile.terreno) return undefined;
	const disponible = hechizosDisponibles(actor).find(({ hechizo }) => (
		hechizo.objetivo === 'tile' && hechizo.hace.transforma?.some(({ de }) => de === tile.terreno.id)
	));
	if (!disponible) return undefined;
	return { hechizo: disponible.hechizo.id, ...(disponible.pergamino ? { pergamino: disponible.pergamino } : {}) };
}
