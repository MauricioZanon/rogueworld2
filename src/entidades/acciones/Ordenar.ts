import type { DatosProduce } from '../../datos/esquemas/componentes';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { estacionEn, NOMBRES_DE_ESTACIONES } from '../../utils/tiempo/calendario';
import Definiciones from '../Definiciones';
import { gastar } from '../desgaste';
import { motivoParaNoManejarlo } from '../domar';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { daEn, esCria } from '../ganado';
import { herramientaPara, motivoSinHerramienta } from '../herramientas';
import { quitarDelInventario } from '../inventario';
import { nombreDe } from '../monturas';
import { entregar } from '../recoleccion';
import Morir from './Morir';

/**
 * Sacarle a un animal manso lo que da, ordeñándolo o esquilándolo (GAN-2 de `specs/archivo/68-domar-y-criar.md`), y faenarlo (DOM-8). Las hacen las
 * actividades `sacar` y `faenar` al terminar.
 */

/** Cuántas veces se le puede sacar ahora: lo que tiene listo y, si se gasta algo por cada una (el frasco), lo que alcanza. */
function cuantasVeces(actor: Entidad, animal: Entidad): number {
	const { usa } = animal.produce;
	return Math.min(animal.corral?.listo ?? 0, usa ? cuantosLleva(actor, usa) : Infinity);
}

function cuantosLleva(actor: Entidad, id: string): number {
	return (actor.inventarioComp?.items ?? []).filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
}

/** Por qué no le puede sacar lo que da, o `undefined`. */
export function motivoParaNoSacarle(actor: Entidad, animal: Entidad): string | undefined {
	const nombre = nombreDe(animal);
	const { produce } = animal;
	if (!produce?.accion) return `There's nothing to take from the ${ nombre }.`;
	const motivo = motivoParaNoManejarlo(actor, animal);
	if (motivo) return motivo;
	if (esCria(animal)) return `The ${ nombre } is too young.`;
	if (!animal.corral?.listo) return porQueNoTiene(animal, produce);
	if (produce.herramienta) {
		const sinHerramienta = motivoSinHerramienta(actor, produce.herramienta, 1);
		if (sinHerramienta) return sinHerramienta;
	}
	return cuantasVeces(actor, animal) > 0 ? undefined : `You need an ${ Definiciones.obtener(produce.usa).nombreComp.nombre }.`;
}

/** `The goat has no milk yet.`, o por qué no va a tener: no es la época o no comió. */
function porQueNoTiene(animal: Entidad, { da, accion }: DatosProduce): string {
	const nombre = nombreDe(animal);
	if (!daEn(animal)) return `You can't ${ accion.verbo.toLowerCase() } the ${ nombre } in ${ NOMBRES_DE_ESTACIONES[estacionEn()] }.`;
	if (animal.corral?.sinComer) return `The ${ nombre } is too hungry to give anything.`;
	return `The ${ nombre } has nothing to give yet: no ${ Definiciones.obtener(da).nombreComp.nombre }.`;
}

/** Le saca todo lo que tiene listo (GAN-1). Emite `sacado`. */
export function sacar(actor: Entidad, animal: Entidad): boolean {
	if (motivoParaNoSacarle(actor, animal)) return false;
	const { produce } = animal;
	const veces = cuantasVeces(actor, animal);
	if (produce.usa) {
		for (let i = 0; i < veces; i++) quitarDelInventario(actor, actor.inventarioComp.items.find(({ id }) => id === produce.usa), 1);
	}
	if (produce.herramienta) gastar(herramientaPara(actor, produce.herramienta, 1), actor);
	animal.corral.listo -= veces;
	const cantidad = veces * (produce.cantidad ?? 1);
	const { enElSuelo } = entregar(actor, [EntidadFactory.crearItem(produce.da as IdEntidad, cantidad)]);
	Eventos.emitir('sacado', { actor, animal, id: produce.da, cantidad, enElSuelo: enElSuelo.length > 0 });
	return true;
}

/** Faena a un manso de al lado (DOM-8): muere sin pelear y deja su cadáver. Emite `faenado`. */
export function faenar(actor: Entidad, animal: Entidad): boolean {
	if (motivoParaNoManejarlo(actor, animal)) return false;
	Morir(animal);
	Eventos.emitir('faenado', { actor, animal });
	return true;
}
