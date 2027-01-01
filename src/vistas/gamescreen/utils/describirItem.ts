import { DatosCualidades, DatosLuzItem, DatosModificador, DatosUso } from '../../../datos/esquemas/componentes';
import { DatosHechizo } from '../../../datos/esquemas/hechizos';
import { esMoneda, valorDe } from '../../../entidades/comercio';
import { conoceReceta } from '../../../entidades/crafteo/conocimiento';
import { loQueHaceLaReceta } from '../../../entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../../entidades/crafteo/RegistroDeRecetas';
import { CUALIDADES, Cualidad } from '../../../entidades/cualidades';
import { conArticulo } from '../../../entidades/herramientas';
import Definiciones from '../../../entidades/Definiciones';
import { partesQueCubre } from '../../../entidades/cuerpo';
import type Entidad from '../../../entidades/Entidad';
import { GASTO_POR_ESTORBO, STATS_POR_ESTORBO } from '../../../entidades/estorbo';
import { Efectos } from '../../../entidades/efectos/Efectos';
import Item from '../../../entidades/Item';
import { duracionDeLectura, ensenaLaSkill, tiempoDeEstudio } from '../../../entidades/lectura';
import { conoceHechizo, motivoPorElNivel } from '../../../entidades/magia/conocimiento';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { RegistroDeHechizos } from '../../../entidades/magia/RegistroDeHechizos';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { Skills } from '../../../entidades/skills/Skills';
import type { Stat } from '../../../entidades/stats/stats';
import { useStore } from '../../../store/store';
import { duracionLegible } from './describirActividad';
import { describirParaPescar, dondeSePesca } from './describirPesca';
import { describirDurabilidad } from './describirDesgaste';
import { describirHechizo, nombreDeLaEscuela } from './describirHechizo';
import { nombresDePartes } from './describirCuerpo';
import { describirSemilla } from './describirCultivo';
import { tiempoRestante } from './describirEfecto';
import { RANURAS_EN_FRASE, textoDelRango } from './describirEquipo';
import { NOMBRES_DE_STATS } from './describirStat';

const MS_POR_SEGUNDO = 1000;
const MS_POR_MINUTO = 60 * MS_POR_SEGUNDO;
const MS_POR_DIA = 24 * 60 * MS_POR_MINUTO;

/**
 * Lo que es el item y lo que hace, en lenguaje simple y una frase por línea (spec `specs/archivo/11-usar-items.md`, USOI-4): lo que
 * hace al usarse (`Cura 20 de vida.`, `Quita: envenenado.`, `Te deja saciado 2 min: ...`), si es un arma o se lleva
 * puesto, los modificadores que da, la habilidad con que se usa y el peso. El inventario lo muestra al resaltar el item: es su "examinar".
 * Si se lee, qué enseña, marcando lo que el `lector` (por defecto, el jugador) ya sabe (API-3 de `specs/archivo/22-aprender-recetas.md`).
 * Es lo de su definición (`describirDefinicionDeItem`) más lo propio de la instancia: la cantidad, la carga de una luz, lo
 * gastado que está, la frescura y lo que vale.
 */
export function describirItem(item: Item, lector: Entidad | null = useStore.getState().player): string[] {
	return lineasDelItem(item.definicion, lector, item);
}

/**
 * Lo que dice la definición del item, sin nada que dependa del estado de una instancia (ENCV-1 de
 * `specs/archivo/25-ayuda-en-el-juego.md`, para la enciclopedia): lo que hace, si es arma o armadura, los modificadores, la skill, el
 * peso de una unidad y qué enseña si se lee.
 */
export function describirDefinicionDeItem(definicion: Entidad, lector: Entidad | null = useStore.getState().player): string[] {
	return lineasDelItem(definicion, lector);
}

/** Las líneas de la definición del item y, si se da la `instancia`, las de su estado. */
function lineasDelItem(item: Entidad, lector: Entidad | null, instancia?: Item): string[] {
	const lineas: string[] = [];
	if (item.usoComp) {
		lineas.push(...describirUso(item.usoComp));
	}
	if (item.semillaComp) {
		lineas.push(describirSemilla(item));
	}
	if (item.lecturaComp) {
		lineas.push(...describirLectura(item, lector));
	}
	if (item.pergaminoComp) {
		// HEZI-5 de `specs/archivo/34-mana-y-hechizos.md`.
		const hechizo = RegistroDeHechizos.obtener(item.pergaminoComp.hechizo);
		lineas.push(`Spell scroll: ${ hechizo.nombre } (${ nombreDeLaEscuela(hechizo) }).`);
		const conocido = !!lector && conoceHechizo(lector, hechizo.id);
		lineas.push(...describirHechizo(lector, hechizo, { sinEscuela: true, pergamino: !conocido }));
		lineas.push(textoDelEstudio(item, hechizo, lector, conocido));
	}
	if (item.armaComp) {
		const manos = item.armaComp.dosManos ? 'Two-handed' : 'One-handed';
		lineas.push(`${ manos } weapon: damage ${ textoDelRango(item.armaComp.daño) }.`);
		const { disparo } = item.armaComp;
		if (disparo) {
			lineas.push(`Ranged: damage ${ textoDelRango(disparo.daño) }, range ${ disparo.alcance }, shoots ${ enPlural(disparo.municion[0]) }.`);
		}
		// MATI-1 de `specs/archivo/60-materiales-y-equipo.md`, y la plata y la munición más abajo.
		if (item.armaComp.recarga) lineas.push('Slow to reload.');
		lineas.push(...(item.armaComp.modificadores ?? []).map(describirModificador));
		lineas.push(...describirConcede(item.armaComp.concede));
	}
	if (item.armaduraComp) {
		lineas.push(`Worn on ${ RANURAS_EN_FRASE[item.armaduraComp.ranura] }.`);
		if (item.armaduraComp.armadura) {
			lineas.push(`Armor +${ item.armaduraComp.armadura }.`);
			// PCA-3 de `specs/archivo/50-partes-del-cuerpo.md`.
			const cubre = nombresDePartes(partesQueCubre(item));
			if (cubre) lineas.push(`Covers: ${ cubre }.`);
		}
		// CLII-3 de `specs/archivo/31-clima-y-temperatura.md`.
		if (item.armaduraComp.abrigo) {
			const abrigo = item.armaduraComp.abrigo;
			lineas.push(`Warmth ${ abrigo > 0 ? '+' : '' }${ abrigo }.`);
		}
		// ESB-4 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`.
		const { estorbo } = item.armaduraComp;
		if (estorbo) {
			lineas.push(`Bulk ${ estorbo }: ${ describirEstorbo(estorbo) }`);
		}
		lineas.push(...(item.armaduraComp.modificadores ?? []).map(describirModificador));
		// SIGC-1 de `specs/archivo/39-sigilo.md`: una armadura que baja el sigilo.
		if (estorbo || item.armaduraComp.modificadores?.some(({ stat, valor }) => stat === 'sigilo' && valor < 0)) {
			lineas.push('Noisy: easier to notice.');
		}
		lineas.push(...describirConcede(item.armaduraComp.concede));
	}
	if (item.luzComp) {
		lineas.push(...describirLuz(item.luzComp as DatosLuzItem, instancia));
	}
	if (item.flags.has('ENCENDEDOR')) {
		lineas.push('Lights torches, lanterns and fires.');
	}
	if (item.arrojadizoComp) {
		lineas.push(`Thrown: damage ${ textoDelRango(item.arrojadizoComp.daño) }.`);
	}
	if (item.municionComp) {
		lineas.push(`Ammunition: damage +${ item.municionComp.daño }.`);
	}
	lineas.push(...describirParaPescar(item));
	if (item.flags.has('PLATA')) {
		lineas.push('Silver: deals more damage to the undead.');
	}
	const skill = item.armaComp?.skill ?? item.armaduraComp?.skill;
	if (skill) {
		lineas.push(`Skill: ${ RegistroDeSkills.obtener(skill).nombre }.`);
	}
	if (item.cualidades) {
		lineas.push(describirCualidades(item.cualidades));
	}
	if (!instancia) {
		lineas.push(...dondeSePesca(item.id));
		if (item.perecedero !== undefined) lineas.push(`Perishable: keeps about ${ textoDeDias(item.perecedero * MS_POR_SEGUNDO) }, longer somewhere cold.`);
		if (item.durabilidad !== undefined) lineas.push(`Durability ${ item.durabilidad }.`);
		lineas.push(`Weighs ${ redondear(item.peso ?? 0) } kg.`);
		return lineas;
	}
	const durabilidad = describirDurabilidad(instancia);
	if (durabilidad) lineas.push(durabilidad);
	const frescura = describirFrescura(instancia);
	if (frescura) lineas.push(frescura);
	lineas.push(describirPeso(instancia));
	// Lo que vale (ALDI-6 de `specs/archivo/32-aldeas-npc-y-comercio.md`): por unidad; lo podrido no vale nada.
	const valor = valorDe(instancia);
	if (valor > 0 && !esMoneda(instancia)) lineas.push(`Value: ${ valor } ${ valor === 1 ? 'coin' : 'coins' }${ instancia.cantidad > 1 ? ' each' : '' }.`);
	return lineas;
}

/**
 * Qué enseña al leerlo (API-3), marcando lo que el lector ya sabe (`Teaches: arrows (known), short bow.`), si pide saber
 * leer y cuánto tarda (con el `aprendizaje` del lector).
 */
function describirLectura(item: Entidad, lector: Entidad | null): string[] {
	const { recetas, hechizos, soloDibujos, tiempo } = item.lecturaComp;
	const ensena = (recetas ?? []).map((id) => {
		const receta = RegistroDeRecetas.obtener(id);
		return `${ loQueHaceLaReceta(receta) }${ lector && conoceReceta(lector, receta) ? ' (known)' : '' }`;
	});
	const duracion = lector?.statsComp ? duracionDeLectura(lector, item) : tiempo * MS_POR_SEGUNDO;
	return [
		...describirSkillQueEnsena(item, lector),
		...(ensena.length ? [`Teaches: ${ ensena.join(', ') }.`] : []),
		...(hechizos?.length ? [`Teaches spells: ${ hechizos.map((id) => textoDelHechizoQueEnsena(id, lector)).join(', ') }.`] : []),
		soloDibujos ? 'Only pictures: anyone can follow it.' : 'You need to know how to read it.',
		`Reading it takes ${ duracionLegible(duracion) }.`,
	];
}

/**
 * La skill que enseña un manual (MATI-1 de `specs/archivo/60-materiales-y-equipo.md`), hasta dónde y en cuál está el lector: `Teaches smithing up to level 5.
 * You're at 3.`
 */
function describirSkillQueEnsena(item: Entidad, lector: Entidad | null): string[] {
	const { skill } = item.lecturaComp;
	if (!skill) return [];
	const ensena = `Teaches ${ RegistroDeSkills.obtener(skill.id).nombre } up to level ${ skill.hasta }.`;
	if (!lector) return [ensena];
	const nivel = `You're at ${ Skills.nivel(lector, skill.id) }`;
	return [`${ ensena } ${ nivel }${ ensenaLaSkill(lector, item) ? '.' : ': you\'ve learned all it can teach you.' }`];
}

/**
 * Un hechizo que enseña un grimorio (APHI-3 de `specs/archivo/35-aprender-hechizos.md`), marcando si el lector lo conoce o le falta el nivel para
 * aprenderlo: `light (known)`, `frost blast (needs elements 1)`.
 */
export function textoDelHechizoQueEnsena(id: string, lector: Entidad | null): string {
	const hechizo = RegistroDeHechizos.obtener(id);
	if (lector && conoceHechizo(lector, id)) return `${ hechizo.nombre } (known)`;
	if (lector && motivoPorElNivel(lector, hechizo)) return `${ hechizo.nombre } (needs ${ nombreDeLaEscuela(hechizo) } ${ hechizo.nivel })`;
	return hechizo.nombre;
}

/**
 * Lo que da estudiar el pergamino (APHI-3): `Study it to learn the spell for good: it takes 25 min and the scroll crumbles.`, o que ya
 * lo conoce, o el nivel que le falta.
 */
function textoDelEstudio(item: Entidad, hechizo: DatosHechizo, lector: Entidad | null, conocido: boolean): string {
	if (conocido) return 'You know this spell: casting it from memory keeps the scroll.';
	const falta = lector ? motivoPorElNivel(lector, hechizo) : undefined;
	if (falta) return `Studying it could teach you the spell, but ${ falta.charAt(0).toLowerCase() }${ falta.slice(1) }`;
	const duracion = lector?.statsComp ? duracionDeLectura(lector, item) : tiempoDeEstudio(hechizo) * MS_POR_SEGUNDO;
	return `Study it to learn the spell for good: it takes ${ duracionLegible(duracion) } and the scroll crumbles.`;
}

/** Lo que le cuesta al que la lleva puesta: `-4 dodge, -8 stealth, -8 spellcasting, and everything that tires you costs 20 % more stamina.` */
function describirEstorbo(estorbo: number): string {
	const stats = (Object.entries(STATS_POR_ESTORBO) as [Stat, number][]).map(([stat, porPunto]) => `${ porPunto * estorbo } ${ NOMBRES_DE_STATS[stat].toLowerCase() }`);
	return `${ stats.join(', ') }, and everything that tires you costs ${ Math.round(GASTO_POR_ESTORBO * estorbo * 100) } % more stamina.`;
}

/**
 * Para qué sirve como herramienta (RECI-5 de `specs/archivo/17-herramientas-y-recoleccion.md`), con el verbo y el nivel de cada
 * cualidad, de mayor a menor nivel: `Tool: chop 2, cut 1.`.
 */
function describirCualidades(datos: DatosCualidades): string {
	const cualidades = Object.entries(datos) as [Cualidad, number][];
	const ordenadas = cualidades.sort(([, a], [, b]) => b - a);
	return `Tool: ${ ordenadas.map(([cualidad, nivel]) => `${ CUALIDADES[cualidad].verbo } ${ nivel }`).join(', ') }.`;
}

/**
 * Lo que ilumina y cuánto dura (LUZI-5 de `specs/archivo/16-luz-y-fuego.md`): `Light: radius 5, lasts 1 h.`, el combustible que
 * le queda a la `instancia` si se usó, con qué se recarga y si prende fuego.
 */
function describirLuz(luz: DatosLuzItem, instancia?: Item): string[] {
	const lineas = [`Light: radius ${ luz.radio }, lasts ${ tiempoRestante(luz.duracion * MS_POR_SEGUNDO) }.`];
	if (instancia && instancia.restante <= 0) {
		lineas.push('It has no fuel left.');
	} else if (instancia && instancia.restante < instancia.combustibleMaximo) {
		lineas.push(`Fuel left: ${ tiempoRestante(instancia.restante) }.`);
	}
	if (luz.recarga) {
		lineas.push(`Refill with ${ enPlural(luz.recarga) }.`);
	}
	if (luz.prendeFuego) {
		lineas.push('While lit, it can set things on fire.');
	}
	return lineas;
}

/** `arrows`: el plural de una munición (de un arma, la primera: las demás son mejores, del mismo tipo) o de cualquier item. */
function enPlural(id: string): string {
	const { nombre, plural } = Definiciones.obtener(id).nombreComp;
	return plural ?? nombre;
}

/** Lo que concede mientras está puesto (MAGU-2 de `specs/archivo/38-contenido-magico.md`): `While worn: water breathing.`. */
function describirConcede(ids: readonly string[] | undefined): string[] {
	return ids?.length ? [`While worn: ${ ids.map((id) => Efectos.obtener(id).nombre).join(', ') }.`] : [];
}

function describirUso(uso: DatosUso): string[] {
	const lineas: string[] = [];
	if (uso.curacion) {
		lineas.push(`Heals ${ uso.curacion } health.`);
	}
	// MAGU-2 de `specs/archivo/38-contenido-magico.md`.
	if (uso.mana) {
		lineas.push(`Restores ${ uso.mana } mana.`);
	}
	if (uso.quitaEfectos?.length) {
		lineas.push(`Removes: ${ uso.quitaEfectos.map((id) => Efectos.obtener(id).nombre).join(', ') }.`);
	}
	// La férula (PCE-4 de `specs/archivo/50-partes-del-cuerpo.md`).
	if (uso.convierte) {
		const { nombre, descripcion, duracion } = Efectos.obtener(uso.convierte.a);
		const tiempo = tiempoRestante(duracion === undefined ? undefined : duracion * MS_POR_SEGUNDO);
		lineas.push(`Turns ${ Efectos.obtener(uso.convierte.de).nombre } into ${ nombre }${ tiempo ? ` (${ tiempo })` : '' }: ${ descripcion }`);
	}
	(uso.efectos ?? []).forEach((id) => {
		const { nombre, descripcion, duracion } = Efectos.obtener(id);
		const tiempo = tiempoRestante(duracion === undefined ? undefined : duracion * MS_POR_SEGUNDO);
		lineas.push(`Effect: ${ nombre }${ tiempo ? ` (${ tiempo })` : '' }: ${ descripcion }`);
	});
	// Lo que alivia y cuánto tarda (NECI-4 de `specs/archivo/15-necesidades.md`): `Satisfies about 5 h of hunger.`, `Takes 1 min to eat.`
	Object.entries(uso.alivia ?? {}).forEach(([id, minutos]) => {
		lineas.push(`Satisfies about ${ tiempoRestante(minutos * MS_POR_MINUTO) } of ${ Necesidades.obtener(id).nombre }.`);
	});
	if (uso.tiempo !== undefined) {
		lineas.push(`Takes ${ tiempoRestante(uso.tiempo * MS_POR_SEGUNDO) } to ${ uso.verbo === 'beber' ? 'drink' : 'eat' }.`);
	}
	// HRV-3 de `specs/archivo/55-agricultura-y-conservacion.md`.
	if (uso.aguaSucia) lineas.push('It might make you sick: boil it first.');
	if (uso.deja) lineas.push(`Leaves ${ conArticulo(Definiciones.obtener(uso.deja).nombreComp.nombre) }.`);
	return lineas;
}

/**
 * Cuánto le falta para pudrirse al ritmo de ahora, donde está (HERI-5 de `specs/archivo/19-heridas-y-enfermedades.md`, AGRU-1 de
 * `specs/archivo/55-agricultura-y-conservacion.md`): `Fresh for about 3 days here. Keeps longer somewhere cold.`, `Frozen: it won't spoil, but it
 * has to thaw before you can eat it.`, `It's rotten: eating it will make you sick.`; nada si no es perecedero.
 */
function describirFrescura(item: Item): string | undefined {
	const restante = item.restanteParaPudrirse;
	if (restante === undefined) return undefined;
	if (item.podrido) return 'It\'s rotten: eating it will make you sick.';
	if (item.congelado) return 'Frozen: it won\'t spoil, but it has to thaw before you can use it.';
	if (restante === Infinity) return 'It won\'t spoil here.';
	return `Fresh for about ${ textoDeDias(restante) } here. Keeps longer somewhere cold.`;
}

/** `3 days` o, si es menos de dos días, `20 h`. */
function textoDeDias(milisegundos: number): string {
	const dias = Math.round(milisegundos / MS_POR_DIA);
	return dias >= 2 ? `${ dias } days` : tiempoRestante(milisegundos);
}

/** `Esquiva -1.`, `Fuerza +2.`, `Velocidad ×1.5.` */
export function describirModificador({ stat, tipo, valor }: DatosModificador): string {
	const texto = tipo === 'multiplicador' ? `×${ valor }` : `${ valor > 0 ? '+' : '' }${ valor }`;
	return `${ NOMBRES_DE_STATS[stat] } ${ texto }.`;
}

/** `Pesa 0.3 kg.`, o en una pila de más de uno `Pesa 0.02 kg cada uno (0.4 kg en total).` */
function describirPeso(item: Item): string {
	if (item.cantidad === 1) return `Weighs ${ redondear(item.pesoUnitario) } kg.`;
	return `Weighs ${ redondear(item.pesoUnitario) } kg each (${ redondear(item.peso) } kg in total).`;
}

/** Con dos decimales como máximo: las sumas y productos de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 100) / 100;
}
