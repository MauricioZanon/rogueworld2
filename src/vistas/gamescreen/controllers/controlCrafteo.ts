import { CATEGORIAS_DE_RECETAS, CategoriaDeReceta, DatosReceta } from '../../../datos/esquemas/recetas';
import {
	ComponenteDelPlan, FALTA, Requisitos, cantidadDe, conElAlcanceFijo, duracionDeCrafteo, motivoParaNoCraftear, nivelDeCualidadCerca, nombreDeLaReceta, planDeReceta,
	seConstruye, sirveDe, textoDeCerca, textoDeEncender, textoDeLaHerramienta, textoDelComponente, tieneCerca, tieneConQueEncenderCerca, tieneElNivel
} from '../../../entidades/crafteo/crafteo';
import { recetasConocidas } from '../../../entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../../entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../../entidades/Definiciones';
import type Entidad from '../../../entidades/Entidad';
import Item from '../../../entidades/Item';
import { itemsParaReparar, requisitosDeReparacion } from '../../../entidades/reparacion';
import { itemsEquipados } from '../../../entidades/equipo';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { Skills } from '../../../entidades/skills/Skills';
import { DISTANCIA_DEL_APOYO } from '../../../mapa/habitaciones';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { duracionLegible } from '../utils/describirActividad';
import { describirConservacion } from '../utils/describirCultivo';
import { describirDurabilidad } from '../utils/describirDesgaste';
import { describirItem } from '../utils/describirItem';
import { describirParaPescar } from '../utils/describirPesca';
import { describirTrampa } from '../utils/describirTrampa';
import { motivoParaRepararAhora } from './controlInventario';

/**
 * La pantalla de crafteo (spec `specs/archivo/21-recetas-y-crafteo.md`, punto 4): qué recetas mostrar, en qué orden, con qué motivo y con
 * qué detalle. Sin React: lo usa `VentanaCrafteo`.
 */

/** Cómo se llama cada categoría en la pantalla. */
export const NOMBRES_DE_CATEGORIAS: Record<CategoriaDeReceta, string> = {
	herramientas: 'Tools',
	armas: 'Weapons',
	// Lo que se forja (MATI-2 de `specs/archivo/60-materiales-y-equipo.md`).
	armeria: 'Arms & armor',
	ropa: 'Clothing',
	comida: 'Food',
	medicina: 'Medicine',
	alquimia: 'Alchemy',
	fuego: 'Light and fire',
	materiales: 'Materials',
	metales: 'Metalwork',
	construccion: 'Building',
	muebles: 'Furniture',
};

/** La pestaña de todas las categorías. */
export const TODAS = 'All';

export const GRUPO_SE_PUEDE = 'Can make';
export const GRUPO_FALTA = 'Missing something';

/** Cómo se aprenden otras recetas: debajo de la lista (API-1 de `specs/archivo/22-aprender-recetas.md`). */
export const PISTA_PARA_APRENDER = 'Learn new recipes by reading books and by practicing crafting skills.';

/** La pestaña de lo que se puede reparar (DUI-2 de `specs/archivo/54-desgaste-y-reparacion.md`): no es una categoría de recetas. */
export const PESTAÑA_REPARAR = 'reparar';
export type PestañaDeCrafteo = CategoriaDeReceta | typeof PESTAÑA_REPARAR | null;

export const GRUPO_SE_REPARA = 'Can repair';

/** Qué recetas se muestran: las de una categoría (`null`: todas) cuyo nombre contiene la búsqueda. */
export type FiltroDeRecetas = { categoria: CategoriaDeReceta | null; busqueda: string };

/** Una receta como la muestra la pantalla: el nombre de lo que da, su grupo, por qué no se puede y su detalle. */
export type RecetaMostrada = { id: string; texto: string; grupo: string; motivo?: string; detalle: string[] };

const SI = '✓';
const NO = '✗';

/** Abre la pantalla de crafteo (CRI-1). Con la partida terminada, no. */
export function abrirCrafteo(): void {
	if (EventManager.partidaTerminada()) return;
	useStore.getState().setVentana({ tipo: 'crafteo' });
}

/**
 * Comando `construir` (CONI-1 de `specs/archivo/23-construccion-y-muebles.md`): la pantalla de crafteo en la pestaña `Building`. Con la
 * partida terminada, no.
 */
export function abrirConstruccion(): void {
	if (EventManager.partidaTerminada()) return;
	useStore.getState().setVentana({ tipo: 'crafteo', categoria: 'construccion' });
}

/**
 * Las pestañas de la pantalla: las de las recetas y, si lleva algo que no está entero, `Repair` (DUI-2 de
 * `specs/archivo/54-desgaste-y-reparacion.md`).
 */
export function pestañasDeLaPantalla(actor: Entidad): PestañaDeCrafteo[] {
	return [...categoriasDeLaPantalla(actor), ...(itemsParaReparar(actor).length ? [PESTAÑA_REPARAR] as const : [])];
}

/**
 * Las pestañas de las recetas: todas (`null`) y las categorías que tienen recetas que el actor conoce (API-1 de `specs/archivo/22-aprender-recetas.md`),
 * en el orden de `CATEGORIAS_DE_RECETAS`.
 */
export function categoriasDeLaPantalla(actor: Entidad): (CategoriaDeReceta | null)[] {
	const conRecetas = new Set(recetasConocidas(actor).map(({ categoria }) => categoria));
	return [null, ...CATEGORIAS_DE_RECETAS.filter((categoria) => conRecetas.has(categoria))];
}

/** `All`, `Tools`..., `Repair`. */
export function nombreDeLaCategoria(categoria: PestañaDeCrafteo): string {
	if (categoria === PESTAÑA_REPARAR) return 'Repair';
	return categoria === null ? TODAS : NOMBRES_DE_CATEGORIAS[categoria];
}

/** `Stone axe`, `5 arrows`. */
function conMayuscula(texto: string): string {
	return `${ texto.charAt(0).toUpperCase() }${ texto.slice(1) }`;
}

/**
 * Las recetas que muestra la pantalla (CRI-2): las que conoce el actor (API-1 de `specs/archivo/22-aprender-recetas.md`) que pasan el
 * filtro, primero las que puede hacer con lo que tiene cerca y después las demás, con el motivo; cada grupo en el orden
 * de los datos.
 */
export function recetasParaLaPantalla(actor: Entidad, { categoria, busqueda }: FiltroDeRecetas): RecetaMostrada[] {
	const buscada = busqueda.trim().toLowerCase();
	const mostradas = conElAlcanceFijo(actor, () => recetasConocidas(actor)
		.filter((receta) => categoria === null || receta.categoria === categoria)
		.filter((receta) => nombreDeLaReceta(receta).toLowerCase().includes(buscada))
		.map((receta): RecetaMostrada => {
			const motivo = motivoParaNoCraftear(actor, receta);
			return {
				id: receta.id,
				texto: conMayuscula(nombreDeLaReceta(receta)),
				grupo: motivo ? GRUPO_FALTA : GRUPO_SE_PUEDE,
				...(motivo ? { motivo } : {}),
				detalle: detalleDeLaReceta(actor, receta, motivo),
			};
		}));
	return [...mostradas.filter(({ motivo }) => !motivo), ...mostradas.filter(({ motivo }) => motivo)];
}

/**
 * Lo que se ve al resaltar una receta (CRI-2): primero lo que pide (MEN-7 de `specs/mejoras-menores.md`) —lo que gasta, las herramientas, lo
 * que va cerca y la skill, cada línea con `✓` o `✗` (no solo un color)— y cuánto tarda; después, qué es lo que da. `motivo`, por qué no
 * se puede ahora.
 */
export function detalleDeLaReceta(actor: Entidad, receta: DatosReceta, motivo = motivoParaNoCraftear(actor, receta)): string[] {
	return [
		...lineaDelMotivo(motivo), ...detalleDeLosRequisitos(actor, receta), ...loQueDevuelve(receta),
		`${ conMayuscula(nombreDeLaReceta(receta)) }:`, ...describirResultado(receta),
	];
}

/** El motivo, si no es lo que falta, que ya sale de los requisitos: que no hay dónde construir, un enemigo a la vista. */
function lineaDelMotivo(motivo: string | undefined): string[] {
	return motivo && !motivo.startsWith(FALTA) ? [`${ NO } ${ motivo }`] : [];
}

/**
 * Lo que muestra la pestaña `Repair` (DUI-2 de `specs/archivo/54-desgaste-y-reparacion.md`): lo que lleva, puesto o en el inventario, que no está entero y cuyo
 * nombre contiene la búsqueda; primero lo que puede reparar ahora. El `id` es el de la instancia, y el detalle, qué pide.
 */
export function reparacionesParaLaPantalla(actor: Entidad, busqueda = ''): RecetaMostrada[] {
	const buscada = busqueda.trim().toLowerCase();
	const puestos = new Set(itemsEquipados(actor));
	const mostradas = conElAlcanceFijo(actor, () => itemsParaReparar(actor)
		.filter((item) => item.nombreComp.nombre.toLowerCase().includes(buscada))
		.map((item): RecetaMostrada => {
			const motivo = motivoParaRepararAhora(actor, item);
			return {
				id: String(item.idInstancia),
				texto: `${ conMayuscula(item.nombreConCantidad()) }${ puestos.has(item) ? ', equipped' : '' }`,
				grupo: motivo ? GRUPO_FALTA : GRUPO_SE_REPARA,
				...(motivo ? { motivo } : {}),
				detalle: [...lineaDelMotivo(motivo), describirDurabilidad(item), ...detalleDeLosRequisitos(actor, requisitosDeReparacion(item))],
			};
		}));
	return [...mostradas.filter(({ motivo }) => !motivo), ...mostradas.filter(({ motivo }) => motivo)];
}

/** Lo que pide una receta o una reparación, cada línea con `✓` o `✗`, y cuánto tarda. */
function detalleDeLosRequisitos(actor: Entidad, receta: Requisitos): string[] {
	const lineas: string[] = ['Components:'];
	planDeReceta(actor, receta).forEach((componente) => lineas.push(lineaDelComponente(componente)));
	const requisitos: string[] = [];
	(receta.herramientas ?? []).forEach(({ cualidad, nivel = 1 }) => {
		const tiene = nivelDeCualidadCerca(actor, cualidad) >= nivel;
		requisitos.push(`${ tiene ? SI : NO } ${ textoDeLaHerramienta(cualidad, nivel) }`);
	});
	if (receta.encender) requisitos.push(`${ tieneConQueEncenderCerca(actor) ? SI : NO } ${ textoDeEncender() }`);
	if (receta.cerca) requisitos.push(`${ tieneCerca(actor, receta) ? SI : NO } ${ conMayuscula(textoDeCerca(receta.cerca, receta.alSol)) }`);
	if (requisitos.length) lineas.push('Needs:', ...requisitos);
	if (receta.skill) {
		const nombre = RegistroDeSkills.obtener(receta.skill).nombre;
		const tuyo = Skills.nivel(actor, receta.skill);
		lineas.push(receta.nivel
			? `${ tieneElNivel(actor, receta) ? SI : NO } Skill: ${ nombre } ${ receta.nivel } (you have ${ tuyo }).`
			: `Skill: ${ nombre } (you have ${ tuyo }).`);
	}
	lineas.push(`Time: ${ duracionLegible(duracionDeCrafteo(actor, receta)) }.`);
	return lineas;
}

/** `You get back: an empty flask.` (HRV-3 de `specs/archivo/55-agricultura-y-conservacion.md`). */
function loQueDevuelve(receta: DatosReceta): string[] {
	if (!receta.devuelve) return [];
	return [`You get back: ${ receta.devuelve.map(({ id, cantidad = 1 }) => cantidadDe(id, cantidad)).join(', ') }.`];
}

/** `✓ 2 branches (3 nearby)`, `✗ 2 plant fibers or a flask of lamp oil (0 nearby)`. */
function lineaDelComponente({ alternativas, elegida, hay }: ComponenteDelPlan): string {
	const texto = elegida ? cantidadDe(elegida.id, elegida.cantidad) : textoDelComponente(alternativas);
	return `${ elegida ? SI : NO } ${ texto } (${ hay } nearby)`;
}

/** Dónde va lo que se construye con la receta: al lado, contra un muro o sobre lo que ya está empezado. */
function dondeSeConstruye({ sobre, juntoAMuro }: DatosReceta): string {
	if (sobre) return `Finishes the ${ Definiciones.obtener(sobre).nombreComp.nombre } next to you.`;
	return juntoAMuro ? 'Built on a free tile next to you, against a wall.' : 'Built on a free tile next to you.';
}

/**
 * Qué es lo que da la receta: la descripción del item (`describirItem`, con una instancia de lectura que no usa el
 * contador de instancias) o, si se construye (CONI-7 de `specs/archivo/23-construccion-y-muebles.md`), dónde va, si bloquea el paso o la
 * vista, si da luz, si es una cama, qué recetas la piden cerca y si se puede desarmar.
 */
function describirResultado(receta: DatosReceta): string[] {
	const { id, cantidad = 1 } = receta.resultado;
	if (!seConstruye(receta)) return describirItem(new Item(id, 0, cantidad));
	const construido = Definiciones.obtener(id);
	// Lo de un techo y dónde va lo demás, de `specs/archivo/56-refugio-y-base.md`.
	if (receta.techa) {
		return [
			`Built over the floor of a tile next to you, within ${ DISTANCIA_DEL_APOYO } tiles of a wall or another roof.`,
			'Keeps the weather off, and you rest properly under it. A closed room with a fire in it stays warm.',
			'It can be taken apart.',
		];
	}
	const lineas = [dondeSeConstruye(receta)];
	if (receta.terrenos && !receta.bajoTierra) {
		lineas.push(`It has to go on ${ receta.terrenos.map((terreno) => Definiciones.obtener(terreno).nombreComp.nombre).join(' or ') }.`);
	}
	if (construido.alTechar) lineas.push('It has no roof.');
	if (construido.flags.has('INTRANSITABLE')) lineas.push(construido.flags.has('OPACO') ? 'Blocks the way and the view.' : 'Blocks the way.');
	if (construido.abrir) lineas.push('A door: it opens and closes.');
	if (construido.luzComp) lineas.push(`Gives light (radius ${ construido.luzComp.radio }).`);
	if (construido.contenedor) lineas.push(`Holds up to ${ construido.contenedor.capacidad } kg.`, ...describirConservacion(construido.contenedor));
	lineas.push(...describirTrampa(construido), ...describirParaPescar(construido));
	if (construido.cama) lineas.push(`Sleeping on it rests you ${ Math.round((construido.cama.descanso - 1) * 100) }% faster.`);
	const lasPiden = RegistroDeRecetas.todas().filter((otra) => otra.cerca?.some((taller) => sirveDe(construido, taller)));
	if (lasPiden.length) lineas.push(`Needed nearby to make: ${ lasPiden.map(nombreDeLaReceta).join(', ') }.`);
	if (construido.desarmar) lineas.push('It can be taken apart.');
	return lineas;
}
