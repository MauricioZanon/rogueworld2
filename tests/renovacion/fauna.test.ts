import Actor from '../../src/entidades/Actor';
import Entidad from '../../src/entidades/Entidad';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { criar, DIAS_DE_CRIA, grupoDelChunk, GrupoDeFauna, periodoDeCria, poblar } from '../../src/mapa/fauna/Fauna';
import { usarVariantes, poblarMundo } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, toString } from '../../src/mapa/Posicion';
import { RegistroDeFauna } from '../../src/mapa/registroDeFauna';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { fechaDelJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** La fauna se reproduce (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 2). */

const DIA = 24 * 3_600_000;

/** Un chunk de la superficie cuyo grupo es de esa especie y esa cantidad, con la semilla de ahora. */
function chunkCon(id: string, cantidad: number): ChunkPos {
	for (let cx = -15; cx <= 15; cx++) {
		for (let cy = -15; cy <= 15; cy++) {
			const grupo = grupoDelChunk({ cx, cy, cz: 0 });
			if (grupo?.id === id && grupo.cantidad === cantidad) return { cx, cy, cz: 0 };
		}
	}
	throw new Error(`No hay un grupo de ${ cantidad } ${ id } cerca`);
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

describe('en la zona de un grupo de ciervos (RNF-1 a RNF-4)', () => {

	let chunk: ChunkPos;
	let grupo: GrupoDeFauna;

	beforeEach(() => {
		RNG.setSemilla('cria');
		Mapa.reiniciar();
		Tiempo.reiniciar();
		Eventos.reiniciar();
		EventManager.reiniciar();
		chunk = chunkCon('deer', 4);
		grupo = grupoDelChunk(chunk);
		poblar([chunk]);
	});

	test('poblar | los animales tienen su origen y el chunk, la fecha de la cría', () => {
		const ciervos = delGrupo(chunk);

		expect(ciervos).toHaveLength(4);
		expect(ciervos.every((ciervo) => ciervo.id === 'deer')).toBe(true);
		expect(RegistroDeFauna.criaEn(chunk)).toBe(0);
	});

	test('4 ciervos con 2 vivos | vuelve a 3 a los 10 días y a 4 a los 20, y no pasa de 4', () => {
		delGrupo(chunk).slice(0, 2).forEach(matar);

		Tiempo.avanzar((DIAS_DE_CRIA * DIA) - 60_000);
		poblar([chunk]);
		expect(delGrupo(chunk)).toHaveLength(2);

		Tiempo.avanzar(60_000);
		poblar([chunk]);
		expect(delGrupo(chunk)).toHaveLength(3);

		Tiempo.avanzar(DIAS_DE_CRIA * DIA);
		poblar([chunk]);
		expect(delGrupo(chunk)).toHaveLength(4);

		Tiempo.avanzar(3 * DIAS_DE_CRIA * DIA);
		poblar([chunk]);
		expect(delGrupo(chunk)).toHaveLength(grupo.cantidad);
	});

	test('volver después de 20 días | cría las dos veces de una', () => {
		delGrupo(chunk).slice(0, 2).forEach(matar);

		Tiempo.avanzar(2 * DIAS_DE_CRIA * DIA);
		poblar([chunk]);

		expect(delGrupo(chunk)).toHaveLength(4);
		expect(RegistroDeFauna.criaEn(chunk)).toBe(2 * DIAS_DE_CRIA * DIA);
	});

	test('la cría | aparece cerca del centro del grupo, con su origen', () => {
		delGrupo(chunk).slice(0, 2).forEach(matar);
		const antes = new Set(delGrupo(chunk));

		Tiempo.avanzar(DIAS_DE_CRIA * DIA);
		poblar([chunk]);
		const [nuevo] = delGrupo(chunk).filter((ciervo) => !antes.has(ciervo));

		expect(nuevo.id).toBe('deer');
		expect(nuevo.origen).toBe(toString(chunk));
		expect(Mapa.obtenerTile(nuevo.posicion).actor).toBe(nuevo);
		expect(Math.abs((nuevo.posicion.cx * 25) + nuevo.posicion.tx - ((grupo.centro.cx * 25) + grupo.centro.tx))).toBeLessThanOrEqual(25);
	});

	test('con 1 vivo | a los 100 días sigue habiendo 1', () => {
		delGrupo(chunk).slice(0, 3).forEach(matar);

		for (let dia = 10; dia <= 100; dia += 10) {
			Tiempo.avanzar(10 * DIA);
			poblar([chunk]);
		}

		expect(delGrupo(chunk)).toHaveLength(1);
	});

	test('con 0 vivos | no vuelven nunca', () => {
		delGrupo(chunk).forEach(matar);

		Tiempo.avanzar(100 * DIA);
		poblar([chunk]);

		expect(delGrupo(chunk)).toHaveLength(0);
	});

	test('un animal de otra zona | no cuenta para la cría de esta', () => {
		const [uno, otro, ...resto] = delGrupo(chunk);
		resto.forEach(matar);
		otro.origen = '99,99,0';

		Tiempo.avanzar(30 * DIA);
		poblar([chunk]);

		expect(delGrupo(chunk)).toEqual([uno]);
	});

	test('el origen | se guarda con el actor', () => {
		const [ciervo] = delGrupo(chunk);

		expect(deserializar(JSON.parse(JSON.stringify(serializar(ciervo as Actor)))).origen).toBe(toString(chunk));
	});

});

describe('el invierno', () => {

	beforeEach(() => {
		Tiempo.reiniciar();
	});

	test('en primavera | se cría cada 10 días', () => {
		expect(periodoDeCria(0)).toBe(DIAS_DE_CRIA * DIA);
	});

	test('en invierno | cada 20', () => {
		let momento = 0;
		while (fechaDelJuego(momento).estacion !== 'invierno') momento += DIA;

		expect(periodoDeCria(momento)).toBe(2 * DIAS_DE_CRIA * DIA);
	});

	test('un chunk poblado sin fecha de cría (un guardado viejo) | empieza a contar ahora, sin criar', () => {
		RNG.setSemilla('cria');
		Mapa.reiniciar();
		EventManager.reiniciar();
		const chunk = chunkCon('deer', 4);
		RegistroDeFauna.marcar(chunk);
		Tiempo.avanzar(50 * DIA);

		criar(chunk);

		expect(RegistroDeFauna.criaEn(chunk)).toBe(50 * DIA);
		expect(delGrupo(chunk)).toHaveLength(0);
	});

});

describe('en una partida', () => {

	afterEach(() => {
		usarVariantes(null);
	});

	test('un goblin muerto en la cueva | no vuelve', () => {
		usarVariantes({ cave: 'goblin_cave' });
		RNG.setSemilla('cria');
		comenzarNuevaPartida();
		const jugador = useStore.getState().player;
		const goblins = (): Entidad[] => EventManager.obtenerActores().filter((actor) => actor.id.startsWith('goblin') && actor.aiComp.estaActivo);
		const antes = goblins().length;
		expect(antes).toBeGreaterThan(0);
		expect(goblins().every((goblin) => goblin.origen === undefined)).toBe(true);

		matar(goblins()[0]);
		Tiempo.avanzar(60 * DIA);
		const centro = { cx: jugador.posicion.cx, cy: jugador.posicion.cy, cz: jugador.posicion.cz };
		poblarMundo([centro], centro);

		expect(goblins()).toHaveLength(antes - 1);
	});

	test('guardar y cargar conserva el origen y la fecha de la cría | cargar no agrega animales de más', () => {
		RNG.setSemilla('cria');
		comenzarNuevaPartida();
		const animales = (): Entidad[] => EventManager.obtenerActores().filter((actor) => actor.origen !== undefined && actor.aiComp.estaActivo);
		expect(animales().length).toBeGreaterThan(0);
		// Que alguno tenga lugar para criar: se mueren los primeros de un grupo de 3 o más.
		const porOrigen = new Map<string, Entidad[]>();
		animales().forEach((animal) => porOrigen.set(animal.origen, [...(porOrigen.get(animal.origen) ?? []), animal]));
		const grande = [...porOrigen.values()].find((grupo) => grupo.length >= 3);
		if (grande) matar(grande[0]);
		Tiempo.avanzar(5 * DIA);
		EventManager.actualizarCercania();
		const antes = animales().map((animal) => `${ animal.id } ${ animal.origen }`).sort();
		const fauna = RegistroDeFauna.todos();
		expect(fauna.every(({ criaEn }) => criaEn !== undefined)).toBe(true);

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));
		EventManager.actualizarCercania();

		expect(RegistroDeFauna.todos()).toEqual(fauna);
		expect(animales().map((animal) => `${ animal.id } ${ animal.origen }`).sort()).toEqual(antes);
	});

});
