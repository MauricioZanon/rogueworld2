import { CUALIDADES } from '../../../entidades/cualidades';
import Definiciones from '../../../entidades/Definiciones';
import { rasgosDescubiertosDe, type CategoriaDeLaEnciclopedia, type PestañaDeLaEnciclopedia, type RasgoDescubierto } from '../../../entidades/enciclopedia/conocimiento';
import type Entidad from '../../../entidades/Entidad';
import { Efectos } from '../../../entidades/efectos/Efectos';
import { comoSeTrata } from '../../../entidades/efectos/tratamientos';
import { sonEnemigosPorFaccion } from '../../../entidades/Facciones';
import { DatosPeligro, TipoDeDaño } from '../../../datos/esquemas/componentes';
import { entradasDeLocaciones, LocacionesDeLaEntrada } from '../../../entidades/mapaDelMundo/conocimiento';
import { conArticulo } from '../../../entidades/herramientas';
import { recoleccionesDe } from '../../../entidades/recoleccion';
import { cumpleCondicion, puedePisar } from '../../../entidades/transitabilidad';
import { RegistroDeBiomas } from '../../../mapa/biomas/RegistroDeBiomas';
import { RegistroDeLocaciones } from '../../../mapa/locaciones/RegistroDeLocaciones';
import { describirConservacion, listaDeEstaciones } from './describirCultivo';
import { describirDefinicionDeItem, describirModificador, textoDelHechizoQueEnsena } from './describirItem';
import { describirParaPescar } from './describirPesca';
import { describirTrampa } from './describirTrampa';
import { velocidadDeLaEspecie } from './describirVelocidad';
import { COLORES_CONSOLA } from './MensajeConsola';

/**
 * Una entrada de la enciclopedia (ENCV-1 de `specs/archivo/25-ayuda-en-el-juego.md`): se arma con la definición, nunca con una instancia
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
	terrenos: (definicion, lector) => describirLugar(definicion, lector),
};

/**
 * La entrada de esa pestaña. Las de las locaciones dicen cuántas conoce el lector: `locaciones` es lo que sabe de ellas
 * (`entradasDeLocaciones`), para no recalcularlo en cada entrada; sin él, se calcula.
 */
export function entradaDeLaEnciclopedia(
	categoria: PestañaDeLaEnciclopedia,
	id: string,
	lector: Entidad | null,
	locaciones?: ReadonlyMap<string, LocacionesDeLaEntrada>
): EntradaDeLaEnciclopedia {
	if (categoria === 'efectos') return entradaDeEfecto(id);
	if (categoria === 'locaciones') return entradaDeLocacion(id, (locaciones ?? entradasDeLocaciones(lector)).get(id));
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
export function nombreDeLaEntrada(categoria: PestañaDeLaEnciclopedia, id: string): string {
	if (categoria === 'efectos') return Efectos.obtener(id).nombre;
	if (categoria === 'locaciones') return RegistroDeLocaciones.nombreDe(id);
	return Definiciones.obtener(id).nombreComp.nombre;
}

/** Su actitud con el lector, si huye, qué tan rápida es y lo que se puede hacer con ella. */
function describirCriatura(criatura: Entidad, lector: Entidad | null): string[] {
	const lineas: string[] = [];
	if (lector) lineas.push(sonEnemigosPorFaccion(criatura, lector) ? 'Hostile.' : 'Not hostile.');
	if (criatura.aiComp?.distanciaDeHuida) lineas.push('Shy: runs away when you get close.');
	// Cuánto se puede contar con escapársele (VEL-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`).
	const velocidad = velocidadDeLaEspecie(criatura);
	if (velocidad) lineas.push(velocidad);
	if (criatura.saludos) lineas.push('You can talk to them.');
	if (criatura.comercio) lineas.push('A merchant: trades items for coins.');
	if (criatura.maestro) lineas.push('A teacher: teaches skills and recipes for coins.');
	if (criatura.montura) lineas.push('You can ride it.');
	// Solo lo que el lector vio (CRU-1 de `specs/archivo/61-criaturas.md`).
	lineas.push(...rasgosDescubiertosDe(lector, criatura.id).map((rasgo) => textoDelRasgo(rasgo, criatura)));
	return lineas;
}

/** Lo que resiste, en la enciclopedia: `Shrugs off cutting blows.` */
const LO_QUE_RESISTE: Record<TipoDeDaño, string> = {
	corte: 'cutting blows', perforacion: 'piercing blows', contundente: 'blunt blows', fuego: 'fire', frio: 'cold', magia: 'magic',
};

function textoDelRasgo(rasgo: RasgoDescubierto, criatura: Entidad): string {
	switch (rasgo) {
		case 'soloLoDaña': return 'Your weapon passes through it. Silver or magic might work.';
		case 'regenera': return 'Its wounds close on their own. Fire might stop that.';
		case 'seLevanta': return 'It rises again after it dies, unless its corpse is burned or butchered.';
		case 'vencido': return `${ criatura.jefe?.nombre ?? 'It' } is dead.`;
		default: return `Shrugs off ${ LO_QUE_RESISTE[rasgo.slice('resiste:'.length) as TipoDeDaño] }.`;
	}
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
 * Un tipo de locación o una variante (`id`), con la letra y el color del mapa del mundo (una variante, los de su tipo): su
 * descripción, de qué tipo es si es una variante, en qué biomas aparece y cuántas conoce el lector.
 */
function entradaDeLocacion(id: string, conocidas: LocacionesDeLaEntrada | undefined): EntradaDeLaEnciclopedia {
	const tipo = RegistroDeLocaciones.tipoDe(id);
	const variante = RegistroDeLocaciones.variante(id);
	const lineas = [(variante ?? tipo).descripcion];
	if (variante) lineas.push(`A kind of ${ tipo.nombre }.`);
	if (tipo.biomas) lineas.push(`Found in: ${ tipo.biomas.map((bioma) => RegistroDeBiomas.obtener(bioma).nombre).join(', ') }.`);
	const { visitadas = 0, rumores = 0 } = conocidas ?? {};
	if (visitadas) lineas.push(`You've been to ${ cuantas(visitadas) }.`);
	if (rumores) lineas.push(`You've heard of ${ cuantas(rumores) }${ visitadas ? ' more' : '' }.`);
	return { nombre: variante?.nombre ?? tipo.nombre, simbolo: tipo.mapa.simbolo, color: tipo.mapa.color, lineas };
}

function cuantas(cantidad: number): string {
	return cantidad === 1 ? 'one' : String(cantidad);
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
		if ((lugar.costoMovimiento ?? 1) < 1) lineas.push('Easy to walk on: you move faster.');
		if (lugar.cargaMaxima !== undefined) lineas.push(`Too narrow for a heavy load: you can carry up to ${ Math.round(lugar.cargaMaxima * 100) }% of what you can bear.`);
		// Los peligros que le tocan al lector (PELT-2 de `specs/archivo/36-transitabilidad-por-actor.md`): `You'll get soaked.`
		lineas.push(...peligrosDe(lugar).filter(({ salvo }) => !lector || !salvo?.some((condicion) => cumpleCondicion(lector, condicion)))
			.map(({ aviso }) => aviso));
	}
	lineas.push(...describirElAgua(lugar));
	recoleccionesDe(lugar).forEach(({ herramienta, da, estaciones, superficie, pone }) => {
		const con = herramienta ? `with ${ CUALIDADES[herramienta.cualidad].herramienta }` : 'by hand';
		const items = da.map(({ id }) => {
			const { nombre, plural } = Definiciones.obtener(id).nombreComp;
			return plural ?? nombre;
		});
		// El hielo de un lago: el hoyo para pescar (HIE-2 de `specs/archivo/67-pesca-y-botes.md`).
		if (pone) {
			lineas.push(`You can dig a hole in it ${ con } over a lake, to fish or drink.`);
			return;
		}
		// Arar deja la tierra labrada (AGR-1 de `specs/archivo/55-agricultura-y-conservacion.md`) y, a veces, da una lombriz.
		if (superficie) {
			const ademas = items.length ? ` It turns up ${ items.join(' and ') } now and then.` : '';
			lineas.push(`You can till it ${ con } to sow seeds, on the surface.${ ademas }`);
			return;
		}
		lineas.push(items.length ? `Gather ${ con }: ${ items.join(', ') }.` : `Gather ${ con }.`);
		// En qué estaciones da (RNU-1 de `specs/archivo/53-renovacion-del-mundo.md`).
		if (estaciones) lineas.push(`In season: ${ listaDeEstaciones(estaciones) }.`);
	});
	// Una planta cosechada: en qué vuelve a crecer y cuándo (RNU-1).
	if (lugar.rebrota) {
		const { a, dias, estaciones } = lugar.rebrota;
		const cuando = estaciones ? ` of ${ listaDeEstaciones(estaciones) }` : '';
		lineas.push(`Grows back into a ${ Definiciones.obtener(a).nombreComp.nombre } in ${ dias } days${ cuando }.`);
	}
	// Un cultivo: en qué se convierte y cuándo (AGR-2 de `specs/archivo/55-agricultura-y-conservacion.md`).
	if (lugar.crece) {
		const { a, dias, estaciones } = lugar.crece;
		const cuando = estaciones ? ` of ${ listaDeEstaciones(estaciones) }` : '';
		lineas.push(`Grows into ${ Definiciones.obtener(a).nombreComp.nombre } in ${ dias } days${ cuando }. A frost kills it.`);
	}
	// Un techo, lo que se techa y las trampas (`specs/archivo/56-refugio-y-base.md`).
	if (lugar.flags.has('TECHADO')) lineas.push('It has a roof: the weather doesn\'t reach you here.');
	if (lugar.alTechar) lineas.push('You can build a roof over it.');
	lineas.push(...describirTrampa(lugar), ...describirParaPescar(lugar));
	if (lugar.romper?.aguantaGolpes) lineas.push('The undead can\'t break it down.');
	if (lugar.desarmar) lineas.push(lugar.desarmar.nombre ? `You can take the ${ lugar.desarmar.nombre } apart.` : 'You can take it apart.');
	if (lugar.flags.has('QUEMA')) lineas.push('It burns whoever stands on it.');
	if (lugar.inflamable) lineas.push('It burns.');
	if (lugar.luzComp) lineas.push('It gives light.');
	if (lugar.calor) lineas.push('It gives warmth.');
	if (lugar.cama) lineas.push(`A bed: you rest better sleeping on it.${ lugar.cama.pide ? ' You have to pay for it first.' : '' }`);
	if (lugar.taller) {
		const { nombre } = Definiciones.obtener(lugar.taller.como).nombreComp;
		lineas.push(`It works as ${ conArticulo(nombre) }${ (lugar.taller.ritmo ?? 1) > 1 ? ', but faster' : '' }.`);
	}
	if (lugar.contenedor) lineas.push(`A container: holds up to ${ lugar.contenedor.capacidad } kg.`, ...describirConservacion(lugar.contenedor));
	if (lugar.cerradura) lineas.push('Locked.');
	if (lugar.santuario) {
		lineas.push(`Meditate next to it to learn: ${ lugar.santuario.hechizos.map((id) => textoDelHechizoQueEnsena(id, lector)).join(', ') }.`);
	}
	return lineas;
}

/** Si se bebe (HRV-1 de `specs/archivo/55-agricultura-y-conservacion.md`) y si puede enfermar. */
function describirElAgua(lugar: Entidad): string[] {
	if (lugar.aguaSalada) return ['Salt water: you can\'t drink it.'];
	if (lugar.aguaSucia) return ['You can drink from it, but it might make you sick.'];
	return lugar.flags.has('AGUA') ? ['You can drink from it.'] : [];
}

function peligrosDe(lugar: Entidad): DatosPeligro[] {
	if (!lugar.peligro) return [];
	return Array.isArray(lugar.peligro) ? lugar.peligro : [lugar.peligro];
}
