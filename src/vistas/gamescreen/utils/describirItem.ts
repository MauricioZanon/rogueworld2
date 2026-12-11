import { DatosLuzItem, DatosModificador, DatosUso } from '../../../datos/esquemas/componentes';
import { conoceReceta } from '../../../entidades/crafteo/conocimiento';
import { loQueHaceLaReceta } from '../../../entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../../entidades/crafteo/RegistroDeRecetas';
import { CUALIDADES, Cualidad } from '../../../entidades/cualidades';
import Definiciones from '../../../entidades/Definiciones';
import type Entidad from '../../../entidades/Entidad';
import { Efectos } from '../../../entidades/efectos/Efectos';
import Item from '../../../entidades/Item';
import { duracionDeLectura } from '../../../entidades/lectura';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { useStore } from '../../../store/store';
import { duracionLegible } from './describirActividad';
import { tiempoRestante } from './describirEfecto';
import { RANURAS_EN_FRASE, textoDelRango } from './describirEquipo';
import { NOMBRES_DE_STATS } from './describirStat';

const MS_POR_SEGUNDO = 1000;
const MS_POR_MINUTO = 60 * MS_POR_SEGUNDO;
const MS_POR_DIA = 24 * 60 * MS_POR_MINUTO;

/**
 * Lo que es el item y lo que hace, en lenguaje simple y una frase por línea (spec `specs/archivo/usar-items.md`, USOI-4): lo que
 * hace al usarse (`Cura 20 de vida.`, `Quita: envenenado.`, `Te deja saciado 2 min: ...`), si es un arma o se lleva
 * puesto, los modificadores que da, la habilidad con que se usa y el peso. El inventario lo muestra al resaltar el item: es su "examinar".
 * Si se lee, qué enseña, marcando lo que el `lector` (por defecto, el jugador) ya sabe (API-3 de `specs/archivo/aprender-recetas.md`).
 */
export function describirItem(item: Item, lector: Entidad | null = useStore.getState().player): string[] {
	const lineas: string[] = [];
	if (item.usoComp) {
		lineas.push(...describirUso(item.usoComp));
	}
	if (item.lecturaComp) {
		lineas.push(...describirLectura(item, lector));
	}
	if (item.armaComp) {
		const manos = item.armaComp.dosManos ? 'Two-handed' : 'One-handed';
		lineas.push(`${ manos } weapon: damage ${ textoDelRango(item.armaComp.daño) }.`);
		const { disparo } = item.armaComp;
		if (disparo) {
			lineas.push(`Ranged: damage ${ textoDelRango(disparo.daño) }, range ${ disparo.alcance }, shoots ${ nombresDeMunicion(disparo.municion) }.`);
		}
		lineas.push(...(item.armaComp.modificadores ?? []).map(describirModificador));
	}
	if (item.armaduraComp) {
		lineas.push(`Worn on ${ RANURAS_EN_FRASE[item.armaduraComp.ranura] }.`);
		if (item.armaduraComp.armadura) {
			lineas.push(`Armor +${ item.armaduraComp.armadura }.`);
		}
		lineas.push(...(item.armaduraComp.modificadores ?? []).map(describirModificador));
	}
	if (item.luzComp) {
		lineas.push(...describirLuz(item));
	}
	if (item.flags.has('ENCENDEDOR')) {
		lineas.push('Lights torches, lanterns and fires.');
	}
	if (item.arrojadizoComp) {
		lineas.push(`Thrown: damage ${ textoDelRango(item.arrojadizoComp.daño) }.`);
	}
	const skill = item.armaComp?.skill ?? item.armaduraComp?.skill;
	if (skill) {
		lineas.push(`Skill: ${ RegistroDeSkills.obtener(skill).nombre }.`);
	}
	if (item.cualidades) {
		lineas.push(describirCualidades(item));
	}
	const frescura = describirFrescura(item);
	if (frescura) lineas.push(frescura);
	lineas.push(describirPeso(item));
	return lineas;
}

/**
 * Qué enseña al leerlo (API-3), marcando lo que el lector ya sabe (`Teaches: arrows (known), short bow.`), si pide saber
 * leer y cuánto tarda (con el `aprendizaje` del lector).
 */
function describirLectura(item: Item, lector: Entidad | null): string[] {
	const { recetas, soloDibujos, tiempo } = item.lecturaComp;
	const ensena = recetas.map((id) => {
		const receta = RegistroDeRecetas.obtener(id);
		return `${ loQueHaceLaReceta(receta) }${ lector && conoceReceta(lector, receta) ? ' (known)' : '' }`;
	});
	const duracion = lector?.statsComp ? duracionDeLectura(lector, item) : tiempo * MS_POR_SEGUNDO;
	return [
		`Teaches: ${ ensena.join(', ') }.`,
		soloDibujos ? 'Only pictures: anyone can follow it.' : 'You need to know how to read it.',
		`Reading it takes ${ duracionLegible(duracion) }.`,
	];
}

/**
 * Para qué sirve como herramienta (RECI-5 de `specs/archivo/herramientas-y-recoleccion.md`), con el verbo y el nivel de cada
 * cualidad, de mayor a menor nivel: `Tool: chop 2, cut 1.`.
 */
function describirCualidades(item: Item): string {
	const cualidades = Object.entries(item.cualidades) as [Cualidad, number][];
	const ordenadas = cualidades.sort(([, a], [, b]) => b - a);
	return `Tool: ${ ordenadas.map(([cualidad, nivel]) => `${ CUALIDADES[cualidad].verbo } ${ nivel }`).join(', ') }.`;
}

/**
 * Lo que ilumina y cuánto dura (LUZI-5 de `specs/archivo/luz-y-fuego.md`): `Light: radius 5, lasts 1 h.`, el combustible que
 * le queda si se usó, con qué se recarga y si prende fuego.
 */
function describirLuz(item: Item): string[] {
	const luz = item.luzComp as DatosLuzItem;
	const lineas = [`Light: radius ${ luz.radio }, lasts ${ tiempoRestante(luz.duracion * MS_POR_SEGUNDO) }.`];
	if (item.restante <= 0) {
		lineas.push('It has no fuel left.');
	} else if (item.restante < item.combustibleMaximo) {
		lineas.push(`Fuel left: ${ tiempoRestante(item.restante) }.`);
	}
	if (luz.recarga) {
		lineas.push(`Refill with ${ nombresDeMunicion([luz.recarga]) }.`);
	}
	if (luz.prendeFuego) {
		lineas.push('While lit, it can set things on fire.');
	}
	return lineas;
}

/** `arrows`, `arrows or stones`: el plural de cada munición (o de cualquier item). */
function nombresDeMunicion(ids: readonly string[]): string {
	return ids.map((id) => {
		const { nombre, plural } = Definiciones.obtener(id).nombreComp;
		return plural ?? nombre;
	}).join(' or ');
}

function describirUso(uso: DatosUso): string[] {
	const lineas: string[] = [];
	if (uso.curacion) {
		lineas.push(`Heals ${ uso.curacion } health.`);
	}
	if (uso.quitaEfectos?.length) {
		lineas.push(`Removes: ${ uso.quitaEfectos.map((id) => Efectos.obtener(id).nombre).join(', ') }.`);
	}
	(uso.efectos ?? []).forEach((id) => {
		const { nombre, descripcion, duracion } = Efectos.obtener(id);
		const tiempo = tiempoRestante(duracion === undefined ? undefined : duracion * MS_POR_SEGUNDO);
		lineas.push(`Effect: ${ nombre }${ tiempo ? ` (${ tiempo })` : '' }: ${ descripcion }`);
	});
	// Lo que alivia y cuánto tarda (NECI-4 de `specs/archivo/necesidades.md`): `Satisfies about 5 h of hunger.`, `Takes 1 min to eat.`
	Object.entries(uso.alivia ?? {}).forEach(([id, minutos]) => {
		lineas.push(`Satisfies about ${ tiempoRestante(minutos * MS_POR_MINUTO) } of ${ Necesidades.obtener(id).nombre }.`);
	});
	if (uso.tiempo !== undefined) {
		lineas.push(`Takes ${ tiempoRestante(uso.tiempo * MS_POR_SEGUNDO) } to ${ uso.verbo === 'beber' ? 'drink' : 'eat' }.`);
	}
	return lineas;
}

/**
 * Cuánto le falta para pudrirse (HERI-5 de `specs/archivo/heridas-y-enfermedades.md`): `It will go bad in about 3 days.`, `It's rotten:
 * eating it will make you sick.`; nada si no es perecedero.
 */
function describirFrescura(item: Item): string | undefined {
	const restante = item.restanteParaPudrirse;
	if (restante === undefined) return undefined;
	if (item.podrido) return 'It\'s rotten: eating it will make you sick.';
	const dias = Math.round(restante / MS_POR_DIA);
	return `It will go bad in about ${ dias >= 2 ? `${ dias } days` : tiempoRestante(restante) }.`;
}

/** `Esquiva -1.`, `Fuerza +2.`, `Velocidad ×1.5.` */
function describirModificador({ stat, tipo, valor }: DatosModificador): string {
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
