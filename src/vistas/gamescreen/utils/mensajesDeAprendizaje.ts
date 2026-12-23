import type { DatosHechizo } from '../../../datos/esquemas/hechizos';
import type { DatosReceta } from '../../../datos/esquemas/recetas';
import { loQueHaceLaReceta } from '../../../entidades/crafteo/crafteo';
import Definiciones from '../../../entidades/Definiciones';
import type Entidad from '../../../entidades/Entidad';
import type { OrigenDelAprendizaje } from '../../../entidades/magia/conocimiento';
import { enumerar } from './describirTrasfondo';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola las recetas que aprende el jugador (API-4 de `specs/archivo/22-aprender-recetas.md`): leyendo, `You learn to make
 * arrows and a short bow.`; con la práctica (después del aviso de la skill), `With practice, you figure out how to make
 * arrows.`. Lo de los demás actores, no. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla
 * de juego).
 */
export function escucharAprendizaje(): () => void {
	const dejarDeEscucharRecetas = Eventos.suscribir('aprenderRecetas', ({ actor, recetas, skill, maestro }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		agregarMensajeALaConsola(MensajeConsola.aviso(mensajeDeAprendizaje(recetas, !!skill, maestro)));
	});
	const dejarDeEscucharHechizos = Eventos.suscribir('aprenderHechizos', ({ actor, hechizos, libro, maestro, santuario }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		agregarMensajeALaConsola(MensajeConsola.aviso(mensajeDeHechizosAprendidos(hechizos, { libro, maestro, santuario })));
	});
	// Un manual (LIBR-1 de `specs/archivo/60-materiales-y-equipo.md`): si además sube de nivel, lo dice `escucharSkills`.
	const dejarDeEscucharManuales = Eventos.suscribir('estudiar', ({ actor, libro, skill }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		agregarMensajeALaConsola(MensajeConsola.aviso(`You finish reading the ${ libro.nombreComp.nombre }. You know more about ${ skill.nombre } now.`));
	});
	return () => {
		dejarDeEscucharManuales();
		dejarDeEscucharRecetas();
		dejarDeEscucharHechizos();
	};
}

/**
 * Lo que dice la consola al aprender hechizos (APHI-7 de `specs/archivo/35-aprender-hechizos.md`): `You learn the spell light.`, `You learn the spells
 * light, kindle and fire dart.`; de un pergamino, además `The scroll crumbles to dust.`; de un maestro, `The healer teaches you the
 * spell mend wounds.`; de un santuario, `At the shrine of flame, you come to understand the spell fireball.`
 */
export function mensajeDeHechizosAprendidos(hechizos: readonly DatosHechizo[], { libro, maestro, santuario }: OrigenDelAprendizaje = {}): string {
	const nombres = hechizos.map(({ nombre }) => nombre);
	const lista = `${ nombres.length === 1 ? 'the spell' : 'the spells' } ${ enumerar(nombres) }`;
	if (maestro) return `The ${ maestro.nombreComp?.nombre ?? maestro.id } teaches you ${ lista }.`;
	if (santuario) return `At the ${ Definiciones.obtener(santuario).nombreComp?.nombre ?? santuario }, you come to understand ${ lista }.`;
	return `You learn ${ lista }.${ libro?.pergaminoComp ? ' The scroll crumbles to dust.' : '' }`;
}

/**
 * `You learn to make arrows and a short bow.`; con la práctica, `With practice, you figure out how to make arrows.`, y de un maestro
 * (ALDI-6 de `specs/archivo/32-aldeas-npc-y-comercio.md`), `The blacksmith teaches you to make nails.`
 */
export function mensajeDeAprendizaje(recetas: readonly DatosReceta[], conPractica: boolean, maestro?: Entidad): string {
	const lista = enumerarRecetas(recetas);
	if (maestro) return `The ${ maestro.nombreComp?.nombre ?? maestro.id } teaches you to make ${ lista }.`;
	return conPractica ? `With practice, you figure out how to make ${ lista }.` : `You learn to make ${ lista }.`;
}

/** `arrows`, `arrows and a short bow`, `a, b and c`. */
function enumerarRecetas(recetas: readonly DatosReceta[]): string {
	const nombres = recetas.map((receta) => loQueHaceLaReceta(receta, { articulo: true }));
	return nombres.length === 1 ? nombres[0] : `${ nombres.slice(0, -1).join(', ') } and ${ nombres[nombres.length - 1] }`;
}
