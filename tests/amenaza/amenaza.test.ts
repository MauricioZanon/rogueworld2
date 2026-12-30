import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { usarInvulnerabilidad } from '../../src/entidades/debug/interruptores';
import Definiciones from '../../src/entidades/Definiciones';
import Entidad from '../../src/entidades/Entidad';
import { biomaDelChunk } from '../../src/mapa/biomas/biomas';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { EXTRA_DE_DEPREDADORES_EN_INVIERNO, grupoDelChunk, poblar, PRESAS_EN_INVIERNO } from '../../src/mapa/fauna/Fauna';
import { construirRegion, Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { DIAS_POR_NIVEL_DE_AMENAZA, nivelDelMundo, NIVEL_MAXIMO_POR_TIEMPO, nivelPorTiempo } from '../../src/mapa/nivelDelMundo';
import { ChunkPos, toString } from '../../src/mapa/Posicion';
import { RegionesConstruidas } from '../../src/mapa/regionesConstruidas';
import { RegistroDeFauna } from '../../src/mapa/registroDeFauna';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { estacionEn, horaDelDia } from '../../src/utils/tiempo/calendario';
import { diasSobrevividos, Tiempo } from '../../src/utils/tiempo/Tiempo';

/** La amenaza creciente (spec `specs/archivo/58-amenaza-creciente.md`, puntos 1 a 3). */

const HORA = 3_600_000;
const DIA = 24 * HORA;
/** Un día de verano y uno de invierno del primer año. */
const VERANO = 30 * DIA;
const INVIERNO = 80 * DIA;

/** El primer chunk de la superficie, de cerca a lejos del inicio, que cumple la condición. */
function buscarChunk(cumple: (chunk: ChunkPos) => boolean, radio = 25): ChunkPos {
	for (let distancia = 1; distancia <= radio; distancia++) {
		for (let cx = -distancia; cx <= distancia; cx++) {
			for (let cy = -distancia; cy <= distancia; cy++) {
				if (Math.max(Math.abs(cx), Math.abs(cy)) !== distancia) continue;
				const chunk = { cx, cy, cz: 0 };
				if (cumple(chunk)) return chunk;
			}
		}
	}
	throw new Error('Ningún chunk cumple la condición');
}

function delGrupo(chunk: ChunkPos): Entidad[] {
	return EventManager.obtenerActores().filter((actor) => actor.origen === toString(chunk) && actor.aiComp.estaActivo);
}

/** Lo saca del mundo, como si hubiera muerto. */
function matar(actor: Entidad): void {
	Mapa.obtenerTile(actor.posicion).actor = null;
	actor.aiComp.estaActivo = false;
	EventManager.quitar(actor);
}

/** Un mundo sin nadie, para poblar los chunks a mano. */
function mundoVacio(): void {
	RNG.setSemilla('amenaza');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
}

afterAll(() => Tiempo.reiniciar());

describe('el tiempo sube el nivel del mundo (AMT-1)', () => {

	test('los días sobrevividos | los enteros desde el comienzo de la partida', () => {
		expect([0, DIA - 1, DIA, 34.5 * DIA].map(diasSobrevividos)).toEqual([0, 0, 1, 34]);
	});

	test('nivelPorTiempo | uno cada 30 días, hasta 3', () => {
		expect([DIAS_POR_NIVEL_DE_AMENAZA, NIVEL_MAXIMO_POR_TIEMPO]).toEqual([30, 3]);
		expect([0, 29, 30, 60, 89, 90, 120, 10_000].map((dias) => nivelPorTiempo(dias * DIA))).toEqual([0, 0, 1, 2, 2, 3, 3, 3]);
	});

	test('a 6 chunks | 2 el día 0, 3 el día 30 y 5 el día 120', () => {
		expect([0, 30, 120].map((dias) => nivelDelMundo({ cx: 6, cy: 0, cz: 0 }, dias * DIA))).toEqual([2, 3, 5]);
	});

});

describe('una locación construida no cambia (AMT-2)', () => {

	/** Dos cuevas del nivel 2 de la distancia, sin construir. */
	function dosCuevas(): Locacion[] {
		const cuevas: Locacion[] = [];
		for (let rx = -4; rx <= 4; rx++) {
			for (let ry = -4; ry <= 4; ry++) {
				const locacion = locacionDeLaRegion({ rx, ry });
				if (locacion?.tipo.id === 'cave' && !locacion.fija && locacion.nivel === 2 && !RegionesConstruidas.estaConstruida(locacion.region)) cuevas.push(locacion);
			}
		}
		return cuevas;
	}

	/** Una partida nueva que tiene al menos dos de esas cuevas. */
	function partidaConDosCuevas(): Locacion[] {
		for (let i = 0; i < 100; i++) {
			RNG.setSemilla(`cuevas ${ i }`);
			comenzarNuevaPartida();
			const cuevas = dosCuevas();
			if (cuevas.length >= 2) return cuevas;
		}
		throw new Error('Ninguna semilla tiene dos cuevas de nivel 2');
	}

	test('una cueva del día 5 | sigue siendo de nivel 2 el día 100; otra del día 100, de nivel 5', () => {
		const [vieja, nueva] = partidaConDosCuevas();

		Tiempo.avanzar(5 * DIA);
		construirRegion(vieja.region);
		Tiempo.avanzar(95 * DIA);
		construirRegion(nueva.region);

		expect(locacionDeLaRegion(vieja.region).nivel).toBe(2);
		expect(locacionDeLaRegion(nueva.region).nivel).toBe(5);
	});

});

describe('lo explorado no cambia (AME-1 a AME-3)', () => {

	/** El bosque con ciervos hasta el nivel 2 y lobos desde el 3: el tiempo cambia qué grupo toca. */
	function conEspeciesPorNivel(hacer: () => void): void {
		const originales = [...RegistroDeBiomas.todos(), ...RegistroDeBiomas.delSubsuelo()];
		RegistroDeBiomas.cargar(originales.map((bioma) => (bioma.fauna ? {
			...bioma,
			fauna: {
				chance: 1,
				especies: [
					{ id: 'deer', peso: 1, cantidad: 4, niveles: { max: 2 } },
					{ id: 'wolf', peso: 1, cantidad: 6, niveles: { min: 3 } },
				],
			},
		} : bioma)));
		try {
			hacer();
		} finally {
			RegistroDeBiomas.cargar(originales);
		}
	}

	beforeEach(mundoVacio);

	test('poblar | anota cuándo, y la cría no lo cambia', () => {
		const chunk = buscarChunk((otro) => grupoDelChunk(otro)?.id === 'deer');
		Tiempo.avanzar(5 * DIA);
		poblar([chunk]);
		expect(RegistroDeFauna.pobladoEn(chunk)).toBe(5 * DIA);

		Tiempo.avanzar(95 * DIA);
		poblar([chunk]);

		expect(RegistroDeFauna.pobladoEn(chunk)).toBe(5 * DIA);
		expect(RegistroDeFauna.criaEn(chunk)).toBeGreaterThan(5 * DIA);
	});

	test('un chunk del día 5 | el día 100 cría la misma especie, hasta la misma cantidad', () => {
		conEspeciesPorNivel(() => {
			const chunk = buscarChunk((otro) => grupoDelChunk(otro)?.id === 'deer');
			Tiempo.avanzar(5 * DIA);
			poblar([chunk]);
			const antes = delGrupo(chunk);
			expect(antes.map(({ id }) => id)).toEqual(['deer', 'deer', 'deer', 'deer']);
			antes.slice(0, 2).forEach(matar);

			Tiempo.avanzar(95 * DIA);
			expect(grupoDelChunk(chunk).id).toBe('wolf');
			expect(grupoDelChunk(chunk, 5 * DIA)).toMatchObject({ id: 'deer', cantidad: 4 });
			poblar([chunk]);

			expect(delGrupo(chunk).map(({ id }) => id)).toEqual(['deer', 'deer', 'deer', 'deer']);
		});
	});

	test('un chunk que se puebla el día 100 | puede tener una especie que el día 0 no aceptaba', () => {
		// Con los datos de verdad: un oso (desde el nivel 2) en un chunk que el primer día era de nivel 1.
		const chunk = buscarChunk((otro) => nivelDelMundo(otro, 0) === 1 && grupoDelChunk(otro, 0)?.id !== 'bear' && grupoDelChunk(otro, 100 * DIA)?.id === 'bear');
		Tiempo.avanzar(100 * DIA);

		poblar([chunk]);

		expect(delGrupo(chunk).map(({ id }) => id)).toContain('bear');
	});

});

describe('lo despejado queda despejado (AME-3)', () => {

	let jugador: Actor;

	beforeEach(() => {
		RNG.setSemilla('despejado');
		comenzarNuevaPartida();
		jugador = useStore.getState().player as Actor;
		// Sin hambre ni sed: las esperas largas no se interrumpen.
		usarInvulnerabilidad(true);
	});

	afterEach(() => usarInvulnerabilidad(false));

	const otros = (): Entidad[] => EventManager.obtenerActores().filter((actor) => actor !== jugador);

	/** Espera de verdad, con el `EventManager`, y devuelve cuánto pasó. */
	function esperar(horas: number): number {
		const antes = Tiempo.obtenerTranscurrido();
		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => {
			Actividades.empezar(actor, 'esperar', { objetivo: 'horas', duracion: horas * HORA });
			return false;
		});
		for (let i = 0; i < 10_000 && Actividades.enCurso(jugador); i++) EventManager.avanzar();
		return Tiempo.obtenerTranscurrido() - antes;
	}

	test('100 días, también esperando ahí de noche y en invierno | no aparece nadie', () => {
		expect(otros().length).toBeGreaterThan(0);
		expect(RegionesConstruidas.todas().some(({ rx, ry }) => locacionDeLaRegion({ rx, ry })?.tipo.faccion)).toBe(true);
		otros().forEach(matar);

		for (let dia = 10; dia <= 100; dia += 10) {
			Tiempo.avanzar(10 * DIA);
			EventManager.actualizarCercania();
			expect(otros()).toEqual([]);
			if (dia !== 80) continue;
			expect(estacionEn()).toBe('invierno');
			// De mediodía a mediodía: toda una noche de invierno.
			expect(horaDelDia()).toBeCloseTo(12);
			expect(esperar(24)).toBeGreaterThanOrEqual(23 * HORA);
			expect(otros()).toEqual([]);
		}
	});

});

describe('el invierno (AMS-1)', () => {

	beforeEach(mundoVacio);

	/** Un chunk cuyo grupo es de esa especie en verano y en invierno: el tiempo le cambia el nivel, pero no la especie. */
	function chunkDe(id: string): ChunkPos {
		return buscarChunk((chunk) => [0, VERANO, INVIERNO].every((fecha) => grupoDelChunk(chunk, fecha)?.id === id));
	}

	test('las fechas del test | una de verano y una de invierno', () => {
		expect([VERANO, INVIERNO].map((fecha) => estacionEn(fecha))).toEqual(['verano', 'invierno']);
	});

	test.each(['wolf', 'bear'])('un grupo de %s | uno más en invierno', (id) => {
		const chunk = chunkDe(id);

		expect(Definiciones.obtener(id).faccion).toBe('predators');
		expect(grupoDelChunk(chunk, INVIERNO).cantidad).toBe(grupoDelChunk(chunk, VERANO).cantidad + EXTRA_DE_DEPREDADORES_EN_INVIERNO);
		expect(EXTRA_DE_DEPREDADORES_EN_INVIERNO).toBe(1);
	});

	test('uno de ciervos | los mismos', () => {
		const chunk = chunkDe('deer');

		expect(grupoDelChunk(chunk, INVIERNO)).toEqual(grupoDelChunk(chunk, VERANO));
	});

	// BSN-1 de `specs/archivo/65-balance-de-supervivencia.md`.
	test('los grupos de presas | en invierno queda una parte; los de depredadores, todos', () => {
		// Un día del final del otoño: el mundo tiene el mismo nivel, así que solo cambia la estación.
		const OTOÑO = 70 * DIA;
		expect([estacionEn(OTOÑO), nivelPorTiempo(OTOÑO)]).toEqual(['otono', nivelPorTiempo(INVIERNO)]);
		const deCada = { presas: { otoño: 0, invierno: 0 }, depredadores: { otoño: 0, invierno: 0 } };
		for (let cx = -30; cx <= 30; cx++) {
			for (let cy = -30; cy <= 30; cy++) {
				const chunk = { cx, cy, cz: 0 };
				const enOtoño = grupoDelChunk(chunk, OTOÑO);
				if (!enOtoño) continue;
				const cuenta = Definiciones.obtener(enOtoño.id).faccion === 'predators' ? deCada.depredadores : deCada.presas;
				cuenta.otoño++;
				if (grupoDelChunk(chunk, INVIERNO)) cuenta.invierno++;
			}
		}

		expect(deCada.presas.otoño).toBeGreaterThan(100);
		expect(deCada.presas.invierno / deCada.presas.otoño).toBeCloseTo(PRESAS_EN_INVIERNO, 1);
		expect(deCada.depredadores.invierno).toBe(deCada.depredadores.otoño);
	});

	test('un chunk poblado en verano | no suma lobos al llegar el invierno', () => {
		const chunk = chunkDe('wolf');
		Tiempo.avanzar(VERANO);
		poblar([chunk]);
		const { cantidad } = grupoDelChunk(chunk, VERANO);
		expect(delGrupo(chunk)).toHaveLength(cantidad);

		Tiempo.avanzar(INVIERNO - VERANO);
		poblar([chunk]);
		Tiempo.avanzar(20 * DIA);
		poblar([chunk]);

		expect(delGrupo(chunk)).toHaveLength(cantidad);
	});

	test('uno poblado en invierno | cría hasta el tamaño que tuvo, con el de más', () => {
		const chunk = chunkDe('wolf');
		Tiempo.avanzar(INVIERNO);
		poblar([chunk]);
		const { cantidad } = grupoDelChunk(chunk, INVIERNO);
		expect(delGrupo(chunk)).toHaveLength(cantidad);
		matar(delGrupo(chunk)[0]);

		// Ya en primavera.
		Tiempo.avanzar(100 * DIA);
		poblar([chunk]);

		expect(estacionEn()).not.toBe('invierno');
		expect(delGrupo(chunk)).toHaveLength(cantidad);
	});

});

describe('guardar y cargar (AME-4)', () => {

	type Fauna = { cx: number, cy: number, cz: number, pobladoEn?: number, criaEn?: number }[];

	/** Una partida con el chunk de un grupo de ciervos poblado, con dos muertos y pasados los días para criar. */
	function partidaConCiervos(): { chunk: ChunkPos, cantidad: number } {
		RNG.setSemilla('amenaza');
		comenzarNuevaPartida();
		const chunk = buscarChunk((otro) => biomaDelChunk(otro).fauna && !RegistroDeFauna.estaPoblado(otro) && grupoDelChunk(otro)?.id === 'deer' && grupoDelChunk(otro).cantidad === 4);
		poblar([chunk]);
		delGrupo(chunk).slice(0, 2).forEach(matar);
		return { chunk, cantidad: 4 };
	}

	test('conserva cuándo se pobló cada chunk', () => {
		partidaConCiervos();
		const tarde = { cx: 40, cy: 40, cz: 0 };
		Tiempo.avanzar(50 * DIA);
		poblar([tarde]);
		const fauna = RegistroDeFauna.todos();
		expect(new Set(fauna.map(({ pobladoEn }) => pobladoEn))).toEqual(new Set([0, 50 * DIA]));

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(RegistroDeFauna.todos()).toEqual(fauna);
		expect(RegistroDeFauna.pobladoEn(tarde)).toBe(50 * DIA);
	});

	test('una partida de antes, sin el campo | vale 0 y cría el mismo grupo', () => {
		const { chunk, cantidad } = partidaConCiervos();
		const datos = JSON.parse(JSON.stringify(capturarPartida())) as { fauna: Fauna };
		datos.fauna.forEach((poblado) => delete poblado.pobladoEn);

		restaurarPartida(datos);
		expect(RegistroDeFauna.pobladoEn(chunk)).toBe(0);
		Tiempo.avanzar(100 * DIA);
		poblar([chunk]);

		expect(delGrupo(chunk).map(({ id }) => id)).toEqual(Array(cantidad).fill('deer'));
	});

});
