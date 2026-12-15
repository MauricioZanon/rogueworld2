import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { ItemDelPlano } from './plano';

/** Los items mágicos (MAGI-5 de `specs/archivo/contenido-magico.md`), por el nivel desde el que aparecen en el botín. */
export const OBJETOS_MAGICOS: { desde: number, id: IdEntidad }[] = [
	{ desde: 3, id: 'anillo_proteccion' },
	{ desde: 3, id: 'anillo_fuerza' },
	{ desde: 3, id: 'amuleto_buho' },
	{ desde: 3, id: 'amuleto_calor' },
	{ desde: 3, id: 'daga_venenosa' },
	{ desde: 4, id: 'anillo_profundidades' },
	{ desde: 4, id: 'amuleto_arcano' },
	{ desde: 4, id: 'espada_escarcha' },
	{ desde: 4, id: 'espada_llameante' },
	{ desde: 4, id: 'baston_arcano' },
	{ desde: 4, id: 'pico_runico' },
];

/**
 * Lo que guardan los cofres y los sarcófagos de las locaciones nuevas (spec `specs/archivo/locaciones-procedurales.md`, LOCN-5 a LOCN-8),
 * por el nivel desde el que aparece: con más nivel, mejores cosas (y también las de antes).
 */
const BOTIN: { desde: number, id: IdEntidad, cantidad?: [number, number] }[] = [
	{ desde: 1, id: 'pocion_curacion' },
	{ desde: 1, id: 'venda', cantidad: [2, 3] },
	{ desde: 1, id: 'hierba_curativa', cantidad: [1, 3] },
	{ desde: 1, id: 'antorcha' },
	{ desde: 1, id: 'flecha', cantidad: [8, 15] },
	// Los pergaminos (PERG-4 de `specs/archivo/mana-y-hechizos.md`): los fáciles desde el nivel 1, los demás después.
	{ desde: 1, id: 'pergamino_luz' as IdEntidad },
	{ desde: 1, id: 'pergamino_curar_heridas' as IdEntidad },
	{ desde: 1, id: 'pergamino_toque_marchito' as IdEntidad },
	{ desde: 2, id: 'pergamino_dardo_de_fuego' as IdEntidad },
	{ desde: 2, id: 'pergamino_ojos_de_gato' as IdEntidad },
	{ desde: 2, id: 'pergamino_piel_de_piedra' as IdEntidad },
	{ desde: 2, id: 'pergamino_aturdir' as IdEntidad },
	{ desde: 2, id: 'pergamino_debilitar' as IdEntidad },
	{ desde: 2, id: 'pergamino_velo_de_sombras' as IdEntidad },
	{ desde: 3, id: 'pergamino_rafaga_de_escarcha' as IdEntidad },
	{ desde: 3, id: 'pergamino_purificar' as IdEntidad },
	{ desde: 3, id: 'pergamino_temblor' as IdEntidad },
	{ desde: 3, id: 'pergamino_moldear_tierra' as IdEntidad },
	{ desde: 2, id: 'espada_corta' },
	{ desde: 2, id: 'escudo_madera' },
	{ desde: 2, id: 'armadura_cuero' },
	{ desde: 2, id: 'farol' },
	{ desde: 2, id: 'ganzua', cantidad: [1, 3] },
	{ desde: 2, id: 'antidoto' },
	{ desde: 3, id: 'espada_larga' },
	{ desde: 3, id: 'cota_malla' },
	{ desde: 3, id: 'arco_corto' },
	{ desde: 3, id: 'mochila_cuero' },
	// Los grimorios (CNH-4 de `specs/archivo/aprender-hechizos.md`), desde el nivel 3.
	{ desde: 3, id: 'grimorio_elementos' },
	{ desde: 3, id: 'grimorio_mente' },
	{ desde: 3, id: 'grimorio_tierra' },
	{ desde: 3, id: 'grimorio_sombra' },
	// Lo que abre las barreras mágicas (BMC-4 de `specs/archivo/barreras-magicas.md`), al final: el botín de antes no cambia.
	{ desde: 2, id: 'pergamino_romper_sello' },
	{ desde: 2, id: 'pocion_respirar_agua' },
	{ desde: 2, id: 'tonico_amargo' },
	{ desde: 3, id: 'pergamino_respirar_bajo_el_agua' },
	{ desde: 3, id: 'pergamino_calor_interior' },
	{ desde: 4, id: 'pergamino_moldear_piedra' },
	// La alquimia (MAGA-6 de `specs/archivo/contenido-magico.md`) y los items mágicos (MAGI-5), al final: el botín de antes no cambia.
	{ desde: 2, id: 'notas_alquimista' },
	{ desde: 2, id: 'pocion_mana' },
	...OBJETOS_MAGICOS,
];

/**
 * Un objeto mágico al azar (con el `RNG`) de los que corresponden al nivel (MAGL-2 de `specs/archivo/contenido-magico.md`): lo que guarda la
 * bóveda arcana. Antes del nivel 3, uno del 3.
 */
export function objetoMagico(nivel: number): ItemDelPlano {
	const posibles = OBJETOS_MAGICOS.filter(({ desde }) => desde <= Math.max(nivel, 3));
	return { id: RNG.getElementoRandom(posibles).id, cantidad: 1 };
}

/** `cuantos` items al azar (con el `RNG`) de los que corresponden al nivel, y monedas: 5 por nivel. */
export function botin(nivel: number, cuantos: number): ItemDelPlano[] {
	const posibles = BOTIN.filter(({ desde }) => desde <= nivel);
	const items: ItemDelPlano[] = [];
	for (let i = 0; i < cuantos; i++) {
		const { id, cantidad } = RNG.getElementoRandom(posibles);
		items.push({ id, cantidad: cantidad ? RNG.getRandomEntre(...cantidad) : 1 });
	}
	items.push({ id: 'moneda', cantidad: 5 * nivel });
	return items;
}
