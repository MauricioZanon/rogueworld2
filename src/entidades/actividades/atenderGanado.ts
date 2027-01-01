import Mapa from '../../mapa/Mapa';
import Acciones from '../acciones/Acciones';
import { motivoParaNoSacarle } from '../acciones/Ordenar';
import { motivoParaNoManejarlo } from '../domar';
import type Entidad from '../Entidad';
import { nombreDe } from '../monturas';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, NombresDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Lo que se hace con un animal manso de al lado (`specs/archivo/68-domar-y-criar.md`): sacarle lo que da (GAN-2) y faenarlo (DOM-8). El animal es el del
 * tile `origen`; mientras tanto se queda quieto (`GanadoAI`).
 */

/** Cuánto lleva faenar, en ms de juego. */
export const TIEMPO_DE_FAENAR = 60_000;

function animalDe({ origen }: Pick<Actividad, 'origen'>): Entidad | null {
	return (origen && Mapa.obtenerTile(origen).actor) || null;
}

function motivoDeSacar(actor: Entidad, opciones: OpcionesDeActividad): string | undefined {
	const animal = animalDe(opciones);
	return animal?.produce ? motivoParaNoSacarle(actor, animal) : 'The animal moved away.';
}

function motivoDeFaenar(actor: Entidad, opciones: OpcionesDeActividad): string | undefined {
	const animal = animalDe(opciones);
	return animal?.ganado ? motivoParaNoManejarlo(actor, animal) : 'The animal moved away.';
}

/** `milk the goat` y `Milking the goat`. */
function nombresDeSacar(actividad: Actividad): NombresDeActividad | undefined {
	const animal = animalDe(actividad);
	const accion = animal?.produce?.accion;
	return accion && { verbo: `${ accion.verbo.toLowerCase() } the ${ nombreDe(animal) }`, gerundio: `${ accion.gerundio } the ${ nombreDe(animal) }` };
}

function nombresDeFaenar(actividad: Actividad): NombresDeActividad | undefined {
	const animal = animalDe(actividad);
	return animal ? { verbo: `slaughter the ${ nombreDe(animal) }`, gerundio: `Slaughtering the ${ nombreDe(animal) }` } : undefined;
}

export const SACAR: DefinicionDeActividad = {
	id: 'sacar',
	verbo: 'tend the animal',
	gerundio: 'Tending the animal',
	nombresDe: nombresDeSacar,
	motivoParaNoHacer: motivoDeSacar,
	duracionDe: (actor, opciones) => (animalDe(opciones)?.produce?.accion?.tiempo ?? 0) * 1000,
	paso: motivoDeSacar,
	alTerminar: (actor, actividad) => {
		const animal = animalDe(actividad);
		if (animal) Acciones.sacar(actor, animal);
	},
	silenciosaAlTerminar: true,
};

export const FAENAR: DefinicionDeActividad = {
	id: 'faenar',
	verbo: 'slaughter the animal',
	gerundio: 'Slaughtering the animal',
	nombresDe: nombresDeFaenar,
	motivoParaNoHacer: motivoDeFaenar,
	duracionDe: () => TIEMPO_DE_FAENAR,
	paso: motivoDeFaenar,
	alTerminar: (actor, actividad) => {
		const animal = animalDe(actividad);
		if (animal) Acciones.faenar(actor, animal);
	},
	silenciosaAlTerminar: true,
};
