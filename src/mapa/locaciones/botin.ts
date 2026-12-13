import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { ItemDelPlano } from './plano';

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
];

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
