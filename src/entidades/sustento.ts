import { distanciaEntre } from '../mapa/Posicion';
import { diaDeCobro } from '../utils/tiempo/calendario';
import { Eventos } from '../utils/eventos/Eventos';
import { monedasDe, pagar } from './comercio';
import { Efectos } from './efectos/Efectos';
import type Entidad from './Entidad';
import { quitarDelInventario } from './inventario';
import type Item from './Item';
import { podrido, restanteParaPudrirse, revisarLoQueLleva } from './perecedero';
import { esGanado, jefeDe, seguidoresDe } from './registroDeSeguidores';
import { PRACTICA_POR_ANIMAL, PRACTICA_POR_PERSONA, cambiarLealtad, contratoDe } from './seguidores';
import { IDS_SKILLS } from './skills/RegistroDeSkills';
import { Skills } from './skills/Skills';

/**
 * Lo que cobra y come un seguidor (SEL-1 a SEL-3 de `specs/archivo/66-seguidores.md`): una vez por día, a las `HORA_DE_COBRAR`. No usa el `RNG`.
 */

/** El hambre (en minutos) que tiene que aliviar por día: dos panes. */
export const COMIDA_POR_DIA = 600;
/** A cuántos tiles o menos de su jefe come de lo que lleva él. */
export const DISTANCIA_PARA_COMPARTIR = 3;
export const LEALTAD_POR_NO_COBRAR = -20;
export const LEALTAD_POR_NO_COMER = -10;
export const LEALTAD_POR_UN_BUEN_DIA = 1;
/** El efecto del que no comió. */
export const HAMBRE = 'hungry';
/** La necesidad que alivia la comida. */
const NECESIDAD = 'hunger';

/** Los días de cobro del jefe que ya pasaron, a los que están con él: lo llama el `EventManager` una vez por hora de juego. */
export function pasarElDia(jefe: Entidad | null, estaConEl: (seguidor: Entidad) => boolean): void {
	if (jefe) seguidoresDe(jefe).filter(estaConEl).forEach((seguidor) => cobrarYComer(seguidor));
}

/**
 * Le pasan los días de cobro que faltan: cobra y come cada uno. Con `ausente` (durmió lejos y volvió a despertarse, SEM-5), cobra todos, pero
 * comer, comió de lo que llevaba y, si no le alcanzó, el enojo es uno solo; esos días no practican el trato ni suben la lealtad.
 */
export function cobrarYComer(actor: Entidad, { ausente = false } = {}): void {
	// El ganado come en su corral (`mapa/corrales.ts`).
	if (esGanado(actor)) return;
	const hoy = diaDeCobro();
	let pasoHambre = false;
	while (actor.seguidor && actor.seguidor.dia < hoy) {
		const jefe = jefeDe(actor);
		if (!jefe) return;
		actor.seguidor.dia++;
		const { dia } = actor.seguidor;
		const cobro = cobrar(actor, jefe);
		const comio = comer(actor, jefe);
		const { salario } = contratoDe(actor);
		if (salario > 0 && cobro) actor.seguidor.pagadoHasta = dia;
		if (comio) actor.seguidor.comidoHasta = dia;
		mostrarElHambre(actor, comio);
		Eventos.emitir('diaDelSeguidor', { actor, jefe, ...(salario > 0 ? { cobro } : {}), comio });
		if (!cobro) cambiarLealtad(actor, LEALTAD_POR_NO_COBRAR);
		if (!comio && !(ausente && pasoHambre)) cambiarLealtad(actor, LEALTAD_POR_NO_COMER);
		pasoHambre ||= !comio;
		if (ausente || !cobro || !comio) continue;
		cambiarLealtad(actor, LEALTAD_POR_UN_BUEN_DIA);
		if (contratoDe(actor).clase === 'animal') Skills.practicar(jefe, IDS_SKILLS.animales, PRACTICA_POR_ANIMAL);
		else Skills.practicar(jefe, IDS_SKILLS.trato, PRACTICA_POR_PERSONA);
	}
}

/** Toma su salario de las monedas del jefe. Si no alcanzan, no toma nada: la deuda no se acumula. */
function cobrar(actor: Entidad, jefe: Entidad): boolean {
	const { salario } = contratoDe(actor);
	if (salario === 0) return true;
	if (monedasDe(jefe) < salario) return false;
	pagar(jefe, actor, salario);
	return true;
}

/**
 * Come hasta aliviar `COMIDA_POR_DIA`: primero de lo suyo y después de lo que lleva su jefe, si está cerca; lo que se pudre antes, primero.
 * Devuelve si llegó al menos a la mitad.
 */
function comer(actor: Entidad, jefe: Entidad): boolean {
	const cerca = !!actor.posicion && !!jefe.posicion && distanciaEntre(actor.posicion, jefe.posicion) <= DISTANCIA_PARA_COMPARTIR;
	let falta = COMIDA_POR_DIA;
	for (const quien of [actor, ...(cerca ? [jefe] : [])]) {
		for (const item of comidaDe(quien)) {
			const alivio = item.usoComp.alivia[NECESIDAD];
			while (falta > 0 && item.cantidad > 0 && quien.inventarioComp.items.includes(item)) {
				quitarDelInventario(quien, item, 1);
				falta -= alivio;
			}
			if (falta <= 0) return true;
		}
	}
	return falta <= COMIDA_POR_DIA / 2;
}

/** La comida que lleva y le hace bien: ni podrida, ni congelada, ni lo que aplica un efecto malo o cura (eso es para las heridas). */
export function comidaDe(actor: Entidad): Item[] {
	revisarLoQueLleva(actor);
	return (actor.inventarioComp?.items ?? [])
		.filter(({ usoComp }) => usoComp?.verbo === 'comer' && !!usoComp.alivia?.[NECESIDAD] && !usoComp.curacion && !usoComp.aguaSucia)
		.filter((item) => !podrido(item) && !item.congelado && !(item.usoComp.efectos ?? []).some((id) => Efectos.obtener(id).perjudicial))
		.map((item, orden) => ({ item, orden, restante: restanteParaPudrirse(item) ?? Infinity }))
		.sort((a, b) => (a.restante === b.restante ? a.orden - b.orden : a.restante - b.restante))
		.map(({ item }) => item);
}

function mostrarElHambre(actor: Entidad, comio: boolean): void {
	if (comio) Efectos.quitar(actor, HAMBRE);
	else if (!Efectos.tiene(actor, HAMBRE)) Efectos.aplicar(actor, HAMBRE);
}
