import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS, ArchivoDeDatos } from '../../src/datos/index';
import { CATEGORIAS_DE_RECETAS } from '../../src/datos/esquemas/recetas';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { vistaDelCrafteo } from '../../src/entidades/crafteo/crafteo';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeSkills } from '../../src/entidades/skills/RegistroDeSkills';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { Stats } from '../../src/entidades/stats/stats';
import { Tipo } from '../../src/entidades/Tipos';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos de las recetas, las skills de crafteo y el ritmo (spec `specs/archivo/recetas-y-crafteo.md`, punto 1). */

const RECETA = {
	id: 'cosa_hecha',
	categoria: 'herramientas',
	resultado: { id: 'cuchillo_piedra' },
	componentes: [[{ id: 'piedra' }]],
	tiempo: 60,
};

/** Los datos del juego con una receta más (las demás quedan: el jugador y los libros las nombran). */
function cargarCon(receta: Record<string, unknown>): ReturnType<typeof cargarDefiniciones> {
	const archivos = ARCHIVOS_DE_DATOS.map((archivo) => JSON.parse(JSON.stringify(archivo)) as ArchivoDeDatos);
	(archivos.find(({ ruta }) => ruta === 'recetas.json').datos as unknown[]).push(receta);
	return cargarDefiniciones(archivos);
}

beforeEach(() => {
	EventManager.reiniciar();
});

describe('las recetas de los datos (RCD-1, RCD-2)', () => {

	test('cargan y quedan en el registro, en el orden de los datos y congeladas', () => {
		const ids = RegistroDeRecetas.todas().map(({ id }) => id);

		expect(ids).toEqual([
			'cuchillo_piedra', 'hacha_piedra', 'antorcha', 'fogata', 'carne_asada', 'venda', 'cataplasma_milenrama', 'arco_corto', 'flechas', 'armadura_cuero',
			// La ropa de abrigo (CLIN-5 de `specs/archivo/clima-y-temperatura.md`).
			'gorro_cuero', 'botas_cuero', 'pantalones_cuero', 'abrigo_piel',
			// Las mochilas (CTX-3 de `specs/archivo/contenedores.md`).
			'bolsa_fibra', 'mochila_cuero',
			// Construcción y herrería (spec `specs/archivo/construccion-y-muebles.md`, punto 5).
			'martillo_piedra', 'empalizada', 'pared_madera', 'puerta', 'cama', 'cofre', 'banco_trabajo', 'horno', 'lingote_hierro', 'yunque', 'clavos', 'martillo',
			'hacha', 'pico', 'espada_corta', 'escudo_madera',
			// La alquimia (MAGA-4 y MAGA-5 de `specs/archivo/contenido-magico.md`).
			'mesa_alquimia', 'pocion_curacion', 'antidoto', 'tonico_amargo', 'pocion_mana', 'pocion_calor', 'pocion_respirar_agua',
		]);
		expect(Object.isFrozen(RegistroDeRecetas.obtener('antorcha').componentes[1])).toBe(true);
		expect(RegistroDeRecetas.existe('fogata')).toBe(true);
		expect(() => RegistroDeRecetas.obtener('nada')).toThrow('Receta desconocida: nada');
	});

	test('una receta válida | carga', () => {
		expect(() => cargarCon(RECETA)).not.toThrow();
		expect(cargarCon(RECETA).recetas).toContainEqual(RECETA);
	});

	test.each([
		['un resultado que no existe', { resultado: { id: 'espada_de_luz' } }, /recetas\.json: cosa_hecha: resultado\.id: no existe: espada_de_luz/],
		['un resultado que es un actor', { resultado: { id: 'goblin' } }, /cosa_hecha: resultado\.id: goblin no es un item, una feature ni un terreno/],
		['un componente que es un terreno', { componentes: [[{ id: 'piedra' }, { id: 'pared_tierra' }]] }, /cosa_hecha: componentes\.0\.1\.id: pared_tierra no es un item/],
		['un componente abstracto', { componentes: [[{ id: 'cadaver' }]] }, /cosa_hecha: componentes\.0\.0\.id: cadaver es abstracta/],
		['una feature cercana que no existe', { cerca: ['forja_magica'] }, /cosa_hecha: cerca\.0: no existe: forja_magica/],
		['una feature cercana que es un item', { cerca: ['piedra'] }, /cosa_hecha: cerca\.0: piedra no es una feature/],
		['una skill que no es de crafteo', { skill: 'recoleccion' }, /cosa_hecha: skill: recoleccion no es una skill de crafteo/],
		['una skill que no existe', { skill: 'alquimia' }, /cosa_hecha: skill: no existe la skill: alquimia/],
		['un nivel sin skill', { nivel: 1 }, /cosa_hecha: nivel: pide una skill/],
		['sin componentes', { componentes: [] }, /cosa_hecha: componentes: tiene que gastar algo/],
		['un componente sin alternativas', { componentes: [[]] }, /cosa_hecha: componentes\.0: cada componente tiene que tener al menos una alternativa/],
		['una categoría desconocida', { categoria: 'magia' }, /cosa_hecha: categoria: categoría desconocida: magia/],
		['una cualidad desconocida', { herramientas: [{ cualidad: 'SERRAR' }] }, /cosa_hecha: herramientas\.0\.cualidad/],
		['un tiempo de 0', { tiempo: 0 }, /cosa_hecha: tiempo/],
		['un campo desconocido', { tiempoo: 5 }, /cosa_hecha/],
	])('una receta con %s | no carga y el error lo dice', (_caso, campos, error) => {
		expect(() => cargarCon({ ...RECETA, ...campos })).toThrow(error);
	});

	test('una receta que da 5 de un item no apilable | no carga', () => {
		expect(() => cargarCon({ ...RECETA, resultado: { id: 'cuchillo_piedra', cantidad: 5 } }))
			.toThrow(/cosa_hecha: resultado\.cantidad: cuchillo_piedra no es apilable/);
	});

	test('una receta que da 2 muros de madera | no carga: un terreno sale de a uno (COND-1)', () => {
		expect(() => cargarCon({ ...RECETA, resultado: { id: 'pared_madera', cantidad: 2 } }))
			.toThrow(/cosa_hecha: resultado\.cantidad: pared_madera es un terreno/);
	});

	test('una receta que da 2 fogatas | no carga: una feature sale de a una', () => {
		expect(() => cargarCon({ ...RECETA, resultado: { id: 'fogata', cantidad: 2 } }))
			.toThrow(/cosa_hecha: resultado\.cantidad: fogata es una feature/);
	});

	test('dos recetas con el mismo id | no cargan', () => {
		const archivos = ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'recetas.json');

		expect(() => cargarDefiniciones([...archivos, { ruta: 'recetas.json', datos: [RECETA, RECETA] }])).toThrow(/cosa_hecha: id repetido/);
	});

	test('cada receta da un item, una feature o un terreno, y gasta items', () => {
		RegistroDeRecetas.todas().forEach((receta) => {
			expect([Tipo.ITEM, Tipo.FEATURE, Tipo.TERRENO]).toContain(Definiciones.obtener(receta.resultado.id).tipo);
			receta.componentes.flat().forEach(({ id }) => expect(Definiciones.obtener(id).tipo).toBe(Tipo.ITEM));
		});
	});

});

describe('las skills de crafteo y el ritmo (RCD-3, RCD-4, CRC-1)', () => {

	test.each([
		['carpinteria', 'woodworking'],
		['sastreria', 'tailoring'],
		['cocina', 'cooking'],
		['herbolaria', 'herbalism'],
	])('%s | es de crafteo, se llama %s y suma 10 al ritmo de crafteo por nivel', (id, nombre) => {
		const skill = RegistroDeSkills.obtener(id);

		expect(skill).toMatchObject({ nombre, aplica: 'crafteo', porNivel: [{ stat: 'ritmoDeCrafteo', valor: 10 }] });
	});

	test('el ritmo de crafteo | es 100 sin práctica', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');

		expect(Stats.valor(jugador, 'ritmoDeCrafteo')).toBe(100);
	});

	test('con carpintería en el nivel 2 | es 120 en una receta de carpintería y 100 en una de cocina o fuera de una receta', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');
		jugador.skills = { carpinteria: experienciaParaNivel(2) };

		expect(Stats.valor(vistaDelCrafteo(jugador, RegistroDeRecetas.obtener('hacha_piedra')), 'ritmoDeCrafteo')).toBe(120);
		expect(Stats.valor(vistaDelCrafteo(jugador, RegistroDeRecetas.obtener('carne_asada')), 'ritmoDeCrafteo')).toBe(100);
		expect(Stats.valor(vistaDelCrafteo(jugador, RegistroDeRecetas.obtener('fogata')), 'ritmoDeCrafteo')).toBe(100);
		expect(Stats.valor(jugador, 'ritmoDeCrafteo')).toBe(100);
	});

});

describe('el contenido (CRC-2, CRC-3)', () => {

	test('lo que da el claro inicial | alcanza para el cuchillo de piedra y, con él, para el hacha de piedra', () => {
		// En el claro hay piedras sueltas, ramas caídas, pasto y un hacha (que corta el pasto: fibra).
		const da = (id: string): string[] => Definiciones.obtener(id).recoleccion.da.map((item: { id: string }) => item.id);
		const pasto = Definiciones.obtener('piso_pasto').recoleccion;
		expect(da('piedras_sueltas')).toContain('piedra');
		expect(da('ramas_caidas')).toContain('rama');
		expect(da('piso_pasto')).toContain('fibra');
		expect(Definiciones.obtener('hacha').cualidades[pasto.herramienta.cualidad]).toBeGreaterThanOrEqual(pasto.herramienta.nivel);

		const materiales = new Set(['piedra', 'rama', 'fibra']);
		['cuchillo_piedra', 'hacha_piedra'].forEach((id) => {
			const receta = RegistroDeRecetas.obtener(id);
			receta.componentes.forEach((alternativas) => expect(alternativas.some((alternativa) => materiales.has(alternativa.id))).toBe(true));
			expect(receta.nivel ?? 0).toBe(0);
		});
		expect(RegistroDeRecetas.obtener('cuchillo_piedra').herramientas).toBeUndefined();
		expect(RegistroDeRecetas.obtener('hacha_piedra').herramientas).toEqual([{ cualidad: 'CORTAR' }]);
		expect(Definiciones.obtener('cuchillo_piedra').cualidades.CORTAR).toBe(1);
	});

	test('cada categoría tiene al menos una receta', () => {
		CATEGORIAS_DE_RECETAS.forEach((categoria) => {
			expect(RegistroDeRecetas.todas().some((receta) => receta.categoria === categoria)).toBe(true);
		});
	});

	test('cada skill de crafteo tiene al menos una receta', () => {
		RegistroDeSkills.todas().filter(({ aplica }) => aplica === 'crafteo').forEach(({ id }) => {
			expect(RegistroDeRecetas.todas().some((receta) => receta.skill === id)).toBe(true);
		});
	});

	test('las herramientas de piedra | cortan, y el hacha de piedra tala peor que el hacha', () => {
		expect(Definiciones.obtener('cuchillo_piedra').cualidades).toEqual({ CORTAR: 1 });
		expect(Definiciones.obtener('hacha_piedra').cualidades).toEqual({ TALAR: 1, CORTAR: 1 });
		expect(Definiciones.obtener('hacha').cualidades.TALAR).toBeGreaterThan(Definiciones.obtener('hacha_piedra').cualidades.TALAR);
	});

	test('la carne asada | quita más hambre que la cruda y tarda más en pudrirse', () => {
		const asada = Definiciones.obtener('carne_asada');
		const cruda = Definiciones.obtener('carne_cruda');

		expect(asada.usoComp.alivia.hambre).toBeGreaterThan(cruda.usoComp.alivia.hambre);
		expect(asada.perecedero).toBeGreaterThan(cruda.perecedero);
	});

	test('la cataplasma | quita el sangrado, la herida y la infección, y aplica regeneración', () => {
		const { usoComp } = Definiciones.obtener('cataplasma_milenrama');

		expect(usoComp.quitaEfectos).toEqual(expect.arrayContaining(['sangrado', 'herida', 'infeccion']));
		expect(usoComp.efectos).toEqual(['regeneracion']);
	});

	test('el arco y la armadura de cuero | piden nivel 1 de su skill', () => {
		expect(RegistroDeRecetas.obtener('arco_corto')).toMatchObject({ skill: 'carpinteria', nivel: 1 });
		expect(RegistroDeRecetas.obtener('armadura_cuero')).toMatchObject({ skill: 'sastreria', nivel: 1 });
	});

	test('las flechas | salen de a 5', () => {
		expect(RegistroDeRecetas.obtener('flechas').resultado).toEqual({ id: 'flecha', cantidad: 5 });
	});

});
