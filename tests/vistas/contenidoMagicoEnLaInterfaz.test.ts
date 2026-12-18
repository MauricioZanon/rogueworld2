import Acciones from '../../src/entidades/acciones/Acciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { NOMBRES_DE_CATEGORIAS } from '../../src/vistas/gamescreen/controllers/controlCrafteo';
import { efectosParaElSidebar, POR_LO_PUESTO, textoDelEfecto } from '../../src/vistas/gamescreen/utils/describirEfecto';
import { NOMBRES_DE_RANURAS, RANURAS_EN_FRASE } from '../../src/vistas/gamescreen/utils/describirEquipo';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { textosDelLanzamiento } from '../../src/vistas/gamescreen/utils/mensajesDeMagia';
import { RegistroDeHechizos } from '../../src/entidades/magia/RegistroDeHechizos';
import { actorEn, excavarArea } from '../entidades/AI-states/mapaDePrueba';

/** La interfaz del contenido mágico (spec `specs/archivo/38-contenido-magico.md`, punto 5). */

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 6, 4);
});

describe('MAGU-1 a MAGU-4', () => {

	test('las ranuras nuevas | Neck y Ring', () => {
		expect([NOMBRES_DE_RANURAS.cuello, NOMBRES_DE_RANURAS.anillo]).toEqual(['Neck', 'Ring']);
		expect([RANURAS_EN_FRASE.cuello, RANURAS_EN_FRASE.anillo]).toEqual(['the neck', 'a finger']);
	});

	test('la descripción | lo que concede un anillo, lo que da una espada y el maná de una poción', () => {
		expect(describirItem(EntidadFactory.crearItem('ring_of_the_depths'), null)).toEqual(expect.arrayContaining([
			'Worn on a finger.', 'While worn: water breathing.',
		]));
		expect(describirItem(EntidadFactory.crearItem('flame_sword'), null)).toContain('While worn: magic light.');
		expect(describirItem(EntidadFactory.crearItem('mana_potion'), null)).toContain('Restores 15 mana.');
	});

	test('el sidebar | water breathing (worn) con el anillo puesto, y una sola vez si también lo tiene de un hechizo', () => {
		const jugador = actorEn('player', 2, 2);
		const anillo = agregarAlInventario(jugador, EntidadFactory.crearItem('ring_of_the_depths'));
		Acciones.equipar(jugador, anillo);

		const efectos = efectosParaElSidebar(jugador);
		expect(efectos.map(textoDelEfecto)).toEqual([`water breathing ${ POR_LO_PUESTO }`]);
		expect(efectos[0].descripcion).toContain('From the ring of the depths.');

		Efectos.aplicar(jugador, 'water_breathing');
		expect(efectosParaElSidebar(jugador).map(textoDelEfecto)).toEqual(['water breathing 10 min']);
	});

	test('la categoría de la alquimia | Alchemy', () => {
		expect(NOMBRES_DE_CATEGORIAS.alquimia).toBe('Alchemy');
	});

	test('la consola | lo que lanza un enemigo que se ve', () => {
		const jugador = actorEn('player', 2, 2);
		const chaman = actorEn('goblin_shaman', 5, 2);
		const lanzamiento = { actor: chaman, hechizo: RegistroDeHechizos.obtener('fire_dart'), exito: true };

		expect(textosDelLanzamiento(lanzamiento, jugador)).toEqual(['The goblin shaman casts fire dart.']);
	});

});
