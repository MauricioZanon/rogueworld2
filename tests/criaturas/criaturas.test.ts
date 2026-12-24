import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import { NIVEL_MAXIMO } from '../../src/mapa/nivelDelMundo';
import { aceptaNivel } from '../../src/datos/esquemas/niveles';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { estaOculto } from '../../src/entidades/AI-states/emboscada';
import { debeHuir } from '../../src/entidades/AI-states/reflejos';
import { resolverAtaque } from '../../src/entidades/combate';
import { nombreConOficio } from '../../src/entidades/conversacion';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { itemEn, itemsEquipados, ponerEquipo } from '../../src/entidades/equipo';
import { sonEnemigos } from '../../src/entidades/Facciones';
import { nivelDeEncumbrance } from '../../src/entidades/inventario';
import { MULTIPLICADOR_DE_VIDA_DE_JEFE } from '../../src/entidades/jefes';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import { puedePisar } from '../../src/entidades/transitabilidad';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { encuentro, grupo } from '../../src/mapa/locaciones/encuentros';
import { FABRICAS } from '../../src/mapa/locaciones/fabricas';
import { crearHabitante } from '../../src/mapa/locaciones/habitantes';
import { RegistroDeEncuentros } from '../../src/mapa/locaciones/RegistroDeEncuentros';
import Mapa from '../../src/mapa/Mapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { casiMuerto } from '../cuerpoDePrueba';
import { dadosFijos } from '../dadosFijos';
import { yaLoDescubrio } from '../sigiloDePrueba';
import { actorEn, conVida, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';

/** Las criaturas, los jefes y dónde aparecen (spec `specs/archivo/61-criaturas.md`, puntos 2 a 7). */

const CRIATURAS = {
	goblins: ['goblin_scout', 'hobgoblin', 'war_wolf', 'goblin_warchief'],
	bandits: ['bandit_ambusher', 'bandit_veteran', 'deserter_knight', 'bandit_captain'],
	undead: ['skeleton_warrior', 'ghoul', 'wraith', 'barrow_lord'],
	predators: ['giant_boar', 'dire_wolf', 'night_stalker', 'cave_bear', 'wyvern', 'cave_crawler', 'spider_queen', 'deep_lurker', 'giant_leech', 'bog_troll'],
	troglodytes: ['troglodyte', 'troglodyte_shaman'],
	constructs: ['rune_golem'],
};
const JEFES = ['goblin_warchief', 'bandit_captain', 'barrow_lord', 'spider_queen'];
const TODAS = Object.values(CRIATURAS).flat() as IdEntidad[];

const crear = (id: string): Actor => EntidadFactory.crearEntidad(id as IdEntidad);
const contar = (ids: string[], id: string): number => ids.filter((otro) => otro === id).length;

beforeEach(() => {
	RNG.setSemilla('criaturas');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
});
afterEach(() => {
	usarLuzNatural(null);
	jest.restoreAllMocks();
});

describe('los datos (CRF, CRN, CRB, CRS)', () => {

	test.each(Object.entries(CRIATURAS))('%s | cada una de su facción, con una descripción y enemiga del jugador', (faccion, ids) => {
		const jugador = crear('player');
		ids.forEach((id) => {
			const criatura = crear(id);
			expect([id, criatura.faccion]).toEqual([id, faccion]);
			expect(Definiciones.obtener(id).descripcion).toBeTruthy();
			expect([id, sonEnemigos(criatura, jugador)]).toEqual([id, true]);
		});
	});

	test.each(TODAS)('%s | empieza con toda su vida y no carga de más con lo que lleva puesto', (id) => {
		const criatura = crear(id);
		expect(criatura.statsComp.salud.actual).toBe(Stats.valor(criatura, 'saludMaxima'));
		expect(nivelDeEncumbrance(criatura)).toBe('normal');
		const { equipoInicial = [] } = Definiciones.obtener(id).inventarioComp ?? {};
		expect(itemsEquipados(criatura).map((item) => item.id).sort()).toEqual([...equipoInicial].sort());
	});

	test.each([...CRIATURAS.goblins, ...CRIATURAS.bandits, ...CRIATURAS.undead].filter((id) => id !== 'war_wolf'))('%s | tiene su botín', (id) => {
		const { botin, jefe } = Definiciones.obtener(id);
		expect(botin ?? jefe?.botin).toBeDefined();
	});

	test.each(CRIATURAS.predators.filter((id) => !['cave_crawler', 'spider_queen', 'giant_leech', 'bog_troll', 'deep_lurker'].includes(id)))(
		'%s | deja un cadáver que da carne, cuero, hueso y tendón', (id) => {
			const recoleccion = Definiciones.obtener(crear(id).cadaver).recoleccion;
			const { da } = Array.isArray(recoleccion) ? recoleccion[0] : recoleccion;
			expect(da.map((item: { id: string }) => item.id).sort()).toEqual(['bone', 'chunk_of_raw_meat', 'hide', 'sinew']);
		}
	);

	test('los no muertos | incansables y con NO_MUERTO', () => {
		CRIATURAS.undead.forEach((id) => {
			expect(crear(id).aiComp.incansable).toBe(true);
			expect(crear(id).flags.has('NO_MUERTO')).toBe(true);
		});
	});

	test('las facciones nuevas (CRS-1) | hostiles con todos, y no se las puede ganar', () => {
		(['troglodyte', 'rune_golem']).forEach((id) => {
			['player', 'goblin', 'bandit', 'zombie', 'wolf', 'guard', id === 'troglodyte' ? 'rune_golem' : 'troglodyte'].forEach((otro) => {
				expect([id, otro, sonEnemigos(crear(id), crear(otro))]).toEqual([id, otro, true]);
			});
		});
		expect(sonEnemigos(crear('troglodyte'), crear('troglodyte_shaman'))).toBe(false);
	});

	test('el gólem rúnico | un cuarto de un espadazo y todo un martillazo', () => {
		const golem = crear('rune_golem');
		const golpe = (arma: string): number => {
			const atacante = crear('player');
			ponerEquipo(atacante, EntidadFactory.crearItem(arma as IdEntidad));
			const { daño, absorbido } = resolverAtaque(atacante, golem, dadosFijos({ tirada: 12 }));
			return daño + absorbido;
		};
		expect(golpe('long_sword')).toBe(3);
		expect(golpe('war_hammer')).toBe(12);
	});

	test('el acechador nocturno | de noche espera oculto', () => {
		expect(estaOculto(crear('night_stalker'))).toBe(true);
		expect(crear('night_stalker').aiComp.horario).toBe('noche');
	});

	test('la sanguijuela y el del lago | solo andan por el agua', () => {
		['giant_leech', 'deep_lurker'].forEach((id) => {
			expect(puedePisar(crear(id), EntidadFactory.obtenerDefinicion('shallow_water'))).toBe(true);
			expect(puedePisar(crear(id), EntidadFactory.obtenerDefinicion('deep_water'))).toBe(true);
			expect(puedePisar(crear(id), EntidadFactory.obtenerDefinicion('grass_floor'))).toBe(false);
		});
	});

});

describe('los jefes (CRJ)', () => {

	test.each(JEFES)('%s | el doble de vida que su definición, con nombre propio', (id) => {
		const jefe = crear(id);
		const vida = Stats.valor(jefe, 'CON') * 5 * MULTIPLICADOR_DE_VIDA_DE_JEFE;
		expect(Stats.valor(jefe, 'saludMaxima')).toBe(vida);
		expect(jefe.statsComp.salud.actual).toBe(vida);
		expect(jefe.nombrePropio).toBe(Definiciones.obtener(id).jefe.nombre);
	});

	test('el nombre | Skarra Bonegrinder, the goblin warchief', () => {
		expect(nombreConOficio(crear('goblin_warchief'))).toBe('Skarra Bonegrinder, the goblin warchief');
	});

	test('con poca vida | el caudillo no huye; un hobgoblin sí', () => {
		expect(debeHuir(conVida(crear('goblin_warchief'), 1))).toBe(false);
		expect(debeHuir(conVida(crear('hobgoblin'), 1))).toBe(true);
	});

	test('al morir | deja su botín y emite muerte con jefe: true', () => {
		usarLuzNatural(() => 1);
		excavarArea(0, 0, 10, 6);
		const jugador = actorEn('player', 2, 3);
		const caudillo = crearHabitante('goblin_warchief' as IdEntidad, 5);
		const llevaba = [...caudillo.inventarioComp.items, ...itemsEquipados(caudillo)].map(({ idInstancia }) => idInstancia);
		const inicial = crear('goblin_warchief');
		expect(llevaba.length).toBeGreaterThan(inicial.inventarioComp.items.length + itemsEquipados(inicial).length);
		tile(3, 3).actor = caudillo;
		casiMuerto(caudillo);
		const muertes: unknown[] = [];
		Eventos.suscribir('muerte', (datos) => muertes.push(datos));

		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 20 }));

		expect(muertes).toEqual([expect.objectContaining({ objetivo: caudillo, jefe: true })]);
		expect(tile(3, 3).items.map(({ idInstancia }) => idInstancia)).toEqual(expect.arrayContaining(llevaba));
	});

	test('uno que no es jefe | muerte sin jefe', () => {
		excavarArea(0, 0, 10, 6);
		const jugador = actorEn('player', 2, 3);
		casiMuerto(actorEn('goblin', 3, 3));
		const muertes: object[] = [];
		Eventos.suscribir('muerte', (datos) => muertes.push(datos));
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 20 }));
		expect(muertes[0]).not.toHaveProperty('jefe');
	});

	test('el señor del túmulo | deja la espada de escarcha', () => {
		expect(itemEn(crear('barrow_lord'), 'manoPrincipal').id).toBe('frost_blade');
	});

	test('guardar y cargar | la vida, el nombre y que no huye', () => {
		const caudillo = conVida(crear('goblin_warchief'), 30);
		const otro = deserializar(JSON.parse(JSON.stringify(serializar(caudillo))));
		expect(otro.statsComp.salud.actual).toBe(30);
		expect(Stats.valor(otro, 'saludMaxima')).toBe(Stats.valor(caudillo, 'saludMaxima'));
		expect(otro.nombrePropio).toBe('Skarra Bonegrinder');
	});

	test('una tabla que no existe en su botín | no carga y el error la nombra', () => {
		const datos = JSON.parse(JSON.stringify(ARCHIVOS_DE_DATOS)) as { ruta: string, datos: { id: string, jefe?: object }[] }[];
		datos.find(({ ruta }) => ruta === 'actores.json').datos.find(({ id }) => id === 'spider_queen').jefe = { nombre: 'X', botin: { tabla: 'nothing', cuantos: 1 } };
		expect(() => cargarDefiniciones(datos)).toThrow('spider_queen: jefe.botin.tabla: no existe la tabla: nothing');
	});

});

describe('dónde aparecen (CRE-1, CRE-2)', () => {

	const niveles = Array.from({ length: NIVEL_MAXIMO }, (_, i) => i + 1);

	test.each(['goblins', 'bandits', 'undead', 'predators', 'troglodytes', 'constructs'])('%s | un grupo en cada nivel', (faccion) => {
		niveles.forEach((nivel) => expect(encuentro(faccion, nivel).length).toBeGreaterThan(0));
	});

	test('los goblins | en el 3, hobgoblins y lobos de guerra; en el 6, más, y el caudillo si se pide un jefe', () => {
		expect(encuentro('goblins', 1)).not.toContain('hobgoblin');
		expect(encuentro('goblins', 3)).toEqual(expect.arrayContaining(['hobgoblin', 'war_wolf']));
		expect(contar(encuentro('goblins', 6), 'hobgoblin')).toBeGreaterThan(contar(encuentro('goblins', 3), 'hobgoblin'));
		expect(encuentro('goblins', 6)).not.toContain('goblin_warchief');
		const conJefe = encuentro('goblins', 6, undefined, 'jefe');
		expect(conJefe[0]).toBe('goblin_warchief');
		expect(contar(conJefe, 'goblin_warchief')).toBe(1);
	});

	test('un campamento de bandidos | de nivel 5, con veteranos o caballeros y un capitán; de nivel 7, con caballeros; de 3, sin jefe', () => {
		const campamento = (nivel: number): string[] => {
			reiniciarEstadoDePartida();
			FABRICAS.campamento({ centro: { cx: 20, cy: 20, cz: 0, tx: 12, ty: 12 }, nivel, faccion: 'bandits' });
			return EventManager.obtenerActores().map(({ id }) => id);
		};
		expect(campamento(5).some((id) => id === 'bandit_veteran' || id === 'deserter_knight')).toBe(true);
		expect(contar(campamento(5), 'bandit_captain')).toBe(1);
		expect(campamento(7)).toContain('deserter_knight');
		expect(campamento(3)).not.toContain('bandit_captain');
	});

	test('un grupo unico | solo por su id, con su jefe primero; la facción no lo elige', () => {
		expect(grupo('barrow_court', 6)[0]).toBe('barrow_lord');
		expect(contar(grupo('barrow_court', 6), 'skeleton_warrior')).toBeGreaterThan(2);
		expect(grupo('spider_queens_brood', 5)).toEqual(['spider_queen', ...Array.from({ length: 4 }, () => 'giant_spider')]);
		const deLaFaccion = Array.from({ length: 300 }, () => [...encuentro('undead', 6), ...encuentro('undead', 6, undefined, 'jefe')]).flat();
		expect(deLaFaccion).not.toContain('barrow_lord');
		expect(() => grupo('nobody', 1)).toThrow('Grupo de enemigos desconocido: nobody');
	});

	test('todas las criaturas | aparecen en un grupo o en la fauna, también la del subsuelo (SUH-1 de `specs/archivo/63-subsuelo-profundo.md`)', () => {
		const enGrupos = RegistroDeEncuentros.todos().flatMap(({ jefe, miembros }) => [jefe, ...miembros.map(({ id }) => id)]);
		const enLaFauna = [...RegistroDeBiomas.todos(), ...RegistroDeBiomas.delSubsuelo()].flatMap(({ fauna }) => fauna?.especies ?? []).map(({ id }) => id);
		expect(TODAS.filter((id) => !enGrupos.includes(id) && !enLaFauna.includes(id))).toEqual([]);
	});

	test.each([
		['forest', 4, ['giant_boar', 'night_stalker']],
		['tundra', 5, ['dire_wolf']],
		['swamp', 2, ['giant_leech']],
		['swamp', 5, ['night_stalker', 'bog_troll']],
		['mountains', 6, ['dire_wolf', 'cave_bear']],
		['mountains', 8, ['wyvern']],
	])('la fauna de %s en el nivel %i | %j', (bioma, nivel, esperadas) => {
		const ids = RegistroDeBiomas.obtener(bioma).fauna.especies.filter((especie) => aceptaNivel(especie.niveles, nivel)).map(({ id }) => id);
		expect(ids).toEqual(expect.arrayContaining(esperadas));
		const enElUno = RegistroDeBiomas.obtener(bioma).fauna.especies.filter((especie) => aceptaNivel(especie.niveles, 1)).map(({ id }) => id);
		esperadas.filter((id) => id !== 'giant_leech').forEach((id) => expect(enElUno).not.toContain(id));
	});

});

describe('en el mapa', () => {

	test('el jugador se cruza con el espectro | lo golpea con acero y casi no le hace nada', () => {
		usarLuzNatural(() => 1);
		excavarArea(0, 0, 10, 6);
		const jugador = actorEn('player', 2, 3);
		ponerEquipo(jugador, EntidadFactory.crearItem('long_sword' as IdEntidad));
		const espectro = actorEn('wraith' as IdEntidad, 3, 3);
		calcularFOV(jugador);
		yaLoDescubrio(espectro);
		const antes = espectro.statsComp.salud.actual;
		Acciones.atacar(jugador, Mapa.obtenerTile(espectro.posicion), dadosFijos({ tirada: 10 }));
		expect(antes - espectro.statsComp.salud.actual).toBe(2);
		expect(jugador.rasgosDescubiertos).toEqual({ wraith: ['soloLoDaña'] });
	});

});
