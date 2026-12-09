import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import type { ResultadoDeAtaque, TipoDeAtaque } from '../combate';
import Entidad from '../Entidad';
import { itemsEquipados } from '../equipo';
import type Item from '../Item';
import { IDS_SKILLS } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';
import Morir from './Morir';

/** Cómo fue el ataque: el tipo, la skill que practica el atacante y, a distancia, el proyectil. */
export type DatosDelGolpe = { tipo: TipoDeAtaque, skill: string, proyectil?: Item };

/**
 * Aplica al actor del tile un ataque ya resuelto (`resolverAtaque`), sea un golpe, un disparo o un item arrojado: le
 * resta el daño, avisa con `ataque` y, si lo mató, lo saca del juego y avisa con `muerte`. Los dos practican (SKC-1 de
 * `specs/archivo/skills-y-practica.md`): el atacante, `skill` (acierte o no); el defensor, si sobrevive, la esquiva y la
 * skill de cada armadura puesta que tenga una. Un actor con IA que sobrevive a un ataque a distancia sabe de dónde vino
 * (DIS-9 de `specs/archivo/ataques-a-distancia.md`). Practicar no tira dados. `Morir` se importa directo y no por `Acciones`,
 * que importa a quienes usan esta función.
 */
export function golpear(atacante: Entidad, tile: Tile, resultado: ResultadoDeAtaque, { tipo, skill, proyectil }: DatosDelGolpe): void {
	const objetivo: Entidad = tile.actor;
	const { acerto, critico, daño, absorbido } = resultado;
	objetivo.statsComp.salud.actual -= daño;
	const mata = objetivo.statsComp.salud.actual <= 0;
	Eventos.emitir('ataque', {
		atacante, objetivo, tile, acerto, critico, daño, absorbido, mata, tipo, ...(proyectil ? { proyectil } : {}),
	});
	Skills.practicar(atacante, skill);
	if (mata) {
		Morir(objetivo);
		Eventos.emitir('muerte', { atacante, objetivo, tile });
		return;
	}
	practicarDefensa(objetivo);
	if (tipo !== 'cuerpoACuerpo') {
		buscarAlAtacante(objetivo, atacante);
	}
}

/** Lo que practica quien recibe un ataque: la esquiva y la skill de cada armadura puesta que tenga una. */
function practicarDefensa(defensor: Entidad): void {
	Skills.practicar(defensor, IDS_SKILLS.esquiva);
	itemsEquipados(defensor)
		.map((item) => item.armaduraComp?.skill)
		.filter((skill) => skill)
		.forEach((skill) => Skills.practicar(defensor, skill));
}

/**
 * Un NPC atacado de lejos va a buscar al atacante aunque no lo vea (DIS-9): recuerda dónde está y pasa a `combat`, sin
 * actuar ahora (actúa en su turno). El jugador decide solo.
 */
function buscarAlAtacante(defensor: Entidad, atacante: Entidad): void {
	const ia = defensor.aiComp;
	if (!ia || defensor.flags.has('JUGADOR') || !atacante.posicion) return;
	ia.ultimaPosicionVista = { ...atacante.posicion };
	ia.estadoActual = 'combat';
}
