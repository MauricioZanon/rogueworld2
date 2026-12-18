import { CUALIDADES } from '../../../entidades/cualidades';
import Definiciones from '../../../entidades/Definiciones';
import type { CategoriaDeLaEnciclopedia } from '../../../entidades/enciclopedia/conocimiento';
import type Entidad from '../../../entidades/Entidad';
import { Efectos } from '../../../entidades/efectos/Efectos';
import { comoSeTrata } from '../../../entidades/efectos/tratamientos';
import { sonEnemigosPorFaccion } from '../../../entidades/Facciones';
import { DatosPeligro } from '../../../datos/esquemas/componentes';
import { cumpleCondicion, puedePisar } from '../../../entidades/transitabilidad';
import { describirDefinicionDeItem, describirModificador, textoDelHechizoQueEnsena } from './describirItem';
import { COLORES_CONSOLA } from './MensajeConsola';

/**
 * Una entrada de la enciclopedia (ENCV-1 de `specs/archivo/ayuda-en-el-juego.md`): se arma con la definición, nunca con una instancia
 * (lo que depende del estado lo muestra el inventario). Las líneas son la `descripcion` de los datos, si tiene, y después lo
 * que se deduce de ellos para el `lector`.
 */
export type EntradaDeLaEnciclopedia = {
	nombre: string,
	simbolo: string,
	color: string,
	lineas: string[],
};

const SIMBOLO_DE_EFECTO = '*';

/** Lo que se deduce de los datos de una definición, según su categoría (los efectos no son definiciones). */
const DESCRIPCION_DE_LA_CATEGORIA: Record<Exclude<CategoriaDeLaEnciclopedia, 'efectos'>, (definicion: Entidad, lector: Entidad | null) => string[]> = {
	criaturas: (definicion, lector) => describirCriatura(definicion, lector),
	items: (definicion, lector) => describirDefinicionDeItem(definicion, lector),
	lugares: (definicion, lector) => describirLugar(definicion, lector),
};

export function entradaDeLaEnciclopedia(categoria: CategoriaDeLaEnciclopedia, id: string, lector: Entidad | null): EntradaDeLaEnciclopedia {
	if (categoria === 'efectos') return entradaDeEfecto(id);
	const definicion = Definiciones.obtener(id);
	const deducido = DESCRIPCION_DE_LA_CATEGORIA[categoria](definicion, lector);
	return {
		nombre: definicion.nombreComp.nombre,
		simbolo: definicion.renderComp.simbolo,
		color: definicion.renderComp.colorSimbolo,
		lineas: [...(definicion.descripcion ? [definicion.descripcion] : []), ...deducido],
	};
}

/** El nombre de la entrada, para ordenarlas y filtrarlas sin armar las líneas. */
export function nombreDeLaEntrada(categoria: CategoriaDeLaEnciclopedia, id: string): string {
	return categoria === 'efectos' ? Efectos.obtener(id).nombre : Definiciones.obtener(id).nombreComp.nombre;
}

/** Su actitud con el lector, si huye y lo que se puede hacer con ella. */
function describirCriatura(criatura: Entidad, lector: Entidad | null): string[] {
	const lineas: string[] = [];
	if (lector) lineas.push(sonEnemigosPorFaccion(criatura, lector) ? 'Hostile.' : 'Not hostile.');
	if (criatura.aiComp?.distanciaDeHuida) lineas.push('Shy: runs away when you get close.');
	if (criatura.saludos) lineas.push('You can talk to them.');
	if (criatura.comercio) lineas.push('A merchant: trades items for coins.');
	if (criatura.maestro) lineas.push('A teacher: teaches skills and recipes for coins.');
	if (criatura.montura) lineas.push('You can ride it.');
	return lineas;
}

function entradaDeEfecto(id: string): EntradaDeLaEnciclopedia {
	const efecto = Efectos.obtener(id);
	const lineas = [efecto.descripcion, ...(efecto.modificadores ?? []).map(describirModificador)];
	const tratamiento = comoSeTrata(id);
	if (tratamiento) lineas.push(tratamiento);
	if (efecto.alVencer) lineas.push(`If left alone, it becomes ${ Efectos.obtener(efecto.alVencer).nombre }.`);
	if (efecto.perjudicial) lineas.push('Harmful.');
	return {
		nombre: efecto.nombre,
		simbolo: SIMBOLO_DE_EFECTO,
		color: efecto.perjudicial ? COLORES_CONSOLA.malo : COLORES_CONSOLA.bueno,
		lineas,
	};
}

/**
 * Un terreno o una feature: si se pisa (y, si no, por qué: el `motivo` de su `paso`), lo que le pasa al lector si entra, qué
 * se recolecta, si arde, si guarda cosas y qué enseña.
 */
function describirLugar(lugar: Entidad, lector: Entidad | null): string[] {
	const lineas: string[] = [];
	const sePisa = !lugar.flags.has('INTRANSITABLE') || (!!lugar.paso && !!lector && puedePisar(lector, lugar));
	if (!sePisa) {
		lineas.push(lugar.paso?.motivo ?? 'You can\'t walk through it.');
	} else {
		if ((lugar.costoMovimiento ?? 1) > 1) lineas.push('Slow to cross.');
		// Los peligros que le tocan al lector (PELT-2 de `specs/archivo/transitabilidad-por-actor.md`): `You'll get soaked.`
		lineas.push(...peligrosDe(lugar).filter(({ salvo }) => !lector || !salvo?.some((condicion) => cumpleCondicion(lector, condicion)))
			.map(({ aviso }) => aviso));
	}
	if (lugar.flags.has('AGUA')) lineas.push('You can drink from it.');
	if (lugar.recoleccion) {
		const { herramienta, da } = lugar.recoleccion;
		const con = herramienta ? `with ${ CUALIDADES[herramienta.cualidad].herramienta }` : 'by hand';
		const items = da.map(({ id }) => {
			const { nombre, plural } = Definiciones.obtener(id).nombreComp;
			return plural ?? nombre;
		});
		lineas.push(items.length ? `Gather ${ con }: ${ items.join(', ') }.` : `Gather ${ con }.`);
	}
	if (lugar.desarmar) lineas.push('You can take it apart.');
	if (lugar.flags.has('QUEMA')) lineas.push('It burns whoever stands on it.');
	if (lugar.inflamable) lineas.push('It burns.');
	if (lugar.luzComp) lineas.push('It gives light.');
	if (lugar.calor) lineas.push('It gives warmth.');
	if (lugar.cama) lineas.push('A bed: you rest better sleeping on it.');
	if (lugar.contenedor) lineas.push(`A container: holds up to ${ lugar.contenedor.capacidad } kg.`);
	if (lugar.cerradura) lineas.push('Locked.');
	if (lugar.santuario) {
		lineas.push(`Meditate next to it to learn: ${ lugar.santuario.hechizos.map((id) => textoDelHechizoQueEnsena(id, lector)).join(', ') }.`);
	}
	return lineas;
}

function peligrosDe(lugar: Entidad): DatosPeligro[] {
	if (!lugar.peligro) return [];
	return Array.isArray(lugar.peligro) ? lugar.peligro : [lugar.peligro];
}
