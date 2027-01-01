import type { PezDelBioma } from '../../../datos/esquemas/biomas';
import Definiciones from '../../../entidades/Definiciones';
import type Entidad from '../../../entidades/Entidad';
import { cañaDe, carnadaPara, chanceDePescar, comoEstaLaPesca, pecesQuePican, textoDeLaChance } from '../../../entidades/pesca';
import { IDS_SKILLS } from '../../../entidades/skills/RegistroDeSkills';
import { Skills } from '../../../entidades/skills/Skills';
import { RegistroDeBiomas } from '../../../mapa/biomas/RegistroDeBiomas';
import { esAgua } from '../../../mapa/pesca/pesca';
import type Tile from '../../../mapa/Tile';
import { ESTACIONES } from '../../../utils/tiempo/calendario';
import { listaDeEstaciones } from './describirCultivo';

/** Lo que el jugador sabe de los peces (spec `specs/archivo/67-pesca-y-botes.md`, punto 5): en el agua que mira, al ir a pescar y en la enciclopedia. */

/** `Fish: plenty.` (PEI-4): del agua, si el que mira sabe pescar o lleva con qué. Si no, nada. */
export function describirLosPeces(tile: Tile, jugador: Entidad): string[] {
	if (!esAgua(tile) || !(cañaDe(jugador) || Skills.nivel(jugador, IDS_SKILLS.pesca) >= 1)) return [];
	return [`Fish: ${ comoEstaLaPesca(tile) }.`];
}

/** Para la ventana de pescar: cuántos quedan, la chance de que pique y la carnada. */
export function textoDeLaPesca(jugador: Entidad, tile: Tile): string[] {
	const carnada = carnadaPara(jugador, pecesQuePican(jugador, tile));
	return [
		`Fish: ${ comoEstaLaPesca(tile) }. A bite: ${ textoDeLaChance(chanceDePescar(jugador, tile)) }.`,
		carnada ? `Bait: ${ carnada.nombreConCantidad() }.` : 'You have no bait: worms, turned up while tilling, or raw meat would help.',
	];
}

/** Dónde y cuándo se pesca un item, para la enciclopedia (PEI-4): `Caught in: lake and hills, by day, in spring, summer and autumn.` */
export function dondeSePesca(id: string): string[] {
	const porCuando = new Map<string, string[]>();
	RegistroDeBiomas.todos().forEach(({ nombre, pesca }) => {
		pesca?.especies.filter((pez) => pez.id === id).forEach((pez) => {
			const cuando = cuandoPica(pez);
			porCuando.set(cuando, [...(porCuando.get(cuando) ?? []), nombre]);
		});
	});
	return [...porCuando].map(([cuando, biomas]) => `Caught in: ${ biomas.join(', ') }${ cuando }.`);
}

function cuandoPica({ estaciones, horas, soloProfunda }: PezDelBioma): string {
	const partes: string[] = [];
	if (soloProfunda) partes.push('in deep water');
	if (horas) partes.push(horas === 'dia' ? 'by day' : 'by night');
	if (estaciones && estaciones.length < ESTACIONES.length) partes.push(`in ${ listaDeEstaciones(estaciones) }`);
	return partes.length ? ` (${ partes.join(', ') })` : '';
}

/** Lo que hace una carnada, una nasa, un hoyo o un bote, para la enciclopedia y el crafteo. De lo demás, nada. */
export function describirParaPescar({ cebo, nasa, hoyo, bote }: Entidad): string[] {
	const lineas: string[] = [];
	if (cebo) {
		const para = cebo.para ? `, only for ${ Definiciones.obtener(cebo.para).nombreComp.nombre }` : '';
		lineas.push(`Bait: +${ cebo.suma }% to the chance of a bite${ para }.`);
	}
	if (nasa) lineas.push(`Every ${ nasa.horas } hours it has a ${ Math.round(nasa.chance * 100) }% chance to catch a fish, up to ${ nasa.maximo }. Not in winter.`);
	if (hoyo) lineas.push('You can fish and drink through it. It freezes over in a day.');
	if (bote) lineas.push('It takes you across the water. On land, you can drag it.');
	return lineas;
}
