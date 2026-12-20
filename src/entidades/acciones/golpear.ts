import Tile from '../../mapa/Tile';
import { avisar } from '../AI-states/aviso';
import { duermeElNPC } from '../AI-states/rutina';
import { Eventos } from '../../utils/eventos/Eventos';
import type { ResultadoDeAtaque, TipoDeAtaque } from '../combate';
import { salvarAlInvulnerable } from '../debug/interruptores';
import { Efectos } from '../efectos/Efectos';
import Entidad from '../Entidad';
import { itemEn, itemsEquipados } from '../equipo';
import { sonEnemigos } from '../Facciones';
import type Item from '../Item';
import { IDS_SKILLS } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';
import { cambiarReputacion, PERDIDA_POR_ATAQUE } from '../reputacion';
import { hacerRuidoLeve } from '../ruido';
import { PRACTICA_POR_TRAICION, RUIDO_DE_PELEA, descubrir } from '../sigilo';
import { GASTO_POR_ATAQUE, GASTO_POR_DISPARO, GASTO_POR_ESQUIVA, gastarStamina } from '../stamina';
import Mapa from '../../mapa/Mapa';
import Morir from './Morir';
import { ofensaDeAtacar } from './motivoParaNoAtacar';

/**
 * Cómo fue el ataque: el tipo, la skill que practica el atacante, a distancia, el proyectil y si fue a traición (el defensor
 * estaba desprevenido, SIGT-1 de `specs/archivo/39-sigilo.md`).
 */
export type DatosDelGolpe = { tipo: TipoDeAtaque, skill: string, proyectil?: Item, aTraicion?: boolean };

/**
 * Aplica al actor del tile un ataque ya resuelto (`resolverAtaque`), sea un golpe, un disparo o un item arrojado: le
 * resta el daño, avisa con `ataque` y, si lo mató, lo saca del juego y avisa con `muerte`. Los dos practican (SKC-1 de
 * `specs/archivo/12-skills-y-practica.md`): el atacante, `skill` (acierte o no); el defensor, si sobrevive, la esquiva y la
 * skill de cada armadura puesta que tenga una. Un actor con IA que sobrevive a un ataque a distancia sabe de dónde vino
 * (DIS-9 de `specs/archivo/13-ataques-a-distancia.md`). Si sobrevive, recibe los efectos del golpe (las heridas, HERC-3 de
 * `specs/archivo/19-heridas-y-enfermedades.md`). Practicar no tira dados. `Morir` se importa directo y no por `Acciones`, que
 * importa a quienes usan esta función. Cada ataque del jugador hace un ruido leve (SIGR-2 de `specs/archivo/39-sigilo.md`). Un golpe a traición
 * (SIGT-3 y SIGT-4) se avisa con `aTraicion`, hace practicar `stealth` y, si sobrevive, el defensor descubre al atacante y lo va a
 * buscar (avisando a los suyos). Atacar y esquivar gastan stamina (STM-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`).
 */
export function golpear(atacante: Entidad, tile: Tile, resultado: ResultadoDeAtaque, { tipo, skill, proyectil, aTraicion }: DatosDelGolpe): void {
	const objetivo: Entidad = tile.actor;
	// Un aldeano dormido se despierta con el golpe (RUT-3): va a buscar a su atacante.
	const dormido = duermeElNPC(objetivo);
	ofenderYProvocar(atacante, objetivo);
	const { acerto, critico, daño, absorbido, efectos } = resultado;
	gastarStamina(atacante, tipo === 'cuerpoACuerpo' ? GASTO_POR_ATAQUE + (itemEn(atacante, 'manoPrincipal')?.pesoUnitario ?? 0) : GASTO_POR_DISPARO);
	if (!acerto) gastarStamina(objetivo, GASTO_POR_ESQUIVA);
	objetivo.statsComp.salud.actual -= daño;
	salvarAlInvulnerable(objetivo);
	const mata = objetivo.statsComp.salud.actual <= 0;
	Eventos.emitir('ataque', {
		atacante, objetivo, tile, acerto, critico, daño, absorbido, mata, tipo, efectos: mata ? [] : efectos, ...(proyectil ? { proyectil } : {}),
		...(aTraicion ? { aTraicion: true as const } : {}),
	});
	Skills.practicar(atacante, skill);
	if (aTraicion) Skills.practicar(atacante, IDS_SKILLS.sigilo, PRACTICA_POR_TRAICION);
	if (atacante.posicion) hacerRuidoLeve(Mapa.obtenerTile(atacante.posicion), RUIDO_DE_PELEA, atacante);
	if (mata) {
		Morir(objetivo);
		Eventos.emitir('muerte', { atacante, objetivo, tile });
		return;
	}
	// Las heridas del golpe (HERC-3 de `specs/archivo/19-heridas-y-enfermedades.md`), que avisan con `efectoAplicado`.
	efectos.forEach((id) => Efectos.aplicar(objetivo, id));
	practicarDefensa(objetivo);
	if (aTraicion) descubrir(objetivo, atacante);
	if (tipo !== 'cuerpoACuerpo' || dormido || aTraicion) {
		buscarAlAtacante(objetivo, atacante);
	}
}

/**
 * Lo que pasa antes de lastimar a alguien, con un golpe o con un hechizo (HEZ-6 de `specs/archivo/34-mana-y-hechizos.md`): atacar a un neutral
 * ofende a su facción (REP-4 de `specs/archivo/32-aldeas-npc-y-comercio.md`) y lo provoca.
 */
export function ofenderYProvocar(atacante: Entidad, objetivo: Entidad): void {
	const ofendida = ofensaDeAtacar(atacante, objetivo);
	if (ofendida) cambiarReputacion(atacante, ofendida, -PERDIDA_POR_ATAQUE);
	provocar(objetivo, atacante);
}

/**
 * Quien ataca a alguien que no es su enemigo (un animal) lo provoca (CAZ-3 de `specs/archivo/18-fauna-y-caza.md`): el atacado lo
 * recuerda en `aiComp.agresores` y, desde ahí, son enemigos. El jugador no recuerda: decide solo.
 */
function provocar(atacado: Entidad, atacante: Entidad): void {
	const ia = atacado.aiComp;
	const id = (atacante as { idInstancia?: number }).idInstancia;
	if (!ia || atacado.flags.has('JUGADOR') || id === undefined || sonEnemigos(atacado, atacante)) return;
	ia.agresores = [...(ia.agresores ?? []), id];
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
 * actuar ahora (actúa en su turno). Si no estaba en combate, avisa a sus aliados (AVI-2 de `specs/archivo/14-ia-ampliada.md`); si
 * estaba huyendo, sigue huyendo (HUI-8). El jugador decide solo.
 */
export function buscarAlAtacante(defensor: Entidad, atacante: Entidad): void {
	const ia = defensor.aiComp;
	if (!ia || defensor.flags.has('JUGADOR') || !atacante.posicion) return;
	ia.ultimaPosicionVista = { ...atacante.posicion };
	if (ia.estadoActual === 'combat' || ia.estadoActual === 'flee') return;
	ia.busqueda = undefined;
	ia.estadoActual = 'combat';
	avisar(defensor, atacante);
}
