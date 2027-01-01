import Mapa from '../mapa/Mapa';
import { PosicionLocal, toString } from '../mapa/Posicion';
import { claveDeRegion, copiaDeRegion, type RegionPos } from '../mapa/locaciones/regiones';
import { ChunkRecordado, ChunkResumido, MemoriaDeTiles } from './vision/memoria';
import { Actividad, Actividades } from './actividades/Actividades';
import Actor from './Actor';
import AIComp from './componentes/AIComp';
import { ContadorDeInstancias } from './contadorDeInstancias';
import { RegistroDeRecetas } from './crafteo/RegistroDeRecetas';
import Definiciones from './Definiciones';
import { RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import type { EfectoActivo } from './efectos/Efectos';
import Item from './Item';
import { lugarDelActor, ubicar } from './perecedero';
import { parteDe } from './cuerpo';
import { RANURAS, Ranura, fuenteDelEquipo, itemEn, itemsEquipados, ranuraDe } from './equipo';
import { registrarPortador } from './luces';
import { Mana } from './magia/mana';
import { staminaDe } from './stamina';
import { RegistroDeHechizos } from './magia/RegistroDeHechizos';
import { Necesidades } from './necesidades/Necesidades';
import { RegistroDeNecesidades } from './necesidades/RegistroDeNecesidades';
import { RegistroDeSkills } from './skills/RegistroDeSkills';
import { Atributo, Modificador, Stats } from './stats/stats';
import { Tipo } from './Tipos';
import { RegistroDeEncargos } from './encargos/RegistroDeEncargos';
import type { EncargoActivo, EncargosTomados } from './encargos/tipos';
import type { Recluta } from '../mapa/locaciones/compañia';
import type { Confianza } from './domar';
import type { EstadoDelGanado } from './ganado';
import type { Seguidor } from './seguidores';
import type { VueltaALaAldea } from './volverALaAldea';
import type { NotaDelMapa } from './mapaDelMundo/notas';
import { CATEGORIAS_DE_LA_ENCICLOPEDIA, CategoriaDeLaEnciclopedia, enciclopediaVacia, type RasgoDescubierto } from './enciclopedia/conocimiento';

/**
 * Un actor guardado: el id de su definición, su id de instancia y su estado. Nada de la definición (render, stats
 * base, flags, rango de visión, estados de IA): al reconstruirlo se lee de los datos actuales.
 */
export type ActorSerializado = {
	definicion: string,
	idInstancia: number,
	posicion?: PosicionLocal,
	/** La salud actual. */
	salud?: number,
	ia?: {
		estadoActual: AIComp['estadoActual'],
		proximoTurno: number,
		estaActivo: boolean,
		/** Dónde vio al jugador por última vez, si lo está persiguiendo. */
		ultimaPosicionVista?: PosicionLocal,
		/** Si está buscando a un enemigo que perdió de vista: alrededor de dónde y cuántos turnos le quedan. */
		busqueda?: { centro: PosicionLocal, turnosRestantes: number },
		/** Los `idInstancia` de quienes lo provocaron y todavía recuerda (sin el campo, ninguno). */
		agresores?: number[],
		/** Un emboscador que nadie descubrió (sin el campo, está a la vista: IAE-5 de `specs/archivo/51-ia-tactica.md`). */
		oculto?: true,
		/** Un aldeano: dónde duerme y dónde trabaja (sin el campo, no tiene). */
		hogar?: PosicionLocal,
		trabajo?: PosicionLocal,
		/** Cuánto notó al jugador (sin el campo, 0: spec `specs/archivo/39-sigilo.md`, SIGN-1). */
		sospecha?: number,
		/** Dónde vio u oyó al jugador por última vez, adonde va a investigar (sin el campo, ninguna: SIGR-3). */
		pista?: PosicionLocal,
	},
	/** Las posiciones de los tiles del camino que está siguiendo. */
	camino?: PosicionLocal[],
	/** La memoria del FOV, por chunk: cuándo lo vio y el símbolo de cada tile (PLE-4 de `specs/archivo/52-partidas-largas.md`). */
	memoria?: ChunkRecordado[],
	/** Los chunks de la memoria resumida y las locaciones visitadas en ellos (sin el campo, ninguno: PLE-4). */
	resumen?: { chunks: ChunkResumido[], visitadas: RegionPos[] },
	colorFondo?: string,
	/** Los items del inventario, en orden. */
	inventario?: ItemSerializado[],
	/** Lo que tiene puesto, por ranura (sin el campo, nada). Sus modificadores van en `modificadores`. */
	equipo?: Partial<Record<Ranura, ItemSerializado>>,
	/** Los modificadores de los stats, en orden (sin el campo, ninguno). */
	modificadores?: Modificador[],
	/** Los efectos, en orden (sin el campo, ninguno). Sus modificadores van en `modificadores`. */
	efectos?: EfectoActivo[],
	/** La actividad en curso o pausada, sin la vigilancia (sin el campo, ninguna). */
	actividad?: ActividadSerializada,
	/** La experiencia de cada skill que practicó (sin el campo, ninguna). Lo que dan se calcula: no va en `modificadores`. */
	skills?: Record<string, number>,
	/** Cuánto le falta de cada necesidad (sin el campo, no tiene). Los efectos de los umbrales van en `efectos`. */
	carencias?: Record<string, number>,
	/** Las recetas que aprendió, en orden (sin el campo, ninguna). Las iniciales y las de la práctica se deducen. */
	recetasAprendidas?: string[],
	/** Los hechizos que aprendió, en orden (sin el campo, ninguno: spec `specs/archivo/35-aprender-hechizos.md`, CONH-8). */
	hechizosAprendidos?: string[],
	/** El id de su raza (sin el campo, no tiene). Lo que da se lee de los datos. */
	raza?: string,
	/** Los traits que eligió (sin el campo, ninguno). Los innatos salen de la raza y lo que dan, de los datos. */
	traits?: string[],
	/** La diferencia elegida con la base de cada atributo (sin el campo, ninguna). */
	atributos?: Partial<Record<Atributo, number>>,
	/** El id de su trasfondo (sin el campo, no tiene). Sus recetas se leen de los datos. */
	trasfondo?: string,
	/** Su nombre propio (sin el campo, no tiene). */
	nombre?: string,
	/** Su reputación con cada facción, sin ceros (sin el campo, ninguna: spec `specs/archivo/32-aldeas-npc-y-comercio.md`, REP-1). */
	reputacion?: Record<string, number>,
	/** Las regiones de las locaciones de las que oyó hablar, en orden (sin el campo, ninguna: MAPC-3 de `specs/archivo/33-mapa-del-mundo.md`). */
	rumores?: RegionPos[],
	/** Las regiones de las locaciones de las que sabe la variante, en orden (sin el campo, ninguna: VARI-1 de `specs/archivo/47-variantes-de-locaciones.md`). */
	variantesConocidas?: RegionPos[],
	/** Los encargos que tomó, con su plazo y su progreso (sin el campo, ninguno: ENR-1 de `specs/archivo/59-encargos.md`). */
	encargos?: EncargoActivo[],
	/** Los que ya tomó de cada aldea en la última semana (sin el campo, ninguno: ENR-1). */
	encargosTomados?: EncargosTomados,
	/** Sus notas en el mapa del mundo (sin el campo, ninguna: MAPN-1). */
	notas?: NotaDelMapa[],
	/** Los chunks de la superficie que descubrió en el mapa del mundo, por clave (sin el campo, ninguno). */
	chunksDescubiertos?: string[],
	/**
	 * Lo que conoce para la enciclopedia, por categoría, en el orden en que lo anotó (sin el campo, nada; solo las categorías con
	 * algo: ENCC-5 de `specs/archivo/25-ayuda-en-el-juego.md`).
	 */
	enciclopedia?: Partial<Record<CategoriaDeLaEnciclopedia, string[]>> & {
		/** El nombre que tenía `terrenos` antes de que las locaciones tuvieran su pestaña: se lee como `terrenos`. */
		lugares?: string[],
	},
	/** El maná actual (sin el campo, lleno: MAN-4 de `specs/archivo/34-mana-y-hechizos.md`). */
	mana?: number,
	/** Si anda sigiloso (sin el campo, no: SIGA-1 de `specs/archivo/39-sigilo.md`). */
	sigiloso?: true,
	/** La stamina actual (sin el campo, llena: STM-5 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). */
	stamina?: number,
	/** Si corre (sin el campo, no: CORR-1 de la misma spec). */
	corriendo?: true,
	/** El daño de cada parte del cuerpo, por id, solo las dañadas (sin el campo, ninguna: `specs/archivo/50-partes-del-cuerpo.md`). */
	partes?: Record<string, number>,
	/** Cuánto le duele (sin el campo, nada: DLR-5 de la misma spec). */
	dolor?: number,
	/** La montura que está montando, con su estado (sin el campo, ninguna: MONM-8 de `specs/archivo/43-monturas-y-carros.md`). */
	montando?: ActorSerializado,
	/** El `idInstancia` de su dueño, si es una montura con dueño (sin el campo, no tiene: MONM-8). */
	dueño?: number,
	/** A quién sigue, con qué orden y con cuánta lealtad (sin el campo, a nadie: SEG-2 de `specs/archivo/66-seguidores.md`). */
	seguidor?: Seguidor,
	/** Cuánto confía en el jugador (sin el campo, nada: DOM-3 de `specs/archivo/68-domar-y-criar.md`). */
	confianza?: Confianza,
	/** Un animal de corral manso: lo que comió, lo que tiene para dar y hasta qué día se calculó (GAN-2 de la misma spec). */
	corral?: EstadoDelGanado,
	/** Cuándo nació, si nació en un corral (sin el campo, es adulto: GAN-3). */
	nacioEn?: number,
	/** Si está atado (sin el campo, no: SEC-5). */
	atado?: true,
	/** La aldea a la que vuelve (sin el campo, a ninguna: SEG-11). */
	vuelve?: VueltaALaAldea,
	/** El día en que el jugador trató con él por última vez (sin el campo, nunca: SEG-8). */
	ultimoTrato?: number,
	/** Un vecino: quién se ofrece en su aldea (SEC-2 de `specs/archivo/66-seguidores.md`). */
	recluta?: Recluta,
	/** Dónde está el bote en el que va y a quién lleva (sin los campos, no va en ninguno: BOT-2 y BOT-5 de `specs/archivo/67-pesca-y-botes.md`). */
	navegando?: PosicionLocal,
	pasajero?: ActorSerializado,
	/** Dónde está el carro que arrastra (sin el campo, ninguno: CAR-5). La feature y lo de adentro se guardan con el chunk. */
	arrastrando?: PosicionLocal,
	/** La clave del chunk que lo pobló, si es un animal de la fauna (sin el campo, no se cría: RNF-1 de `specs/archivo/53-renovacion-del-mundo.md`). */
	origen?: string,
	/** La región de la locación que lo puso, si es uno de sus enemigos (sin el campo, no es de ninguna: ENG-3 de `specs/archivo/59-encargos.md`). */
	locacion?: RegionPos,
	/** Cuándo recibió fuego por última vez, si se regenera (sin el campo, nunca: CRR-4 de `specs/archivo/61-criaturas.md`). */
	ultimoFuegoEn?: number,
	/** Si el jugador ya tiró al verlo, si aterra (sin el campo, no: CRR-6 de la misma spec). */
	yaAterro?: true,
	/** Los rasgos que el jugador descubrió de cada criatura (sin el campo, ninguno: CRU-1). */
	rasgosDescubiertos?: Record<string, RasgoDescubierto[]>,
	/** Cuándo repuso su mercadería, si es un mercader (RNM-1). */
	repuestoEn?: number,
	/** Lo que vuelve a tener al reponer, si es un mercader (RNM-1). */
	mercanciaInicial?: Record<string, number>,
};

export type ActividadSerializada = Omit<Actividad, 'vigilancia' | 'niveles' | 'camino'>;

/**
 * Un item guardado: el id de su definición, su id de instancia y, si es una pila de más de uno, su cantidad. Una luz
 * (ANT-1 de `specs/archivo/16-luz-y-fuego.md`), además, si está encendida y, si no está llena, el combustible que le queda (en ms).
 * Uno perecedero, cuánto se pudrió, hasta cuándo se contó y, congelado, cuánto le falta para descongelarse (PUD-1 de
 * `specs/archivo/55-agricultura-y-conservacion.md`; ver `Item`).
 */
export type ItemSerializado = {
	definicion: string,
	idInstancia: number,
	cantidad?: number,
	encendida?: true,
	restante?: number,
	podredumbre?: number,
	revisadoEn?: number,
	porDescongelar?: number,
	/** Cuándo se lo compró un mercader al jugador (RNM-1 de `specs/archivo/53-renovacion-del-mundo.md`): lo descarta al reponer. */
	compradoEn?: number,
	/** Los usos que le quedan, si no está entero (DUR-4 de `specs/archivo/54-desgaste-y-reparacion.md`). */
	durabilidad?: number,
	/** Un cadáver del que se va a levantar una criatura: cuándo y quién (CRR-4 de `specs/archivo/61-criaturas.md`). */
	seLevantaEn?: number,
	quienSeLevanta?: string,
};

/**
 * El estado de un actor como datos planos (JSON). No guarda lo que se recalcula (los tiles visibles se recalculan al
 * moverse) ni la vigilancia del camino (se vuelve a tomar en su próximo turno).
 */
export function serializar(actor: Actor): ActorSerializado {
	const datos: ActorSerializado = { definicion: actor.idDefinicion, idInstancia: actor.idInstancia };
	if (actor.raza !== undefined) {
		datos.raza = actor.raza;
	}
	if (actor.traits.length > 0) {
		datos.traits = [...actor.traits];
	}
	if (Object.keys(actor.atributos).length > 0) {
		datos.atributos = { ...actor.atributos };
	}
	if (actor.trasfondo !== undefined) {
		datos.trasfondo = actor.trasfondo;
	}
	if (actor.nombrePropio !== undefined) {
		datos.nombre = actor.nombrePropio;
	}
	if (actor.posicion) {
		datos.posicion = { ...actor.posicion };
	}
	if (actor.statsComp?.salud) {
		datos.salud = actor.statsComp.salud.actual;
	}
	if (actor.aiComp) {
		const { estadoActual, proximoTurno, estaActivo, ultimaPosicionVista, busqueda, agresores, hogar, trabajo, sospecha, pista, oculto } = actor.aiComp;
		datos.ia = { estadoActual, proximoTurno, estaActivo };
		if (ultimaPosicionVista) {
			datos.ia.ultimaPosicionVista = { ...ultimaPosicionVista };
		}
		if (busqueda) {
			datos.ia.busqueda = { ...busqueda, centro: { ...busqueda.centro } };
		}
		if (agresores?.length) {
			datos.ia.agresores = [...agresores];
		}
		if (hogar) {
			datos.ia.hogar = { ...hogar };
		}
		if (trabajo) {
			datos.ia.trabajo = { ...trabajo };
		}
		if (sospecha) {
			datos.ia.sospecha = sospecha;
		}
		if (pista) {
			datos.ia.pista = { ...pista };
		}
		if (oculto) {
			datos.ia.oculto = true;
		}
	}
	if (actor.movimientoComp?.path) {
		datos.camino = actor.movimientoComp.path.map((tile) => ({ ...tile.posicion }));
	}
	if (actor.visionComp?.memoria) {
		datos.memoria = actor.visionComp.memoria.serializar();
	}
	const resumen = actor.visionComp?.resumen;
	if (resumen && (resumen.chunks.size || resumen.visitadas.size)) {
		datos.resumen = {
			chunks: [...resumen.chunks.values()].map((chunk) => ({ ...chunk })),
			visitadas: [...resumen.visitadas.values()].map((region) => ({ ...region })),
		};
	}
	if (actor.colorFondoPropio) {
		datos.colorFondo = actor.colorFondoPropio;
	}
	if (actor.inventarioComp) {
		datos.inventario = actor.inventarioComp.items.map(serializarItem);
		const equipados = RANURAS.filter((ranura) => itemEn(actor, ranura));
		if (equipados.length > 0) {
			datos.equipo = Object.fromEntries(equipados.map((ranura) => [ranura, serializarItem(itemEn(actor, ranura))]));
		}
	}
	if (actor.modificadores.length > 0) {
		datos.modificadores = actor.modificadores.map((modificador) => ({ ...modificador }));
	}
	if (actor.efectos.length > 0) {
		datos.efectos = actor.efectos.map((efecto) => ({ ...efecto }));
	}
	if (actor.actividad) {
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		const { vigilancia, niveles, camino, ...actividad } = actor.actividad;
		datos.actividad = actividad;
	}
	if (Object.keys(actor.skills).length > 0) {
		datos.skills = { ...actor.skills };
	}
	if (actor.carencias) {
		datos.carencias = { ...actor.carencias };
	}
	if (actor.recetasAprendidas.length > 0) {
		datos.recetasAprendidas = [...actor.recetasAprendidas];
	}
	if (actor.hechizosAprendidos.length > 0) {
		datos.hechizosAprendidos = [...actor.hechizosAprendidos];
	}
	if (Object.keys(actor.reputacion).length > 0) {
		datos.reputacion = { ...actor.reputacion };
	}
	if (actor.rumores.length > 0) {
		datos.rumores = actor.rumores.map((region) => ({ ...region }));
	}
	if (actor.variantesConocidas.length > 0) {
		datos.variantesConocidas = actor.variantesConocidas.map((region) => ({ ...region }));
	}
	if (actor.encargos.length > 0) {
		datos.encargos = copiar(actor.encargos);
	}
	if (Object.keys(actor.encargosTomados).length > 0) {
		datos.encargosTomados = copiar(actor.encargosTomados);
	}
	if (actor.notas.length > 0) {
		datos.notas = actor.notas.map((nota) => ({ ...nota }));
	}
	if (actor.chunksDescubiertos.size > 0) {
		datos.chunksDescubiertos = [...actor.chunksDescubiertos];
	}
	const enciclopedia = serializarEnciclopedia(actor);
	if (enciclopedia) {
		datos.enciclopedia = enciclopedia;
	}
	if (actor.mana !== undefined && Mana.actual(actor) < Mana.maximo(actor)) {
		datos.mana = Mana.actual(actor);
	}
	if (actor.sigiloso) {
		datos.sigiloso = true;
	}
	if (actor.stamina !== undefined && staminaDe(actor) < Stats.valor(actor, 'staminaMaxima')) {
		datos.stamina = staminaDe(actor);
	}
	if (actor.corriendo) {
		datos.corriendo = true;
	}
	if (actor.partes) {
		datos.partes = { ...actor.partes };
	}
	if (actor.dolor) {
		datos.dolor = actor.dolor;
	}
	if (actor.montando) {
		datos.montando = serializar(actor.montando as Actor);
	}
	if (actor.navegando) {
		datos.navegando = { ...actor.navegando };
	}
	if (actor.pasajero) {
		datos.pasajero = serializar(actor.pasajero as Actor);
	}
	if (actor.dueño !== undefined) {
		datos.dueño = actor.dueño;
	}
	if (actor.seguidor) {
		datos.seguidor = copiar(actor.seguidor);
	}
	if (actor.confianza) {
		datos.confianza = { ...actor.confianza };
	}
	if (actor.corral) {
		datos.corral = { ...actor.corral };
	}
	if (actor.nacioEn !== undefined) {
		datos.nacioEn = actor.nacioEn;
	}
	if (actor.atado) {
		datos.atado = true;
	}
	if (actor.vuelve) {
		datos.vuelve = copiar(actor.vuelve);
	}
	if (actor.recluta) {
		datos.recluta = copiar(actor.recluta);
	}
	if (actor.ultimoTrato !== undefined) {
		datos.ultimoTrato = actor.ultimoTrato;
	}
	if (actor.arrastrando) {
		datos.arrastrando = { ...actor.arrastrando };
	}
	if (actor.origen !== undefined) {
		datos.origen = actor.origen;
	}
	if (actor.locacion) {
		datos.locacion = { ...actor.locacion };
	}
	if (actor.ultimoFuegoEn !== undefined) {
		datos.ultimoFuegoEn = actor.ultimoFuegoEn;
	}
	if (actor.yaAterro) {
		datos.yaAterro = true;
	}
	if (actor.rasgosDescubiertos) {
		datos.rasgosDescubiertos = copiar(actor.rasgosDescubiertos);
	}
	if (actor.repuestoEn !== undefined) {
		datos.repuestoEn = actor.repuestoEn;
	}
	if (actor.mercanciaInicial) {
		datos.mercanciaInicial = { ...actor.mercanciaInicial };
	}
	return datos;
}

/**
 * Reconstruye un actor guardado con `serializar`, con los datos actuales de su definición. No lo ubica en el mapa ni
 * lo agrega a la cola de turnos: de eso se encarga quien carga la partida. Los tiles del camino se buscan en el `Mapa`
 * (se generan si hace falta); la memoria es por posición. Lanza un error si la definición del actor o de uno de sus items ya
 * no existe. Reserva los ids de instancia del actor y de sus items.
 */
export function deserializar(datos: ActorSerializado): Actor {
	let tipo: Tipo;
	try {
		tipo = Definiciones.obtener(datos.definicion).tipo;
	} catch (error) {
		throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ (error as Error).message }`);
	}
	if (tipo !== Tipo.ACTOR) {
		throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ datos.definicion } ya no es un actor (es ${ tipo })`);
	}

	let actor: Actor;
	try {
		actor = new Actor(datos.definicion, datos.idInstancia, datos.colorFondo, {
			raza: datos.raza, traits: datos.traits, atributos: datos.atributos, trasfondo: datos.trasfondo, nombre: datos.nombre,
		});
	} catch (error) {
		throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ (error as Error).message }`);
	}
	ContadorDeInstancias.reservar(datos.idInstancia);
	if (datos.posicion) {
		actor.posicion = { ...datos.posicion };
	}
	if (datos.salud !== undefined && actor.statsComp?.salud) {
		actor.statsComp.salud.actual = datos.salud;
	}
	if (datos.ia && actor.aiComp) {
		Object.assign(actor.aiComp, datos.ia);
		// Un emboscador nace oculto: sin el campo, ya lo habían descubierto.
		actor.aiComp.oculto = !!datos.ia.oculto;
		if (datos.ia.agresores) actor.aiComp.agresores = [...datos.ia.agresores];
		if (datos.ia.hogar) actor.aiComp.hogar = { ...datos.ia.hogar };
		if (datos.ia.trabajo) actor.aiComp.trabajo = { ...datos.ia.trabajo };
		if (datos.ia.pista) actor.aiComp.pista = { ...datos.ia.pista };
	}
	if (datos.camino && actor.movimientoComp) {
		actor.movimientoComp.path = datos.camino.map((posicion) => Mapa.obtenerTile(posicion));
	}
	if (datos.memoria && actor.visionComp) {
		// Por posición: cargar no genera los chunks que recuerda (PLE-1 de `specs/archivo/52-partidas-largas.md`).
		actor.visionComp.memoria = MemoriaDeTiles.deserializar(datos.memoria);
	}
	if (datos.resumen && actor.visionComp) {
		actor.visionComp.resumen = {
			chunks: new Map(datos.resumen.chunks.map((chunk) => [toString(chunk), { ...chunk }])),
			visitadas: new Map(datos.resumen.visitadas.map((region) => [claveDeRegion(region), { ...region }])),
		};
	}
	if (datos.modificadores) {
		actor.modificadores = datos.modificadores.map((modificador) => ({ ...modificador }));
	}
	if (datos.efectos) {
		// No se aplican con `Efectos.aplicar`: sus modificadores ya vienen en `modificadores`.
		datos.efectos.forEach(({ id }) => {
			try {
				RegistroDeEfectos.obtener(id);
			} catch (error) {
				throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ (error as Error).message }`);
			}
		});
		actor.efectos = datos.efectos.map((efecto) => ({ ...efecto }));
	}
	if (datos.actividad) {
		try {
			Actividades.obtener(datos.actividad.id);
		} catch (error) {
			throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ (error as Error).message }`);
		}
		// Recolectaba algo que ya no existe en los datos (las ramas caídas, que ahora son un item): no hay nada que seguir.
		const { id, recurso } = datos.actividad;
		if (id !== 'recolectar' || recurso === undefined || Definiciones.existe(recurso)) {
			actor.actividad = { ...datos.actividad };
		}
	}
	if (datos.skills) {
		Object.keys(datos.skills).forEach((id) => {
			if (!RegistroDeSkills.existe(id)) {
				throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: Skill desconocida: ${ id }`);
			}
		});
		actor.skills = { ...datos.skills };
	}
	if (datos.carencias) {
		// No se actualizan los umbrales: sus efectos ya vienen en `efectos`.
		Object.keys(datos.carencias).forEach((id) => {
			if (!RegistroDeNecesidades.existe(id)) {
				throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: Necesidad desconocida: ${ id }`);
			}
		});
		actor.carencias = { ...datos.carencias };
	} else {
		// Guardado antes de que tuviera necesidades (o antes de que existieran): empieza con las iniciales.
		const iniciales = Necesidades.iniciales(actor);
		if (iniciales) actor.carencias = iniciales;
	}
	if (datos.recetasAprendidas) {
		datos.recetasAprendidas.forEach((id) => {
			if (!RegistroDeRecetas.existe(id)) {
				throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: Receta desconocida: ${ id }`);
			}
		});
		actor.recetasAprendidas = [...datos.recetasAprendidas];
	}
	if (datos.hechizosAprendidos) {
		datos.hechizosAprendidos.forEach((id) => {
			if (!RegistroDeHechizos.existe(id)) {
				throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: Hechizo desconocido: ${ id }`);
			}
		});
		actor.hechizosAprendidos = [...datos.hechizosAprendidos];
	}
	if (datos.reputacion) {
		actor.reputacion = { ...datos.reputacion };
	}
	if (datos.rumores) {
		actor.rumores = datos.rumores.map(({ rx, ry }) => ({ rx, ry }));
	}
	if (datos.variantesConocidas) {
		actor.variantesConocidas = datos.variantesConocidas.map(({ rx, ry }) => ({ rx, ry }));
	}
	if (datos.encargos) {
		actor.encargos = copiar(datos.encargos).filter(({ id, modelo }) => {
			// Uno que ya no está en los datos no se puede cumplir ni cobrar: se olvida, y la carga sigue.
			if (!RegistroDeEncargos.existe(modelo)) console.warn(`El encargo ${ id } del actor ${ datos.idInstancia } es de un tipo que ya no existe: se ignora`);
			return RegistroDeEncargos.existe(modelo);
		});
	}
	if (datos.encargosTomados) {
		actor.encargosTomados = copiar(datos.encargosTomados);
	}
	if (datos.notas) {
		actor.notas = datos.notas.map(({ cx, cy, cz, texto }) => ({ cx, cy, cz, texto }));
	}
	if (datos.chunksDescubiertos) {
		actor.chunksDescubiertos = new Set(datos.chunksDescubiertos);
	}
	if (datos.enciclopedia) {
		actor.enciclopedia = deserializarEnciclopedia(datos.enciclopedia, datos.idInstancia);
	}
	if (datos.mana !== undefined) {
		actor.mana = datos.mana;
	}
	if (datos.sigiloso) {
		actor.sigiloso = true;
	}
	if (datos.stamina !== undefined) {
		actor.stamina = datos.stamina;
	}
	if (datos.corriendo) {
		actor.corriendo = true;
	}
	if (datos.partes) {
		// Una parte que su cuerpo ya no tiene (los datos cambiaron) se olvida.
		const suyas = Object.entries(datos.partes).filter(([id]) => parteDe(actor, id));
		if (suyas.length > 0) actor.partes = Object.fromEntries(suyas);
	}
	if (datos.dolor) {
		actor.dolor = datos.dolor;
	}
	if (datos.montando) {
		actor.montando = deserializar(datos.montando);
	}
	if (datos.navegando) {
		actor.navegando = { ...datos.navegando };
	}
	if (datos.pasajero) {
		actor.pasajero = deserializar(datos.pasajero);
	}
	if (datos.dueño !== undefined) {
		actor.dueño = datos.dueño;
	}
	if (datos.seguidor && actor.aiComp) {
		// El jefe se busca cuando están todos los actores (`rearmarRegistroDeSeguidores`).
		actor.seguidor = copiar(datos.seguidor);
		actor.aiComp.empezarASeguir({ esGanado: !!actor.ganado });
	}
	if (datos.confianza) {
		actor.confianza = { ...datos.confianza };
	}
	if (datos.corral) {
		actor.corral = { ...datos.corral };
	}
	if (datos.nacioEn !== undefined) {
		actor.nacioEn = datos.nacioEn;
	}
	if (datos.atado) {
		actor.atado = true;
	}
	if (datos.vuelve) {
		actor.vuelve = copiar(datos.vuelve);
	}
	if (datos.recluta) {
		actor.recluta = copiar(datos.recluta);
	}
	if (datos.ultimoTrato !== undefined) {
		actor.ultimoTrato = datos.ultimoTrato;
	}
	if (datos.arrastrando) {
		actor.arrastrando = { ...datos.arrastrando };
	}
	if (datos.origen !== undefined) {
		actor.origen = datos.origen;
	}
	if (datos.locacion) {
		actor.locacion = copiaDeRegion(datos.locacion);
	}
	if (datos.ultimoFuegoEn !== undefined) {
		actor.ultimoFuegoEn = datos.ultimoFuegoEn;
	}
	if (datos.yaAterro) {
		actor.yaAterro = true;
	}
	if (datos.rasgosDescubiertos) {
		actor.rasgosDescubiertos = copiar(datos.rasgosDescubiertos);
	}
	if (datos.repuestoEn !== undefined) {
		actor.repuestoEn = datos.repuestoEn;
	}
	if (datos.mercanciaInicial) {
		actor.mercanciaInicial = { ...datos.mercanciaInicial };
	}
	if (datos.inventario && actor.inventarioComp) {
		const items = datos.inventario.map((item) => deserializarItem(item, `del actor ${ datos.idInstancia }`));
		items.forEach((item) => ubicar(item, lugarDelActor(actor)));
		actor.inventarioComp.items.push(...items);
	}
	if (datos.equipo && actor.inventarioComp) {
		actor.inventarioComp.equipo = deserializarEquipo(datos.equipo, datos.idInstancia);
		actor.modificadores = sinLaArmaduraDeAntes(actor);
	}
	// Si lleva una luz encendida, ilumina (LUZ-2 de `specs/archivo/16-luz-y-fuego.md`).
	registrarPortador(actor);
	return actor;
}

/** Una copia profunda de un estado que ya es de datos planos. */
function copiar<T>(datos: T): T {
	return JSON.parse(JSON.stringify(datos)) as T;
}

/** La enciclopedia, solo con las categorías que tienen algo; sin ninguna, `undefined`. */
function serializarEnciclopedia(actor: Actor): ActorSerializado['enciclopedia'] {
	if (!actor.enciclopedia) return undefined;
	const conAlgo = CATEGORIAS_DE_LA_ENCICLOPEDIA.filter((categoria) => actor.enciclopedia[categoria].size > 0);
	if (conAlgo.length === 0) return undefined;
	return Object.fromEntries(conAlgo.map((categoria) => [categoria, [...actor.enciclopedia[categoria]]]));
}

/**
 * Reconstruye la enciclopedia. Un id que ya no existe en los datos (pueden cambiar entre versiones) se ignora con un aviso,
 * y la carga sigue (ENCC-5).
 */
function deserializarEnciclopedia(datos: NonNullable<ActorSerializado['enciclopedia']>, idActor: number): ReturnType<typeof enciclopediaVacia> {
	const enciclopedia = enciclopediaVacia();
	CATEGORIAS_DE_LA_ENCICLOPEDIA.forEach((categoria) => {
		const ids = categoria === 'terrenos' ? [...(datos.terrenos ?? []), ...(datos.lugares ?? [])] : datos[categoria] ?? [];
		ids.forEach((id) => {
			if (existeEnLaEnciclopedia(categoria, id)) {
				enciclopedia[categoria].add(id);
			} else {
				console.warn(`La enciclopedia del actor ${ idActor } tiene ${ id } en ${ categoria }, que ya no existe: se ignora`);
			}
		});
	});
	return enciclopedia;
}

function existeEnLaEnciclopedia(categoria: CategoriaDeLaEnciclopedia, id: string): boolean {
	if (categoria === 'efectos') return RegistroDeEfectos.existe(id);
	if (!Definiciones.existe(id)) return false;
	const tipo = Definiciones.obtener(id).tipo;
	if (categoria === 'criaturas') return tipo === Tipo.ACTOR;
	if (categoria === 'items') return tipo === Tipo.ITEM;
	return tipo === Tipo.TERRENO || tipo === Tipo.FEATURE;
}

/**
 * Reconstruye lo que tenía puesto. No se pone con `ponerEquipo`: sus modificadores ya vienen en `modificadores`. Lanza
 * un error que nombra el item si ya no va en la ranura en que estaba (los datos cambiaron).
 */
function deserializarEquipo(equipo: Partial<Record<Ranura, ItemSerializado>>, idActor: number): Partial<Record<Ranura, Item>> {
	const resultado: Partial<Record<Ranura, Item>> = {};
	Object.entries(equipo).forEach(([ranura, datosItem]) => {
		const item = deserializarItem(datosItem, `del actor ${ idActor }`);
		if (ranuraDe(item) !== ranura) {
			throw new Error(`No se puede reconstruir el item ${ item.idInstancia } (${ item.idDefinicion }) del actor ${ idActor }: ya no va en la ranura ${ ranura }`);
		}
		resultado[ranura as Ranura] = item;
	});
	return resultado;
}

/**
 * Una partida de antes de las partes del cuerpo guardó la armadura de cada pieza como un modificador del stat `armadura`; ahora protege las
 * partes que cubre (`armaduraEn`): sin quitarlo, contaría dos veces.
 */
function sinLaArmaduraDeAntes(actor: Actor): Modificador[] {
	const piezas = new Map(itemsEquipados(actor).filter((item) => item.armaduraComp?.armadura).map((item) => [fuenteDelEquipo(item), item]));
	if (piezas.size === 0) return actor.modificadores;
	return actor.modificadores.filter(({ fuente, stat }) => {
		const daSuya = piezas.get(fuente)?.armaduraComp.modificadores?.some((modificador) => modificador.stat === 'armadura');
		return stat !== 'armadura' || !piezas.has(fuente) || daSuya;
	});
}

export function serializarItem(item: Item): ItemSerializado {
	const datos: ItemSerializado = { definicion: item.idDefinicion, idInstancia: item.idInstancia };
	if (item.cantidad > 1) {
		datos.cantidad = item.cantidad;
	}
	if (item.encendida) {
		datos.encendida = true;
	}
	if (item.luzComp && item.restante !== item.combustibleMaximo) {
		datos.restante = item.restante;
	}
	if (item.podredumbre !== undefined) {
		// Sin ponerlo al día: lo que falta contar pasó en el mismo lugar, y se cuenta igual al cargar (como en un chunk descargado).
		datos.podredumbre = item.podredumbre;
		datos.revisadoEn = item.revisadoEn;
		if (item.porDescongelar !== undefined) datos.porDescongelar = item.porDescongelar;
	}
	if (item.compradoEn !== undefined) {
		datos.compradoEn = item.compradoEn;
	}
	if (item.durabilidad !== undefined) {
		datos.durabilidad = item.durabilidad;
	}
	if (item.seLevantaEn !== undefined) {
		datos.seLevantaEn = item.seLevantaEn;
		datos.quienSeLevanta = item.quienSeLevanta;
	}
	return datos;
}

/**
 * Reconstruye un item (de un inventario o del piso), con su cantidad, y reserva su id. Lanza un error que nombra el id
 * y `donde` está (`del actor 3`, `del tile 0-0-0 4,5`) si ya no es un item o si la cantidad ya no es válida (un item que
 * dejó de ser apilable).
 */
export function deserializarItem(datos: ItemSerializado, donde: string): Item {
	let item: Item;
	try {
		item = new Item(datos.definicion, datos.idInstancia, datos.cantidad ?? 1);
	} catch (error) {
		throw new Error(`No se puede reconstruir el item ${ datos.idInstancia } ${ donde }: ${ (error as Error).message }`);
	}
	if (item.luzComp) {
		item.encendida = !!datos.encendida;
		item.restante = Math.min(datos.restante ?? item.combustibleMaximo, item.combustibleMaximo);
	}
	// Sin el campo (una partida de antes de que se pudriera), el de un item nuevo.
	if (item.podredumbre !== undefined && datos.podredumbre !== undefined) {
		item.podredumbre = datos.podredumbre;
		item.revisadoEn = datos.revisadoEn ?? item.revisadoEn;
		item.porDescongelar = datos.porDescongelar;
	}
	if (datos.compradoEn !== undefined) {
		item.compradoEn = datos.compradoEn;
	}
	if (datos.durabilidad !== undefined && item.durabilidadMaxima !== undefined) {
		item.durabilidad = datos.durabilidad;
	}
	// Si la criatura ya no existe en los datos, no se levanta.
	if (datos.seLevantaEn !== undefined && datos.quienSeLevanta && Definiciones.existe(datos.quienSeLevanta)) {
		item.seLevantaEn = datos.seLevantaEn;
		item.quienSeLevanta = datos.quienSeLevanta;
	}
	ContadorDeInstancias.reservar(datos.idInstancia);
	return item;
}
