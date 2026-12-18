import { DatosHechizo } from '../../../datos/esquemas/hechizos';
import type Entidad from '../../../entidades/Entidad';
import { Efectos } from '../../../entidades/efectos/Efectos';
import { chanceDeLanzar, potenciaDe } from '../../../entidades/magia/hechizos';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { Skills } from '../../../entidades/skills/Skills';
import { textoDelRango } from './describirEquipo';

/** `Fire dart`: el nombre del hechizo con mayúscula, para los botones y las listas. */
export function nombreDelHechizo(hechizo: DatosHechizo): string {
	return hechizo.nombre.charAt(0).toUpperCase() + hechizo.nombre.slice(1);
}

/** `elements`: el nombre de la escuela del hechizo. */
export function nombreDeLaEscuela(hechizo: DatosHechizo): string {
	return RegistroDeSkills.obtener(hechizo.escuela).nombre;
}

/** La chance de lanzarlo, como la muestran el modo apuntar y la barra (`55% to cast`). */
export function textoDeLaChance(lanzador: Entidad, hechizo: DatosHechizo): string {
	return `${ chanceDeLanzar(lanzador, hechizo) }% to cast`;
}

type Opciones = {
	/** Sin la línea de la escuela: el pergamino ya la nombra. */
	sinEscuela?: boolean;
	/** Se lee de un pergamino: se deshace al salir bien. */
	pergamino?: boolean;
};

/**
 * Lo que se sabe de un hechizo (HEZI-3 de `specs/archivo/34-mana-y-hechizos.md`, APHI-2 de `specs/archivo/35-aprender-hechizos.md`): qué hace, la escuela
 * (con el nivel del lanzador), a qué apunta, el daño y la curación con la potencia del lanzador, el costo, la chance del lanzador, lo
 * que pasa si falla, el nivel que pide para aprenderlo y, de un pergamino, que se deshace. Sin lanzador, sin la chance ni la potencia.
 */
export function describirHechizo(lanzador: Entidad | null, hechizo: DatosHechizo, opciones: Opciones = {}): string[] {
	const lineas = [hechizo.descripcion];
	if (!opciones.sinEscuela) {
		const nivel = lanzador ? Skills.nivel(lanzador, hechizo.escuela) : 0;
		lineas.push(`School: ${ nombreDeLaEscuela(hechizo) }${ nivel > 0 ? ` (level ${ nivel })` : '' }.`);
	}
	lineas.push(`Target: ${ textoDelObjetivo(hechizo) }.`);
	lineas.push(...loQueHace(hechizo, lanzador));
	lineas.push(`Cost: ${ hechizo.costo } mana.`);
	if (lanzador?.statsComp) {
		const chance = chanceDeLanzar(lanzador, hechizo);
		lineas.push(`Chance to cast: ${ chance }%.`);
		lineas.push(`If it fails, it costs ${ Math.ceil(hechizo.costo / 2) } mana and backfires ${ 100 - chance }% of the time: ${ textoDelContragolpe(hechizo) }.`);
	} else {
		lineas.push(`If it fails, it may backfire: ${ textoDelContragolpe(hechizo) }.`);
	}
	if (hechizo.nivel !== undefined) lineas.push(`To learn it: ${ nombreDeLaEscuela(hechizo) } ${ hechizo.nivel }.`);
	if (opciones.pergamino) lineas.push('The scroll crumbles when the spell works.');
	return lineas;
}

/** `yourself`, `someone within 8 tiles`, `a line of 5 tiles`... */
function textoDelObjetivo(hechizo: DatosHechizo): string {
	const alcance = hechizo.alcance ?? 0;
	const hasta = alcance === 1 ? 'next to you' : `within ${ alcance } tiles`;
	switch (hechizo.objetivo) {
		case 'propio':
			return 'yourself';
		case 'actor':
			return `someone ${ hasta }`;
		case 'tile':
			return `a tile ${ hasta }`;
		case 'area': {
			const radio = hechizo.radio ?? 0;
			return `everyone within ${ radio } ${ radio === 1 ? 'tile' : 'tiles' } of a point ${ hasta } (not you)`;
		}
		case 'direccion':
			return `everyone in a line of ${ alcance } tiles`;
	}
}

/**
 * `Damage 4–9.`, `Heals 8.`, `Causes: dazed.`, `Removes: bleeding.` El daño y la curación, con la potencia del lanzador
 * (`Damage 5–11 (+20% from elements 2).`).
 */
function loQueHace(hechizo: DatosHechizo, lanzador: Entidad | null): string[] {
	const { daño, curacion, aplica, quita } = hechizo.hace;
	const potencia = lanzador ? potenciaDe(lanzador, hechizo) : 1;
	const nivel = lanzador ? Skills.nivel(lanzador, hechizo.escuela) : 0;
	const nota = potencia > 1 ? ` (+${ Math.round((potencia - 1) * 100) }% from ${ nombreDeLaEscuela(hechizo) } ${ nivel })` : '';
	const lineas: string[] = [];
	if (daño) lineas.push(`Damage ${ textoDelRango({ min: Math.round(daño.min * potencia), max: Math.round(daño.max * potencia) }) }${ nota }.`);
	if (curacion) lineas.push(`Heals ${ Math.round(curacion * potencia) }${ nota }.`);
	if (aplica?.length) lineas.push(`Causes: ${ nombresDeEfectos(aplica) }.`);
	if (quita?.length) lineas.push(`Removes: ${ nombresDeEfectos(quita) }.`);
	return lineas;
}

/** `2–5 damage`, `dazed`, `2–5 damage and dazed`. */
function textoDelContragolpe(hechizo: DatosHechizo): string {
	const { daño, aplica } = hechizo.contragolpe;
	const partes = [
		...(daño ? [`${ textoDelRango(daño) } damage`] : []),
		...(aplica?.length ? [nombresDeEfectos(aplica)] : []),
	];
	return partes.join(' and ');
}

function nombresDeEfectos(ids: readonly string[]): string {
	return ids.map((id) => Efectos.obtener(id).nombre).join(', ');
}
