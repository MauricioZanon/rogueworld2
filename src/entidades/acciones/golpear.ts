import Tile from '../../mapa/Tile';
import { avisar } from '../AI-states/aviso';
import { revelar } from '../AI-states/emboscada';
import { defenderse } from '../AI-states/manada';
import { duermeElNPC } from '../AI-states/rutina';
import { Eventos } from '../../utils/eventos/Eventos';
import type { TipoDeDaño } from '../../datos/esquemas/componentes';
import { descubrirRasgo } from '../enciclopedia/descubrirRasgo';
import { anotarDaño } from '../rasgos';
import type { ResultadoDeAtaque, TipoDeAtaque } from '../combate';
import { dañoEnParte, estaFracturada, lastimarParte, impide, parteDe, piezasQueCubren, resistenciaDeParte } from '../cuerpo';
import { salvarAlInvulnerable } from '../debug/interruptores';
import { gastar } from '../desgaste';
import { dolerle } from '../dolor';
import { traicionar } from '../domar';
import { Efectos } from '../efectos/Efectos';
import { IDS_EFECTOS } from '../efectos/RegistroDeEfectos';
import { estaRoto } from '../durabilidad';
import Entidad from '../Entidad';
import { itemEn, itemsEquipados } from '../equipo';
import { estadoPorDaño } from '../partes';
import { sonEnemigos } from '../Facciones';
import type Item from '../Item';
import { esGanado, jefeDe, representante, sonDelMismoGrupo } from '../registroDeSeguidores';
import { LEALTAD_POR_UN_GOLPE, cambiarLealtad, celebrar } from '../seguidores';
import { IDS_SKILLS } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';
import { cambiarReputacion, PERDIDA_POR_ATAQUE } from '../reputacion';
import { hacerRuidoLeve } from '../ruido';
import { PRACTICA_POR_TRAICION, RUIDO_DE_PELEA, descubrir } from '../sigilo';
import { GASTO_POR_ATAQUE, GASTO_POR_DISPARO, GASTO_POR_ESQUIVA, gastarStamina } from '../stamina';
import Mapa from '../../mapa/Mapa';
import Morir, { comoJefe } from './Morir';
import { ofensaDeAtacar } from './motivoParaNoAtacar';

/**
 * Cómo fue el ataque: el tipo, la skill que practica el atacante, a distancia, el proyectil, si fue a traición (el defensor
 * estaba desprevenido, SIGT-1 de `specs/archivo/39-sigilo.md`) y cómo lastima (`tipoDeDañoDe`; sin él, no fractura). `arma`, la que se
 * gasta si acierta: la de la mano (DUD-2 de `specs/archivo/54-desgaste-y-reparacion.md`); lo arrojado no se gasta.
 */
export type DatosDelGolpe = { tipo: TipoDeAtaque, skill: string, proyectil?: Item, aTraicion?: boolean, tipoDeDaño?: TipoDeDaño, arma?: Item };

/**
 * Aplica al actor del tile un ataque ya resuelto (`resolverAtaque`), sea un golpe, un disparo o un item arrojado: le
 * resta el daño, avisa con `ataque` y, si lo mató, lo saca del juego y avisa con `muerte`. Los dos practican (SKC-1 de
 * `specs/archivo/12-skills-y-practica.md`): el atacante, `skill` (acierte o no); el defensor, si sobrevive, la esquiva y la
 * skill de cada armadura puesta que tenga una. Un actor con IA que sobrevive a un ataque a distancia sabe de dónde vino
 * (DIS-9 de `specs/archivo/13-ataques-a-distancia.md`). Si sobrevive, recibe los efectos del golpe (las heridas, HERC-3 de
 * `specs/archivo/19-heridas-y-enfermedades.md`). Practicar no tira dados. `Morir` se importa directo y no por `Acciones`, que
 * importa a quienes usan esta función. Cada ataque del jugador hace un ruido leve (SIGR-2 de `specs/archivo/39-sigilo.md`). Un golpe a traición
 * (SIGT-3 y SIGT-4) se avisa con `aTraicion`, hace practicar `stealth` y, si sobrevive, el defensor descubre al atacante y lo va a
 * buscar (avisando a los suyos). Atacar y esquivar gastan stamina (STM-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). El
 * daño también queda en la parte en que pegó y duele (PCG-2 y DLR-2 de `specs/archivo/50-partes-del-cuerpo.md`): un golpe en un
 * cuerpo con partes solo mata si destruye una vital, aunque quede vida (PCG-3), y uno contundente puede fracturar las demás (`fracturar`). Las heridas de una parte se aplican en ella.
 */
export function golpear(atacante: Entidad, tile: Tile, resultado: ResultadoDeAtaque, { tipo, skill, proyectil, aTraicion, tipoDeDaño, arma }: DatosDelGolpe): void {
	const objetivo: Entidad = tile.actor;
	// Un aldeano dormido se despierta con el golpe (RUT-3): va a buscar a su atacante.
	const dormido = duermeElNPC(objetivo);
	ofenderYProvocar(atacante, objetivo);
	const { acerto, critico, daño, absorbido, efectos, parte, resistido, atraviesa } = resultado;
	gastarStamina(atacante, tipo === 'cuerpoACuerpo' ? GASTO_POR_ATAQUE + (itemEn(atacante, 'manoPrincipal')?.pesoUnitario ?? 0) : GASTO_POR_DISPARO);
	if (!acerto) gastarStamina(objetivo, GASTO_POR_ESQUIVA);
	const causa = lastimarParte(objetivo, parte, daño);
	const { salud } = objetivo.statsComp;
	// Destruida una vital, queda sin vida: así, para todo el código, está muerto. Si no, el golpe le deja al menos 1.
	salud.actual = causa ? 0 : Math.max(parte ? Math.min(1, salud.actual) : -Infinity, salud.actual - daño);
	salvarAlInvulnerable(objetivo);
	dolerle(objetivo, daño, parte);
	if (daño > 0) anotarDaño(objetivo, tipoDeDaño);
	// Lo que se aprende al ver el golpe (CRU-1 de `specs/archivo/61-criaturas.md`).
	if (resistido && tipoDeDaño) descubrirRasgo(objetivo, `resiste:${ tipoDeDaño }`, tile);
	if (atraviesa) descubrirRasgo(objetivo, 'soloLoDaña', tile);
	const mata = objetivo.statsComp.salud.actual <= 0;
	Eventos.emitir('ataque', {
		atacante, objetivo, tile, acerto, critico, daño, absorbido, mata, tipo, efectos: mata ? [] : efectos, ...(proyectil ? { proyectil } : {}),
		...(aTraicion ? { aTraicion: true as const } : {}), ...(parte ? { parte } : {}),
		...(arma ? { arma } : {}), ...(resistido ? { resistido } : {}), ...(atraviesa ? { atraviesa } : {}),
	});
	desgastar(atacante, objetivo, resultado, arma, aTraicion);
	Skills.practicar(atacante, skill);
	if (aTraicion) Skills.practicar(atacante, IDS_SKILLS.sigilo, PRACTICA_POR_TRAICION);
	if (atacante.posicion) hacerRuidoLeve(Mapa.obtenerTile(atacante.posicion), RUIDO_DE_PELEA, atacante);
	if (mata) {
		Morir(objetivo, tipoDeDaño);
		Eventos.emitir('muerte', { atacante, objetivo, tile, ...(causa ? { causa } : {}), ...comoJefe(objetivo) });
		// Vencieron juntos a un jefe (SEL-3 de `specs/archivo/66-seguidores.md`).
		if (objetivo.jefe) celebrar(atacante);
		return;
	}
	// Las heridas del golpe (HERC-3 de `specs/archivo/19-heridas-y-enfermedades.md`), que avisan con `efectoAplicado`.
	efectos.forEach((id) => Efectos.aplicar(objetivo, id, { parte }));
	if (parte && daño > 0 && tipoDeDaño === 'contundente') fracturar(objetivo, parte, critico);
	practicarDefensa(objetivo);
	if (aTraicion) descubrir(objetivo, atacante);
	if (tipo !== 'cuerpoACuerpo' || dormido || aTraicion) {
		buscarAlAtacante(objetivo, atacante);
	}
}

/**
 * Lo que gasta el ataque (DUD-2 de `specs/archivo/54-desgaste-y-reparacion.md`): si acierta, el arma y cada pieza que le restó daño; si lo esquivó, el escudo que
 * puede levantar (a un desprevenido se le erra: no esquivó).
 */
function desgastar(atacante: Entidad, objetivo: Entidad, { acerto, absorbido, parte }: ResultadoDeAtaque, arma?: Item, aTraicion?: boolean): void {
	if (acerto) {
		if (arma) gastar(arma, atacante);
		if (absorbido > 0) piezasQueCubren(objetivo, parte).forEach((pieza) => gastar(pieza, objetivo));
		return;
	}
	const escudo = itemEn(objetivo, 'manoSecundaria');
	if (escudo?.armaduraComp && !aTraicion && !impide(objetivo, 'escudo')) gastar(escudo, objetivo);
}

/**
 * Un golpe contundente en esa parte (PCE-3 de `specs/archivo/50-partes-del-cuerpo.md`): si no es vital y fue un crítico o la dejó malherida o peor, se
 * la fractura, sin tirar dados. Si estaba entablillada, se vuelve a romper: pierde la férula. Una ya fracturada queda como está.
 */
function fracturar(objetivo: Entidad, parte: string, critico: boolean): void {
	if (parteDe(objetivo, parte)?.vital || estaFracturada(objetivo, parte)) return;
	const estado = estadoPorDaño(dañoEnParte(objetivo, parte), resistenciaDeParte(objetivo, parte));
	if (!critico && estado !== 'malherida' && estado !== 'inutilizada') return;
	Efectos.activos(objetivo).filter((activo) => activo.parte === parte && Efectos.obtener(activo.id).inutiliza)
		.forEach(({ id }) => Efectos.quitar(objetivo, id, { parte }));
	Eventos.emitir('fractura', { actor: objetivo, parte });
	Efectos.aplicar(objetivo, IDS_EFECTOS.fractura, { parte });
}

/**
 * Lo que pasa antes de lastimar a alguien, con un golpe o con un hechizo (HEZ-6 de `specs/archivo/34-mana-y-hechizos.md`): atacar a un neutral
 * ofende a su facción (REP-4 de `specs/archivo/32-aldeas-npc-y-comercio.md`) y lo provoca. Al que acechaba con su manada, lo hace atacar
 * (IAM-2 de `specs/archivo/51-ia-tactica.md`), y un emboscador oculto, ataque o lo ataquen, queda a la vista (IAE-3).
 */
export function ofenderYProvocar(atacante: Entidad, objetivo: Entidad): void {
	const ofendida = ofensaDeAtacar(atacante, objetivo);
	// Lo que hace un seguidor lo paga su jefe, que se lo ordenó (SEO-5 de `specs/archivo/66-seguidores.md`).
	if (ofendida) cambiarReputacion(representante(atacante), ofendida, -PERDIDA_POR_ATAQUE);
	// Un golpe sin querer del jefe le cuesta lealtad (SEG-6, SEL-3); en 0, se va.
	if (jefeDe(objetivo) === atacante && !esGanado(objetivo)) cambiarLealtad(objetivo, LEALTAD_POR_UN_GOLPE);
	// El animal que confiaba en él deja de confiar (DOM-4 y DOM-8 de `specs/archivo/68-domar-y-criar.md`).
	traicionar(objetivo, atacante);
	provocar(objetivo, atacante);
	defenderse(objetivo);
	revelar(atacante, 'ataque');
	revelar(objetivo, 'daño');
}

/**
 * Quien ataca a alguien que no es su enemigo (un animal) lo provoca (CAZ-3 de `specs/archivo/18-fauna-y-caza.md`): el atacado lo
 * recuerda en `aiComp.agresores` y, desde ahí, son enemigos. El jugador no recuerda: decide solo.
 */
function provocar(atacado: Entidad, atacante: Entidad): void {
	const ia = atacado.aiComp;
	const id = (atacante as { idInstancia?: number }).idInstancia;
	if (!ia || atacado.flags.has('JUGADOR') || id === undefined || sonEnemigos(atacado, atacante) || sonDelMismoGrupo(atacado, atacante)) return;
	const jefe = representante(atacante) as { idInstancia?: number };
	ia.agresores = [...(ia.agresores ?? []), id, ...(jefe.idInstancia !== id ? [jefe.idInstancia] : [])];
}

/** Lo que practica quien recibe un ataque: la esquiva y la skill de cada armadura puesta que tenga una. */
function practicarDefensa(defensor: Entidad): void {
	Skills.practicar(defensor, IDS_SKILLS.esquiva);
	itemsEquipados(defensor)
		.map((item) => (estaRoto(item) ? undefined : item.armaduraComp?.skill))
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
	if (!ia || defensor.flags.has('JUGADOR') || !atacante.posicion || sonDelMismoGrupo(defensor, atacante)) return;
	ia.ultimaPosicionVista = { ...atacante.posicion };
	if (ia.estadoActual === 'combat' || ia.estadoActual === 'flee') return;
	ia.busqueda = undefined;
	ia.estadoActual = 'combat';
	avisar(defensor, atacante);
}
