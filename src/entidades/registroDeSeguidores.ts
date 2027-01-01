import type Entidad from './Entidad';

/**
 * Quién sigue a quién (SEG-3 de `specs/archivo/66-seguidores.md`), por `idInstancia`. Se deduce de `actor.seguidor`: se llena al unirse y al cargar,
 * y lo vacía `reiniciarEstadoDePartida`. Sin dependencias: lo usan `Facciones`, `Stats` y la percepción, que no pueden importar el
 * `EventManager`.
 */

type Vinculo = { seguidor: Entidad, jefe: Entidad };

const vinculos = new Map<number, Vinculo>();

function idDe(actor: Entidad): number | undefined {
	return (actor as { idInstancia?: number }).idInstancia;
}

export function anotarSeguidor(seguidor: Entidad, jefe: Entidad): void {
	vinculos.set(idDe(seguidor), { seguidor, jefe });
}

export function borrarSeguidor(seguidor: Entidad): void {
	vinculos.delete(idDe(seguidor));
}

export function vaciarRegistroDeSeguidores(): void {
	vinculos.clear();
}

/** Arma el registro con los vínculos de esos actores: los de una partida que se carga. El que sigue a alguien que no está, queda libre. */
export function rearmarRegistroDeSeguidores(actores: readonly Entidad[]): void {
	vinculos.clear();
	const porId = new Map(actores.map((actor) => [idDe(actor), actor]));
	// Y los que van en el bote de alguien, fuera de la cola (BOT-5 de `specs/archivo/67-pesca-y-botes.md`).
	actores.flatMap((actor) => (actor.pasajero ? [actor, actor.pasajero] : [actor])).filter(({ seguidor }) => seguidor).forEach((actor) => {
		const jefe = porId.get(actor.seguidor.de);
		if (jefe) anotarSeguidor(actor, jefe);
		else {
			delete actor.seguidor;
			actor.aiComp?.dejarDeSeguir();
		}
	});
}

/** A quién sigue el actor, o `undefined`. */
export function jefeDe(actor: Entidad): Entidad | undefined {
	return vinculos.size === 0 ? undefined : vinculos.get(idDe(actor))?.jefe;
}

function losDe(jefe: Entidad): Entidad[] {
	if (vinculos.size === 0) return [];
	const id = idDe(jefe);
	return id === undefined ? [] : [...vinculos.values()].filter((vinculo) => idDe(vinculo.jefe) === id).map(({ seguidor }) => seguidor);
}

/** Los que siguen al actor, en el orden en que se unieron. Sin el ganado, que no es un compañero (`ganadoDe`). */
export function seguidoresDe(jefe: Entidad): Entidad[] {
	return losDe(jefe).filter((actor) => !esGanado(actor));
}

/** El ganado manso del actor (`specs/archivo/68-domar-y-criar.md`): usa el mismo vínculo, pero no pelea ni ocupa un cupo. */
export function ganadoDe(jefe: Entidad): Entidad[] {
	return losDe(jefe).filter(esGanado);
}

/** Si es de una especie de corral, mansa o no. */
export function esGanado(actor: Entidad): boolean {
	return !!actor.ganado;
}

/** Por quién cuenta el actor en las relaciones (SEG-4): su jefe o, si no sigue a nadie, él. El ganado, siempre él: nadie lo ataca por su dueño. */
export function representante(actor: Entidad): Entidad {
	return esGanado(actor) ? actor : jefeDe(actor) ?? actor;
}

/** Si los dos son del mismo grupo: un jefe y su seguidor, o dos seguidores del mismo jefe. */
export function sonDelMismoGrupo(a: Entidad, b: Entidad): boolean {
	if (vinculos.size === 0 || a === b) return false;
	const deA = jefeDe(a);
	const deB = jefeDe(b);
	if (!deA && !deB) return false;
	return idDe(deA ?? a) === idDe(deB ?? b);
}

/** De qué cupo ocupa un lugar (SEG-1): lo que dice su `contrato` y, sin él, según si es un animal. */
export function claseDe(actor: Entidad): 'persona' | 'animal' {
	return actor.contrato?.clase ?? (actor.flags.has('ANIMAL') ? 'animal' : 'persona');
}
