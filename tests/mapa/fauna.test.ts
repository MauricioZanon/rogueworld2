import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import { ESTE, NORTE, OESTE, SUR } from '../../src/mapa/Direcciones';
import { biomaDelChunk } from '../../src/mapa/biomas/biomas';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import { grupoDelChunk, poblar } from '../../src/mapa/fauna/Fauna';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, PosicionLocal } from '../../src/mapa/Posicion';
import { CHUNKS_POR_NIVEL, nivelDelMundo } from '../../src/mapa/nivelDelMundo';
import { RegistroDeFauna } from '../../src/mapa/registroDeFauna';
import { serializarChunks } from '../../src/mapa/serializacionMapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** La fauna en el mundo (spec `specs/archivo/18-fauna-y-caza.md`, punto 5). */

/** Los chunks de la zona activa: un cuadrado de lado 2 × radio + 1. */
const CHUNKS_ACTIVOS = ((2 * EventManager.RADIO_DE_SIMULACION) + 1) ** 2;

/** La `distanciaMinima` de los lobos en `biomas.json` (NVA-2 de `specs/archivo/57-niveles-del-mundo.md`). */
const DISTANCIA_DE_LOS_LOBOS = 3;

function animales(): Entidad[] {
	return EventManager.obtenerActores().filter((actor) => actor.flags.has('ANIMAL'));
}

function distanciaAlInicio({ cx, cy }: ChunkPos): number {
	return Math.max(Math.abs(cx), Math.abs(cy));
}

function partidaNueva(semilla = 'fauna'): Actor {
	RNG.setSemilla(semilla);
	comenzarNuevaPartida();
	const jugador = useStore.getState().player as Actor;
	// Que no muera en los turnos del test: los lobos lo atacan.
	Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'CON', tipo: 'suma', valor: 200 });
	jugador.statsComp.salud.actual = Stats.valor(jugador, 'saludMaxima');
	return jugador;
}

/** Lleva al jugador al tile libre más cercano a esa posición, en su turno (como si hubiera caminado hasta ahí). */
function llevarA(jugador: Actor, posicion: PosicionLocal): void {
	const destino = Mapa.buscarTileLibreCercano(posicion);
	EventManager.avanzar();
	EventManager.accionDelJugador(() => {
		Mapa.obtenerTile(jugador.posicion).actor = null;
		destino.actor = jugador;
		return true;
	});
	EventManager.avanzar();
}

const DIRECCIONES = [NORTE, ESTE, SUR, OESTE];

function jugarTurnos(desde: number, cantidad: number): void {
	for (let i = desde; i < desde + cantidad; i++) {
		EventManager.avanzar();
		EventManager.accionDelJugador((jugador) => (i % 2 === 0 ? Acciones.esperar(jugador) : Acciones.bump(jugador, DIRECCIONES[i % DIRECCIONES.length])));
	}
	EventManager.avanzar();
}

function foto(): unknown {
	return {
		actores: EventManager.obtenerActores().map(serializar),
		chunks: serializarChunks(),
		poblados: RegistroDeFauna.todos(),
		transcurrido: Tiempo.obtenerTranscurrido(),
		rng: RNG.getRandom(),
	};
}

beforeEach(() => {
	Eventos.reiniciar();
});

describe('el grupo de un chunk (FAUM-1)', () => {

	test('el chunk del inicio y los del subsuelo | no tienen', () => {
		RNG.setSemilla('fauna');

		expect(grupoDelChunk({ cx: 0, cy: 0, cz: 0 })).toBeNull();
		for (let cx = -5; cx <= 5; cx++) {
			expect(grupoDelChunk({ cx, cy: 2, cz: 1 })).toBeNull();
		}
	});

	test('pedirlo dos veces | da lo mismo y no consume el RNG', () => {
		RNG.setSemilla('fauna');
		const antes = RNG.obtenerEstado();
		const primera = Array.from({ length: 20 }, (_, i) => grupoDelChunk({ cx: i - 10, cy: 7, cz: 0 }));
		const segunda = Array.from({ length: 20 }, (_, i) => grupoDelChunk({ cx: i - 10, cy: 7, cz: 0 }));

		expect(segunda).toEqual(primera);
		expect(RNG.obtenerEstado()).toEqual(antes);
	});
	test('sobre muchos chunks | cada grupo es de una especie de su bioma, con una cantidad en su rango, y la chance de grupo es la del bioma', () => {
		RNG.setSemilla('fauna');
		const porBioma = new Map<string, { chunks: number; conGrupo: number }>();
		for (let cx = -40; cx <= 40; cx++) {
			for (let cy = -40; cy <= 40; cy++) {
				if (distanciaAlInicio({ cx, cy, cz: 0 }) < DISTANCIA_DE_LOS_LOBOS) continue;
				const bioma = biomaDelChunk({ cx, cy, cz: 0 });
				const conteo = porBioma.get(bioma.id) ?? { chunks: 0, conGrupo: 0 };
				conteo.chunks++;
				porBioma.set(bioma.id, conteo);
				const grupo = grupoDelChunk({ cx, cy, cz: 0 });
				if (!grupo) continue;
				conteo.conGrupo++;
				const nivel = nivelDelMundo({ cx, cy, cz: 0 });
				const especie = bioma.fauna.especies.find(({ id, niveles }) => id === grupo.id && nivel >= (niveles?.min ?? 1) && nivel <= (niveles?.max ?? Infinity));
				expect(especie).toBeDefined();
				const { min, max } = typeof especie.cantidad === 'number' ? { min: especie.cantidad, max: especie.cantidad } : especie.cantidad;
				expect(grupo.cantidad).toBeGreaterThanOrEqual(min);
				expect(grupo.cantidad).toBeLessThanOrEqual(max);
				expect(grupo.centro).toMatchObject({ cx, cy, cz: 0 });
			}
		}

		// El lago solo tiene peces (TRAC-4 de `specs/archivo/36-transitabilidad-por-actor.md`).
		expect(RegistroDeBiomas.todos().find(({ id }) => id === 'lake')?.fauna?.especies.map(({ id }) => id)).toEqual(['fish']);
		const conFauna = RegistroDeBiomas.todos().filter((bioma) => bioma.fauna && (porBioma.get(bioma.id)?.chunks ?? 0) >= 200);
		expect(conFauna.length).toBeGreaterThan(3);
		conFauna.forEach((bioma) => {
			const { chunks, conGrupo } = porBioma.get(bioma.id);
			expect(Math.abs((conGrupo / chunks) - bioma.fauna.chance)).toBeLessThan(0.07);
		});
	});

	test('sobre muchos chunks de la pradera | los pesos de las especies se cumplen', () => {
		RNG.setSemilla('fauna');
		const porEspecie = new Map<string, number>();
		let conGrupo = 0;
		for (let cx = -60; cx <= 60; cx++) {
			for (let cy = -60; cy <= 60; cy++) {
				if (distanciaAlInicio({ cx, cy, cz: 0 }) < CHUNKS_POR_NIVEL) continue;
				if (biomaDelChunk({ cx, cy, cz: 0 }).id !== 'meadow') continue;
				const grupo = grupoDelChunk({ cx, cy, cz: 0 });
				if (!grupo) continue;
				conGrupo++;
				porEspecie.set(grupo.id, (porEspecie.get(grupo.id) ?? 0) + 1);
			}
		}

		const { especies } = RegistroDeBiomas.obtener('meadow').fauna;
		const pesoTotal = especies.reduce((total, especie) => total + especie.peso, 0);
		expect(conGrupo).toBeGreaterThan(300);
		especies.forEach(({ id, peso }) => {
			expect(Math.abs(((porEspecie.get(id) ?? 0) / conGrupo) - (peso / pesoTotal))).toBeLessThan(0.05);
		});
	});

	test('cerca del inicio | nunca hay depredadores', () => {
		const cerca = DISTANCIA_DE_LOS_LOBOS - 1;
		for (const semilla of ['a', 'b', 'c', 'd', 'e']) {
			RNG.setSemilla(semilla);
			for (let cx = -cerca; cx <= cerca; cx++) {
				for (let cy = -cerca; cy <= cerca; cy++) {
					const grupo = grupoDelChunk({ cx, cy, cz: 0 });
					if (grupo) expect(['wolf', 'bear']).not.toContain(grupo.id);
				}
			}
		}
	});

	// NVA-1 y NVA-2 de `specs/archivo/57-niveles-del-mundo.md`; los lobos, desde el nivel 2 (BSI-3 de `specs/archivo/65-balance-de-supervivencia.md`).
	test('por el nivel del mundo | en un bosque de nivel 1 no hay lobos ni osos; en uno de nivel 2, lobos; en uno de nivel 3, también osos', () => {
		const porNivel = new Map<number, Set<string>>();
		for (const semilla of ['a', 'b', 'c', 'd', 'e', 'f']) {
			RNG.setSemilla(semilla);
			for (let cx = -17; cx <= 17; cx++) {
				for (let cy = -17; cy <= 17; cy++) {
					const chunk = { cx, cy, cz: 0 };
					const grupo = biomaDelChunk(chunk).id === 'forest' ? grupoDelChunk(chunk) : null;
					if (!grupo) continue;
					const nivel = nivelDelMundo(chunk);
					porNivel.set(nivel, (porNivel.get(nivel) ?? new Set()).add(grupo.id));
				}
			}
		}

		expect(porNivel.get(1).has('bear')).toBe(false);
		expect(porNivel.get(1).has('wolf')).toBe(false);
		expect(porNivel.get(2).has('bear')).toBe(false);
		expect(porNivel.get(2).has('wolf')).toBe(true);
		expect(porNivel.get(3).has('bear')).toBe(true);
	});

	test('un bioma sin especies del nivel | ningún grupo', () => {
		RNG.setSemilla('fauna');
		const biomas = [...RegistroDeBiomas.todos(), ...RegistroDeBiomas.delSubsuelo()];
		const soloLejos = biomas.map((bioma) => (bioma.fauna ? { ...bioma, fauna: { chance: 1, especies: [{ id: 'deer', peso: 1, cantidad: 1, niveles: { min: 3 } }] } } : bioma));
		RegistroDeBiomas.cargar(soloLejos);
		try {
			for (let cx = 1; cx < 12; cx++) expect(grupoDelChunk({ cx, cy: 0, cz: 0 })).toBeNull();
			expect(Array.from({ length: 20 }, (_, i) => grupoDelChunk({ cx: 12 + i, cy: 0, cz: 0 })).some((grupo) => grupo?.id === 'deer')).toBe(true);
		} finally {
			RegistroDeBiomas.cargar(biomas);
		}
	});

});

describe('poblar el mundo (FAUM-2, FAUM-3)', () => {

	test('una partida nueva | hay animales en la superficie, ninguno en el chunk del jugador ni depredadores; están en la cola y en su tile', () => {
		const jugador = partidaNueva();
		// Los lobos de una cabaña del cazador son de su locación (LPA-1 de `specs/archivo/62-locaciones-por-nivel.md`).
		const fauna = animales().filter((animal) => !animal.locacion);

		expect(fauna.length).toBeGreaterThan(0);
		fauna.forEach((animal) => {
			expect(animal.posicion.cz).toBe(0);
			expect(animal.posicion.cx !== 0 || animal.posicion.cy !== 0).toBe(true);
			expect(animal.faccion).toBe('animals');
			expect(Mapa.obtenerTile(animal.posicion).actor).toBe(animal);
		});
		expect(EventManager.obtenerCola()).toEqual(expect.arrayContaining(fauna.filter((animal) => !EventManager.estaDormido(animal))));
		expect(jugador.visionComp.tilesVisibles.size).toBeGreaterThan(0);
	});

	test('una partida nueva | los chunks de la zona activa quedan poblados', () => {
		partidaNueva();

		expect(RegistroDeFauna.todos()).toHaveLength(CHUNKS_ACTIVOS);
		expect(RegistroDeFauna.estaPoblado({ cx: 2, cy: -2, cz: 0 })).toBe(true);
		expect(RegistroDeFauna.estaPoblado({ cx: 3, cy: 0, cz: 0 })).toBe(false);
	});

	test('el jugador llega a otro chunk | los que entran en la zona activa se pueblan; volver no agrega animales', () => {
		const jugador = partidaNueva();
		const inicio = { ...jugador.posicion };
		llevarA(jugador, { cx: 3, cy: 0, cz: 0, tx: 12, ty: 12 });

		expect(RegistroDeFauna.estaPoblado({ cx: 5, cy: 0, cz: 0 })).toBe(true);
		const conocidos = new Set(animales());

		llevarA(jugador, inicio);

		animales().forEach((animal) => expect(conocidos.has(animal)).toBe(true));
	});

	test('un chunk lleno de edificios | los animales aparecen afuera, no bajo el techo', () => {
		RNG.setSemilla('techo');
		Mapa.reiniciar();
		EventManager.reiniciar();
		const poblado = Array.from({ length: 60 }, (_, i) => ({ cx: 40 + i, cy: 40, cz: 0 })).filter((chunk) => grupoDelChunk(chunk));
		poblado.forEach((chunk) => {
			for (let tx = 0; tx < TAMAÑO_CHUNK - 4; tx++) {
				for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
					Mapa.obtenerTile({ ...chunk, tx, ty }).terreno = EntidadFactory.obtenerDefinicion('wooden_floor');
				}
			}
		});

		poblar(poblado);

		expect(animales().length).toBeGreaterThan(0);
		expect(animales().filter(({ posicion }) => Mapa.obtenerTile(posicion).terreno.id === 'wooden_floor')).toEqual([]);
	});

	test('bajar a la cueva del inicio | el subsuelo también se puebla (SUH-1 de `specs/archivo/63-subsuelo-profundo.md`), pero sin animales: los osos están lejos', () => {
		const jugador = partidaNueva();
		const antes = RegistroDeFauna.todos().length;
		llevarA(jugador, { cx: 0, cy: -4, cz: 1, tx: 0, ty: 0 });

		expect(RegistroDeFauna.todos()).toHaveLength(antes + CHUNKS_ACTIVOS);
		expect(RegistroDeFauna.estaPoblado({ cx: 0, cy: -4, cz: 1 })).toBe(true);
		expect(animales().every((animal) => animal.posicion.cz === 0)).toBe(true);
	});

	test('Mapa.reiniciar | vacía el registro', () => {
		partidaNueva();
		Mapa.reiniciar();

		expect(RegistroDeFauna.todos()).toEqual([]);
	});

});

describe('guardar y cargar (FAUM-4)', () => {

	test('el guardado | tiene los chunks poblados', () => {
		partidaNueva();

		expect(capturarPartida().fauna).toEqual(RegistroDeFauna.todos());
	});

	test('cargar | no duplica animales ni vuelve a poblar', () => {
		partidaNueva();
		const guardado = JSON.stringify(capturarPartida());
		const cuantos = animales().length;

		restaurarPartida(JSON.parse(guardado));
		EventManager.avanzar();

		expect(animales()).toHaveLength(cuantos);
		expect(RegistroDeFauna.todos()).toHaveLength(CHUNKS_ACTIVOS);
	});

	test('guardar, seguir y llegar a otro chunk | da lo mismo que cargar lo guardado y seguir', () => {
		const jugador = partidaNueva();
		jugarTurnos(0, 10);
		const guardado = JSON.stringify(capturarPartida());
		jugarTurnos(10, 10);
		llevarA(jugador, { cx: 3, cy: 1, cz: 0, tx: 12, ty: 12 });
		jugarTurnos(20, 10);
		const sinGuardar = foto();

		RNG.setSemilla('otra');
		comenzarNuevaPartida();
		const cargado = restaurarPartida(JSON.parse(guardado));
		jugarTurnos(10, 10);
		llevarA(cargado, { cx: 3, cy: 1, cz: 0, tx: 12, ty: 12 });
		jugarTurnos(20, 10);

		expect(foto()).toEqual(sinGuardar);
	});

});
