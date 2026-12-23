import { distanciaEntre } from '../../mapa/Posicion';
import { Eventos } from '../../utils/eventos/Eventos';
import RNG from '../../utils/RNG/RNG';
import { ContadorDeInstancias } from '../contadorDeInstancias';
import { partesDe, partesQueTrata } from '../cuerpo';
import { EnQueParte, Efectos } from '../efectos/Efectos';
import { IDS_EFECTOS } from '../efectos/RegistroDeEfectos';
import Entidad from '../Entidad';
import { agregarAlInventario, quitarDelInventario } from '../inventario';
import { Mana } from '../magia/mana';
import Item from '../Item';
import { Necesidades } from '../necesidades/Necesidades';
import { Stats } from '../stats/stats';

/**
 * Por qué el actor no puede usar ahora el item en el objetivo (spec `specs/archivo/11-usar-items.md`, USOA-1; con otro objetivo,
 * HUI-7 de `specs/archivo/14-ia-ampliada.md`), en una frase para el jugador, o `undefined` si puede: el item tiene que tener `usoComp` y
 * estar en su inventario, el objetivo (por defecto, él mismo) tiene que estar adyacente, y el item le tiene que hacer
 * algo. Uno que aplica un efecto que no es perjudicial siempre le hace algo (renueva la duración); uno que solo cura, quita
 * efectos, alivia necesidades o aplica efectos perjudiciales (un remedio que frena una enfermedad, como el tónico amargo: BMP-6
 * de `specs/archivo/37-barreras-magicas.md`), no si el objetivo tiene la vida llena, no tiene ninguno de esos efectos y no tiene esas
 * necesidades (o las tiene en 0) (`It wouldn't do anything: you're already at full health.`, `... you aren't thirsty.`; COM-1). Un efecto
 * de una parte (`tended`) le hace algo si hay una parte en la que sirva (`partesQueTrata`); con `parte`, tiene que ser esa.
 */
export function motivoParaNoUsar(actor: Entidad, item: Item, objetivo: Entidad = actor, { parte }: EnQueParte = {}): string | undefined {
	const uso = item.usoComp;
	if (!uso) return 'It can\'t be used.';
	if (!actor.inventarioComp?.items.includes(item)) return 'You aren\'t carrying it.';
	if (objetivo !== actor && !estaAlLado(actor, objetivo)) return 'It\'s too far away.';
	// PUD-2 de `specs/archivo/55-agricultura-y-conservacion.md`.
	if (item.congelado) return 'It\'s frozen solid.';
	const tratables = partesQueTrata(item, objetivo);
	if (parte !== undefined && !tratables.some(({ id }) => id === parte)) {
		const nombre = partesDe(objetivo).find(({ id }) => id === parte)?.nombre ?? parte;
		return `It wouldn't do anything for ${ objetivo === actor ? 'your' : 'the' } ${ nombre }.`;
	}
	if (tratables.length > 0) return undefined;
	const aplica = (uso.efectos ?? []).filter((id) => !Efectos.obtener(id).porParte);
	if (aplica.some((id) => !Efectos.obtener(id).perjudicial)) return undefined;
	// Los efectos perjudiciales que aplica cuentan como los que quita: le hace algo si ya los tiene (los renueva).
	const quita = [...(uso.quitaEfectos ?? []), ...(uso.convierte ? [uso.convierte.de] : []), ...aplica];
	const alivia = Object.keys(uso.alivia ?? {});
	if ((uso.curacion && vidaQueFalta(objetivo) > 0) || quita.some((id) => Efectos.tiene(objetivo, id))) return undefined;
	if (uso.mana && manaQueFalta(objetivo) > 0) return undefined;
	if (alivia.some((id) => (Necesidades.carencia(objetivo, id) ?? 0) > 0)) return undefined;
	const esElActor = objetivo === actor;
	const motivos: string[] = [];
	if (uso.curacion) {
		motivos.push(esElActor ? 'you\'re already at full health' : `the ${ nombreDe(objetivo) } is already at full health`);
	}
	if (quita.length) {
		const efectos = listaConO(quita.map((id) => Efectos.obtener(id).nombre));
		motivos.push(esElActor ? `you aren't ${ efectos }` : `the ${ nombreDe(objetivo) } isn't ${ efectos }`);
	}
	if (uso.mana) {
		motivos.push(esElActor ? 'your mana is full' : `the ${ nombreDe(objetivo) }'s mana is full`);
	}
	if (alivia.length) {
		// El nombre del primer umbral de cada una: `hungry`, `thirsty`.
		const estados = listaConO(alivia.map((id) => Efectos.obtener(Necesidades.obtener(id).umbrales[0].efecto).nombre));
		motivos.push(esElActor ? `you aren't ${ estados }` : `the ${ nombreDe(objetivo) } isn't ${ estados }`);
	}
	return `It wouldn't do anything: ${ motivos.join(' and ') }.`;
}

/**
 * El actor come, bebe o usa una unidad del item de su inventario (USOA-2), en sí mismo o en un actor adyacente (HUI-7):
 * la gasta (el resto de la pila queda), cura al objetivo `curacion` sin pasar de su vida máxima, emite `usar`, y después
 * le quita los efectos de `quitaEfectos` que tenga y le aplica los de `efectos` (que avisan con sus propios eventos).
 * Los que son de una parte, en una sola (PCE-2 de `specs/archivo/50-partes-del-cuerpo.md`): `parte` o, sin ella, la primera en la que sirve.
 * Devuelve `false` (no consume el turno) si no puede (`motivoParaNoUsar`). Cuesta un turno normal. Es instantánea
 * aunque el item tenga `tiempo`: comerlo despacio es la actividad `comer` o `beber`, que la usa al terminar.
 */
export default (actor: Entidad, item: Item, objetivo: Entidad = actor, enParte: EnQueParte = {}): boolean => {
	if (motivoParaNoUsar(actor, item, objetivo, enParte)) return false;
	consumir(actor, item, objetivo, enParte);
	return true;
};

/**
 * Lo que hace usar el item, sin preguntar si sirve: gasta una unidad, cura, alivia las necesidades de `alivia` (COM-1),
 * emite `usar` y quita y aplica los efectos; si estaba podrido, intoxica (POD-4). La usan `usar` y las actividades de
 * comer y beber al terminar.
 */
export function consumir(actor: Entidad, item: Item, objetivo: Entidad = actor, enParte: EnQueParte = {}): void {
	const uso = item.usoComp;
	const parte = enParte.parte ?? partesQueTrata(item, objetivo)[0]?.id;
	const podrido = item.podrido;
	const unidad = quitarDelInventario(actor, item, 1);
	let curado = 0;
	if (uso.curacion && objetivo.statsComp?.salud) {
		curado = Math.min(uso.curacion, vidaQueFalta(objetivo));
		objetivo.statsComp.salud.actual += curado;
	}
	// El maná (MAGA-2 de `specs/archivo/38-contenido-magico.md`): sin pasar del máximo.
	if (uso.mana) Mana.sumar(objetivo, uso.mana);
	Eventos.emitir('usar', {
		actor, item: unidad, verbo: uso.verbo, curado, ...(objetivo !== actor ? { objetivo } : {}), ...(podrido ? { podrido: true as const } : {}),
		...(parte ? { parte } : {}),
	});
	Object.entries(uso.alivia ?? {}).forEach(([id, minutos]) => Necesidades.aliviar(objetivo, id, minutos));
	(uso.quitaEfectos ?? []).forEach((id) => quitarDe(objetivo, id, parte));
	if (uso.convierte) Efectos.convertir(objetivo, uso.convierte.de, uso.convierte.a, { parte });
	// Uno de una parte, sin ninguna que tratar, no se aplica: una venda no sirve en un cuerpo sano.
	(uso.efectos ?? []).filter((id) => parte !== undefined || !Efectos.obtener(id).porParte).forEach((id) => Efectos.aplicar(objetivo, id, { parte }));
	// Lo podrido hace lo de siempre y además intoxica (POD-4 de `specs/archivo/19-heridas-y-enfermedades.md`).
	if (podrido) Efectos.aplicar(objetivo, IDS_EFECTOS.intoxicacion);
	// El agua sin hervir (HRV-3 de `specs/archivo/55-agricultura-y-conservacion.md`).
	enfermarPorElAgua(objetivo, uso.aguaSucia ?? 0);
	// Lo que queda al gastarlo: el frasco vacío (`EntidadFactory` acá sería un ciclo de imports).
	if (uso.deja) agregarAlInventario(actor, new Item(uso.deja, ContadorDeInstancias.siguiente()));
}

/** Beber agua con esa chance de enfermar (HRV-2): la tira y, si sale, `stomach_sick`. El agua limpia no usa el `RNG`. */
export function enfermarPorElAgua(actor: Entidad, chance: number): void {
	if (chance > 0 && RNG.getRandom() < chance) Efectos.aplicar(actor, IDS_EFECTOS.aguaSucia);
}

/**
 * Le quita el efecto. Si es de una parte, el de esa, y también uno que no dice en cuál (el de una partida de antes de las partes o el de un
 * cuerpo que no las tiene).
 */
function quitarDe(objetivo: Entidad, id: string, parte: string | undefined): void {
	if (!Efectos.obtener(id).porParte) {
		Efectos.quitar(objetivo, id);
		return;
	}
	if (parte !== undefined) Efectos.quitar(objetivo, id, { parte });
	if (Efectos.activos(objetivo).some((activo) => activo.id === id && activo.parte === undefined)) Efectos.quitarSinParte(objetivo, id);
}

/** Cuánto maná le falta para el máximo (0 si está lleno). */
export function manaQueFalta(actor: Entidad): number {
	return Math.max(0, Mana.maximo(actor) - Mana.actual(actor));
}

/** Cuánta vida le falta para la máxima (0 si no tiene salud o está llena). */
export function vidaQueFalta(actor: Entidad): number {
	const salud = actor.statsComp?.salud;
	if (!salud) return 0;
	return Math.max(0, Stats.valor(actor, 'saludMaxima') - salud.actual);
}

function estaAlLado(actor: Entidad, otro: Entidad): boolean {
	if (!actor.posicion || !otro.posicion) return false;
	return distanciaEntre(actor.posicion, otro.posicion) === 1;
}

function nombreDe(actor: Entidad): string {
	return actor.nombreComp?.nombre ?? actor.id;
}

/** `poisoned, sick or stomach-sick`. */
function listaConO(nombres: readonly string[]): string {
	return nombres.length > 1 ? `${ nombres.slice(0, -1).join(', ') } or ${ nombres[nombres.length - 1] }` : nombres[0];
}
