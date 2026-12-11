import Entidad from '../../../entidades/Entidad';
import { ATRIBUTOS, ParteDeStat, Stat, Stats } from '../../../entidades/stats/stats';
import { StatMostrado } from '../../../store/store';

/** Cómo se llama cada stat al explicarlo. En el sidebar, los atributos se muestran con su sigla (`STR`). */
export const NOMBRES_DE_STATS: Record<Stat, string> = {
	STR: 'Strength',
	DEX: 'Dexterity',
	INT: 'Intelligence',
	CUN: 'Cunning',
	WIS: 'Wisdom',
	CON: 'Constitution',
	saludMaxima: 'Max health',
	pesoMaximo: 'Max weight',
	velocidad: 'Speed',
	rangoVision: 'Vision',
	visionEnLaOscuridad: 'Dark vision',
	punteria: 'Accuracy',
	esquiva: 'Dodge',
	armadura: 'Armor',
	critico: 'Critical',
	aprendizaje: 'Learning',
	ritmoDeRecoleccion: 'Gathering speed',
	forzarCerraduras: 'Lockpicking',
	ritmoDeCrafteo: 'Crafting speed',
};

/** De dónde sale el valor del stat, en una línea: `Fuerza 12: base 10, +2 (fuerza de gigante), ×1.5 (bendecido)`. */
export function describirStat(entidad: Entidad, stat: Stat): string {
	const { valor, partes } = Stats.explicar(entidad, stat);
	return `${ NOMBRES_DE_STATS[stat] } ${ valor }: ${ partes.map(describirParte).join(', ') }`;
}

/** Los seis atributos del jugador, como los muestra el sidebar. */
export function statsParaElSidebar(entidad: Entidad): StatMostrado[] {
	return ATRIBUTOS.map((stat) => {
		const { valor, base } = Stats.explicar(entidad, stat);
		return { stat, valor, base, explicacion: describirStat(entidad, stat) };
	});
}

/** Un stat modificado se marca con un símbolo, no solo con el color: `▲` si subió, `▼` si bajó. */
export function marcaDeCambio({ valor, base }: Pick<StatMostrado, 'valor' | 'base'>): '▲' | '▼' | '' {
	if (valor > base) return '▲';
	if (valor < base) return '▼';
	return '';
}

function describirParte(parte: ParteDeStat): string {
	switch (parte.tipo) {
		case 'base':
			return parte.descripcion;
		case 'suma':
			return `${ parte.valor < 0 ? '-' : '+' }${ numero(Math.abs(parte.valor)) } (${ parte.nombre })`;
		case 'multiplicador':
			return `×${ numero(parte.valor) } (${ parte.nombre })`;
		case 'minimo':
			return `no lower than ${ parte.valor }`;
	}
}

/** Sin decimales de más: 1.5, no 1.5000000001. */
function numero(valor: number): string {
	return String(Math.round(valor * 100) / 100);
}
