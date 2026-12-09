import { DatosModificador, DatosUso } from '../../../datos/esquemas/componentes';
import { Efectos } from '../../../entidades/efectos/Efectos';
import Item from '../../../entidades/Item';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { tiempoRestante } from './describirEfecto';
import { RANURAS_EN_FRASE, textoDelRango } from './describirEquipo';
import { NOMBRES_DE_STATS } from './describirStat';

const MS_POR_SEGUNDO = 1000;

/**
 * Lo que es el item y lo que hace, en lenguaje simple y una frase por línea (spec `specs/archivo/usar-items.md`, USOI-4): lo que
 * hace al usarse (`Cura 20 de vida.`, `Quita: envenenado.`, `Te deja saciado 2 min: ...`), si es un arma o se lleva
 * puesto, los modificadores que da, la habilidad con que se usa y el peso. El inventario lo muestra al resaltar el item: es su "examinar".
 */
export function describirItem(item: Item): string[] {
	const lineas: string[] = [];
	if (item.usoComp) {
		lineas.push(...describirUso(item.usoComp));
	}
	if (item.armaComp) {
		const manos = item.armaComp.dosManos ? 'a dos manos' : 'de una mano';
		lineas.push(`Arma ${ manos }: daño ${ textoDelRango(item.armaComp.daño) }.`);
		lineas.push(...(item.armaComp.modificadores ?? []).map(describirModificador));
	}
	if (item.armaduraComp) {
		lineas.push(`Se lleva en ${ RANURAS_EN_FRASE[item.armaduraComp.ranura] }.`);
		if (item.armaduraComp.armadura) {
			lineas.push(`Armadura +${ item.armaduraComp.armadura }.`);
		}
		lineas.push(...(item.armaduraComp.modificadores ?? []).map(describirModificador));
	}
	const skill = item.armaComp?.skill ?? item.armaduraComp?.skill;
	if (skill) {
		lineas.push(`Habilidad: ${ RegistroDeSkills.obtener(skill).nombre }.`);
	}
	lineas.push(describirPeso(item));
	return lineas;
}

function describirUso(uso: DatosUso): string[] {
	const lineas: string[] = [];
	if (uso.curacion) {
		lineas.push(`Cura ${ uso.curacion } de vida.`);
	}
	if (uso.quitaEfectos?.length) {
		lineas.push(`Quita: ${ uso.quitaEfectos.map((id) => Efectos.obtener(id).nombre).join(', ') }.`);
	}
	(uso.efectos ?? []).forEach((id) => {
		const { nombre, descripcion, duracion } = Efectos.obtener(id);
		const tiempo = tiempoRestante(duracion === undefined ? undefined : duracion * MS_POR_SEGUNDO);
		lineas.push(`Te deja ${ nombre }${ tiempo ? ` ${ tiempo }` : '' }: ${ descripcion }`);
	});
	return lineas;
}

/** `Esquiva -1.`, `Fuerza +2.`, `Velocidad ×1.5.` */
function describirModificador({ stat, tipo, valor }: DatosModificador): string {
	const texto = tipo === 'multiplicador' ? `×${ valor }` : `${ valor > 0 ? '+' : '' }${ valor }`;
	return `${ NOMBRES_DE_STATS[stat] } ${ texto }.`;
}

/** `Pesa 0.3 kg.`, o en una pila de más de uno `Pesa 0.02 kg cada uno (0.4 kg en total).` */
function describirPeso(item: Item): string {
	if (item.cantidad === 1) return `Pesa ${ redondear(item.pesoUnitario) } kg.`;
	return `Pesa ${ redondear(item.pesoUnitario) } kg cada uno (${ redondear(item.peso) } kg en total).`;
}

/** Con dos decimales como máximo: las sumas y productos de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 100) / 100;
}
