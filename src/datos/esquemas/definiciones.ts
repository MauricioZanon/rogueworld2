import { IDS_CUALIDADES } from '../../entidades/cualidades';
import { Tipo } from '../../entidades/Tipos';
import { FLAGS } from '../../types/types';
import {
	esquemaAbreSellos, esquemaArma, esquemaArmadura, esquemaArrojadizo, esquemaBote, esquemaCalor, esquemaCama, esquemaCebo, esquemaNasa, esquemaPosada, esquemaTaller, esquemaCerradura, esquemaCombate, esquemaComercio, esquemaContenedor, esquemaContrato, esquemaCrece, esquemaCualidades, esquemaDesarmar, esquemaDomable, esquemaGanado, esquemaGuarda, esquemaIA, esquemaInflamable, esquemaInventario, esquemaLuzFeature, esquemaMontura, esquemaMunicion, esquemaProduce,
	esquemaLazo, esquemaLectura, esquemaLuzItem, esquemaMaestro, esquemaPergamino, esquemaMecanismo, esquemaMovimiento, esquemaNombre, esquemaPaso, esquemaPeligroDeFeature, esquemaPeligros, esquemaRebrota, esquemaRecoleccion, esquemaRecolecciones, esquemaRender, esquemaRomper, esquemaSantuario, esquemaSemilla, esquemaStats, esquemaTranca, esquemaUso,
	esquemaVision
} from './componentes';
import { z } from './zod';

/** Formato de los ids de las definiciones: minúsculas, dígitos y guiones bajos, empezando por una letra. */
export const FORMATO_ID = /^[a-z][a-z0-9_]*$/;

export const esquemaId = z.string().regex(FORMATO_ID, { error: `formato inválido (se esperaba ${ FORMATO_ID.source })` });

/** Un item (o, en el resultado de una receta, una feature) y cuántos: 1 por defecto. */
export const esquemaCantidadDeReceta = z.strictObject({
	id: esquemaId,
	cantidad: z.number().int().min(1).optional(),
});

/**
 * Una herramienta que pide una receta o una reparación: una cualidad con un nivel mínimo (1 por defecto). No se consume, pero se
 * desgasta (spec `specs/archivo/54-desgaste-y-reparacion.md`, DUD-3).
 */
export const esquemaHerramientaDeReceta = z.strictObject({
	cualidad: z.enum(IDS_CUALIDADES, {
		error: (problema) => `cualidad desconocida: ${ String(problema.input) } (se esperaba ${ IDS_CUALIDADES.join(', ') })`,
	}),
	nivel: z.number().int().min(1).optional(),
});

/** Lo que gasta una receta o una reparación: cada componente es una lista de alternativas. */
export const esquemaComponentesDeReceta = z.array(
	z.array(esquemaCantidadDeReceta).min(1, { error: 'cada componente tiene que tener al menos una alternativa' })
).min(1, { error: 'tiene que gastar algo: al menos un componente' });

/**
 * Cómo se repara un item sin receta (DUR-2 de `specs/archivo/54-desgaste-y-reparacion.md`), con el formato de las recetas y como si se lo
 * hiciera entero: `requisitosDeReparacion` lo escala por lo que le falta. Las referencias las valida `cargarRecetas`.
 */
export const esquemaReparacion = z.strictObject({
	skill: esquemaId.optional(),
	nivel: z.number().int().min(0).optional(),
	componentes: esquemaComponentesDeReceta,
	herramientas: z.array(esquemaHerramientaDeReceta).optional(),
	/** Features de las que tiene que haber una en el tile del actor o al lado (alternativas). */
	cerca: z.array(esquemaId).min(1, { error: 'tiene que tener al menos una feature' }).optional(),
	/** Segundos de juego. */
	tiempo: z.number().positive(),
}).superRefine((reparacion, contexto) => {
	if (reparacion.nivel !== undefined && reparacion.skill === undefined) {
		contexto.addIssue({ code: 'custom', path: ['nivel'], message: 'pide una skill: sin skill no hay nivel' });
	}
});

export type DatosReparacion = z.infer<typeof esquemaReparacion>;

export const esquemaFlags = z.array(z.enum(FLAGS, {
	error: (problema) => `flag desconocido: ${ String(problema.input) }`,
}));

/** Los campos que tiene toda definición. */
const camposComunes = {
	/** Identifica a la definición: lo usan `crearEntidad`, `obtenerDefinicion` y las referencias entre definiciones. */
	id: esquemaId,
	nombreComp: esquemaNombre,
	renderComp: esquemaRender,
	/** Sin flags equivale a `[]`. */
	flags: esquemaFlags.optional(),
	/**
	 * Qué es, en una o dos frases para el jugador (no sus números: los deduce la entrada de la enciclopedia; spec
	 * `specs/archivo/25-ayuda-en-el-juego.md`, AYD-1). Se hereda con `copiaDe`. Sin el campo, la entrada usa solo lo deducido.
	 */
	descripcion: z.string().regex(/\S/, { error: 'no puede estar vacío' }).optional(),
};

export const esquemaTerreno = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.TERRENO),
	/** Id del terreno en que se convierte al excavarlo: tiene que ser un terreno con el flag `PISO`. */
	pisoEquivalente: esquemaId.optional(),
	/** Una puerta cerrada: el id del terreno en que se convierte al abrirla (la puerta abierta). */
	abrir: esquemaId.optional(),
	/** Una puerta abierta: el id del terreno en que se convierte al cerrarla (la puerta cerrada). */
	cerrar: esquemaId.optional(),
	/**
	 * Cuánto más tarda el próximo turno de un actor que entra en este terreno (por ejemplo, 2 en el agua poco
	 * profunda). Sin el campo, 1. Un camino cuesta menos (0,8: LPA-3 de `specs/archivo/62-locaciones-por-nivel.md`), pero no mucho: el A* estima los pasos
	 * que faltan a 1, así que con uno más barato podría no encontrar el mejor.
	 */
	costoMovimiento: z.number().min(0.8).optional(),
	/** Un paso angosto (el respiradero, LPD-1 de la misma spec): con qué fracción del peso máximo, como mucho, se pasa. */
	cargaMaxima: z.number().positive().max(1).optional(),
	/** A merced del viento (la cumbre de los guivernos, LPD-2 de la misma spec): cuando nieva, ahí es una ventisca. */
	expuesto: z.literal(true).optional(),
	/** Arde: cuánto, cómo se propaga y en qué queda (ver `entidades/fuego/Fuego.ts`). Sin el campo, no arde. */
	inflamable: esquemaInflamable.optional(),
	/**
	 * Un recurso: se tala, se corta, se mina (ver `entidades/recoleccion.ts`). Sin `queda`, queda en su `pisoEquivalente`. Una lista, si
	 * tiene varios (el pasto se corta y se ara). Al cargar, la definición tiene el primero en `recoleccion` y todos en `recolecciones`.
	 */
	recoleccion: esquemaRecolecciones.optional(),
	/**
	 * Se bebe, y es la chance (de 0 a 1) de que enferme (HRV-1 de `specs/archivo/55-agricultura-y-conservacion.md`): el lago, 0,1; el barro,
	 * 0,4. El agua sin el campo es limpia.
	 */
	aguaSucia: z.number().positive().max(1).optional(),
	/** El agua del mar (HRV-1): no se bebe ni llena un frasco. */
	aguaSalada: z.literal(true).optional(),
	/**
	 * El agua llega hasta el techo (BOT-3 de `specs/archivo/67-pesca-y-botes.md`), un pasaje inundado: sin superficie, no se pesca ni flota una balsa.
	 */
	sumergido: z.literal(true).optional(),
	/** Cerrada con llave (spec `specs/archivo/20-cerraduras-y-barreras.md`, BARD-1): se abre con su llave o se fuerza. */
	cerradura: esquemaCerradura.optional(),
	/** Una puerta cerrada que se cierra con llave: el id del terreno con `cerradura` en que se convierte. */
	cerrarConLlave: z.string().optional(),
	/** Trabada: se destraba solo del lado de la tranca. */
	tranca: esquemaTranca.optional(),
	/** Se rompe a golpes (la madera). */
	romper: esquemaRomper.optional(),
	/** Se desarma (spec `specs/archivo/23-construccion-y-muebles.md`, COND-2). Sin `queda`, queda en su `pisoEquivalente`. */
	desarmar: esquemaDesarmar.optional(),
	/** Intransitable salvo para quien cumple alguna condición (spec `specs/archivo/36-transitabilidad-por-actor.md`, TRA-2): el agua profunda. */
	paso: esquemaPaso.optional(),
	/** Le aplica un efecto a quien entra o termina su turno ahí (PELT-1): el agua moja. */
	peligro: esquemaPeligros.optional(),
	/**
	 * El terreno con que se ve y se comporta con la media del día bajo `UMBRAL_DE_NIEVE`, en la superficie (spec
	 * `specs/archivo/53-renovacion-del-mundo.md`, RNI-1): el pasto, la nieve. Ver `mapa/invierno.ts`.
	 */
	enInvierno: esquemaId.optional(),
	/** El terreno con que se ve y se comporta con la media del día bajo `UMBRAL_DE_HIELO` (RNI-1): el agua, el hielo. */
	alHelarse: esquemaId.optional(),
	/** Un piso: el terreno con el flag `TECHADO` en que queda al techarlo (TCH-1 de `specs/archivo/56-refugio-y-base.md`). Sin el campo, no se techa. */
	alTechar: esquemaId.optional(),
	/** Da luz (SUB-3 de `specs/archivo/63-subsuelo-profundo.md`): el magma, un hongo luminoso. */
	luzComp: esquemaLuzFeature.optional(),
	/** Da calor (SUB-3 de la misma spec): el magma. */
	calor: esquemaCalor.optional(),
}).superRefine((terreno, contexto) => {
	if (terreno.aguaSalada && terreno.aguaSucia !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['aguaSucia'], message: 'el agua salada no se bebe: no puede tener aguaSucia' });
	}
	if (terreno.paso && !terreno.flags?.includes('INTRANSITABLE')) {
		contexto.addIssue({ code: 'custom', path: ['paso'], message: 'solo un terreno INTRANSITABLE puede tener paso' });
	}
	// BARD-2: lo que tiene cerradura o tranca no se abre sin más.
	if (terreno.cerradura && terreno.abrir !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['abrir'], message: 'una puerta con cerradura se abre con la llave: no puede tener abrir' });
	}
	if (terreno.tranca && terreno.abrir !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['abrir'], message: 'una puerta trabada se destraba antes de abrirla: no puede tener abrir' });
	}
	if (terreno.cerradura && terreno.tranca) {
		contexto.addIssue({ code: 'custom', path: ['tranca'], message: 'una puerta no puede tener cerradura y tranca a la vez' });
	}
});

export const esquemaFeature = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.FEATURE),
	/** Da luz, siempre (ver `utils/luz/Luz.ts`). */
	luzComp: esquemaLuzFeature.optional(),
	/** Un recurso (o varios, como en un terreno): se junta (ver `entidades/recoleccion.ts`). Sin `queda`, la feature desaparece al recolectarla. */
	recoleccion: esquemaRecolecciones.optional(),
	/** Un mecanismo (la palanca, spec `specs/archivo/20-cerraduras-y-barreras.md`, BARD-3): al accionarlo cambia los terrenos de alrededor. */
	mecanismo: esquemaMecanismo.optional(),
	/** Se desarma (spec `specs/archivo/23-construccion-y-muebles.md`, COND-2). Sin `queda`, desaparece. */
	desarmar: esquemaDesarmar.optional(),
	/** Una cama (COND-3): durmiendo encima, el cansancio baja más rápido. */
	cama: esquemaCama.optional(),
	/** Un taller mejor (LPA-2 y LPD-1 de `specs/archivo/62-locaciones-por-nivel.md`): sirve para lo que pide otro, y más rápido. */
	taller: esquemaTaller.optional(),
	/** Da calor (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-2): sube la sensación térmica de quien está cerca. */
	calor: esquemaCalor.optional(),
	/** Un contenedor (spec `specs/archivo/24-contenedores.md`, CTD-1): los items de su tile están adentro. */
	contenedor: esquemaContenedor.optional(),
	/** Un contenedor cerrado con llave (CTD-2): no se abre hasta abrirle la cerradura o forzarla. */
	cerradura: esquemaCerradura.optional(),
	/** Un santuario (spec `specs/archivo/35-aprender-hechizos.md`, SAN-1): enseña sus hechizos a quien medita junto a él. */
	santuario: esquemaSantuario.optional(),
	/** Un carro (spec `specs/archivo/43-monturas-y-carros.md`, MOND-4; ver `entidades/monturas.ts`): se engancha y sigue a quien lo arrastra. Pide `contenedor`. */
	carro: z.literal(true).optional(),
	/** Vuelve a crecer (spec `specs/archivo/53-renovacion-del-mundo.md`, RNR-1): un arbusto cosechado, en qué feature, en cuántos días y en qué estaciones. */
	rebrota: esquemaRebrota.optional(),
	/** La etapa de un cultivo que todavía crece (AGR-2 de `specs/archivo/55-agricultura-y-conservacion.md`): en qué se convierte y qué lo mata. */
	crece: esquemaCrece.optional(),
	/** Un lazo (TRP-1 de `specs/archivo/56-refugio-y-base.md`): atrapa solo a los animales de su chunk. */
	lazo: esquemaLazo.optional(),
	/** Un lazo disparado: la feature en que queda al rearmarlo (TRP-1). */
	rearma: esquemaId.optional(),
	/** Una nasa (NAS-1 de `specs/archivo/67-pesca-y-botes.md`): los peces que atrapa quedan adentro. Pide `contenedor`. */
	nasa: esquemaNasa.optional(),
	/** Un hoyo en el hielo (HIE-2 de la misma spec; ver `mapa/pesca/hoyos.ts`): se pesca y se bebe del agua de abajo, y se cierra solo. */
	hoyo: z.literal(true).optional(),
	/** Un bote (BOT-1 de la misma spec; ver `entidades/botes.ts`): se mueve por el agua con quien está encima. Pide `contenedor`. */
	bote: esquemaBote.optional(),
	/** Una trampa (TRP-3): lo que le hace a quien entra. */
	peligro: esquemaPeligroDeFeature.optional(),
	/** Cuántos turnos pierde quien cae en la trampa (TRP-3). Pide `peligro`. */
	atrapa: z.number().int().min(1).optional(),
}).superRefine((feature, contexto) => {
	if (feature.atrapa !== undefined && !feature.peligro) {
		contexto.addIssue({ code: 'custom', path: ['atrapa'], message: 'pide peligro: solo una trampa atrapa' });
	}
	if (feature.rebrota && feature.crece) {
		contexto.addIssue({ code: 'custom', path: ['crece'], message: 'una feature rebrota o crece, no las dos: cada una cuenta los días desde que apareció' });
	}
	if (feature.cerradura && !feature.contenedor) {
		contexto.addIssue({ code: 'custom', path: ['cerradura'], message: 'solo un contenedor (un cofre) puede tener cerradura' });
	}
	if (feature.nasa && !feature.contenedor) {
		contexto.addIssue({ code: 'custom', path: ['nasa'], message: 'una nasa tiene que ser un contenedor: los peces quedan adentro' });
	}
	if (feature.bote && !feature.contenedor) {
		contexto.addIssue({ code: 'custom', path: ['bote'], message: 'un bote tiene que ser un contenedor: lleva los items de su tile' });
	}
	if (feature.carro && !feature.contenedor) {
		contexto.addIssue({ code: 'custom', path: ['carro'], message: 'un carro tiene que ser un contenedor: lleva los items de su tile' });
	}
});

/** Un jefe: su nombre propio y su botín asegurado (CRJ-1 de `specs/archivo/61-criaturas.md`; ver `entidades/jefes.ts`). */
export type DatosJefe = z.infer<typeof esquemaJefe>;

/** Lo que lleva un actor que pone la fábrica de una locación: `cuantos` sorteos en esa tabla de `botin.json`. */
const esquemaBotinDeActor = z.strictObject({ tabla: esquemaId, cuantos: z.number().int().min(1) });

const esquemaJefe = z.strictObject({ nombre: z.string().regex(/\S/, { error: 'no puede estar vacío' }), botin: esquemaBotinDeActor });

export const esquemaActor = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.ACTOR),
	/** El id de su facción (`facciones.json`): decide a quién ataca. Sin facción, es neutral con quien no le sea hostil. */
	faccion: esquemaId.optional(),
	/**
	 * El id de su cuerpo (`cuerpos.json`, spec `specs/archivo/50-partes-del-cuerpo.md`, PCD-2): en qué partes recibe los golpes. Sin el campo, no
	 * tiene partes, como con `simple`.
	 */
	cuerpo: esquemaId.optional(),
	statsComp: esquemaStats.optional(),
	visionComp: esquemaVision.optional(),
	/** Su ataque natural y su armadura natural; sin él, pelea con `DAÑO_DESARMADO_POR_DEFECTO` y sin armadura. */
	combateComp: esquemaCombate.optional(),
	aiComp: esquemaIA.optional(),
	movimientoComp: esquemaMovimiento.optional(),
	/** Puede cargar items (y empieza con los de `inicial`). */
	inventarioComp: esquemaInventario.optional(),
	/** Las necesidades que tiene (ids de `necesidades.json`: el jugador, `hunger`, `thirst` y `fatigue`). Sin el campo, ninguna. */
	necesidades: z.array(esquemaId).optional(),
	/** El item que deja al morir, debajo de lo que llevaba (un item que no se apila). Sin el campo, ninguno. */
	cadaver: esquemaId.optional(),
	/**
	 * Las recetas que conoce desde que se crea (ids de `recetas.json`, spec `specs/archivo/22-aprender-recetas.md`, APD-1): el jugador,
	 * las básicas. Sin el campo, ninguna.
	 */
	recetasIniciales: z.array(esquemaId)
		.refine((ids) => new Set(ids).size === ids.length, { error: 'una receta repetida' })
		.optional(),
	/**
	 * Los hechizos que conoce desde que se crea (ids de `hechizos.json`, MAGN-1 de `specs/archivo/38-contenido-magico.md`), en el orden en que la
	 * IA los prefiere: el chamán, el nigromante. Sin el campo, ninguno.
	 */
	hechizosIniciales: z.array(esquemaId)
		.refine((ids) => new Set(ids).size === ids.length, { error: 'un hechizo repetido' })
		.optional(),
	/** Compra y vende (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, ALDD-2): un mercader. Pide `inventarioComp`. */
	comercio: esquemaComercio.optional(),
	/** Enseña recetas y skills por monedas (ALDD-2): un maestro. Pide `inventarioComp`. */
	maestro: esquemaMaestro.optional(),
	/** Habla (ALDD-2): lo que dice al saludar, una frase por vez. Sin el campo, no se puede hablar con él. */
	saludos: z.array(z.string().min(1)).min(1).optional(),
	/** Alquila las camas de su posada (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`). Pide `inventarioComp`. */
	posada: esquemaPosada.optional(),
	/** Puede seguir a alguien (SEG-1 de `specs/archivo/66-seguidores.md`). Con `precio` o `salario`, pide `inventarioComp`. */
	contrato: esquemaContrato.optional(),
	/** Se amansa con comida (DOM-2 de `specs/archivo/68-domar-y-criar.md`). Pide `ganado`. */
	domable: esquemaDomable.optional(),
	/** Es un animal de corral (puntos 2 y 3 de la misma spec): lo que come y su cría. */
	ganado: esquemaGanado.optional(),
	/** Lo que da en el corral (GAN-1 de la misma spec). Pide `ganado`. */
	produce: esquemaProduce.optional(),
	/** El nivel con que empieza en cada skill (ids de `skills.json`): el mercenario. Sin el campo, en ninguna. */
	skillsIniciales: z.record(esquemaId, z.number().int().min(1).max(10)).optional(),
	/** Abre los sellos de su torre a quien se ganó su confianza (LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`). */
	abreSellos: esquemaAbreSellos.optional(),
	/** Lo que cuida un guardián (LPC-3 de la misma spec): para el estado `guardian`. */
	guarda: esquemaGuarda.optional(),
	/** Se monta (spec `specs/archivo/43-monturas-y-carros.md`, MOND-2): el caballo, la mula. */
	montura: esquemaMontura.optional(),
	/**
	 * Lo que lleva, además de lo de `inventarioComp.inicial`, cuando lo crea la fábrica de una locación: `cuantos` sorteos en esa tabla de
	 * `botin.json`, con el nivel de la locación (BTN-4 de `specs/archivo/57-niveles-del-mundo.md`). Pide `inventarioComp`.
	 */
	botin: esquemaBotinDeActor.optional(),
	/**
	 * Es un jefe (spec `specs/archivo/61-criaturas.md`, CRJ-1; ver `entidades/jefes.ts`): su nombre propio y su botín asegurado, además del
	 * `botin`. Tiene el doble de vida y no huye. Pide `inventarioComp`.
	 */
	jefe: esquemaJefe.optional(),
}).superRefine((actor, contexto) => {
	(['botin', 'jefe'] as const).filter((campo) => actor[campo] && !actor.inventarioComp).forEach((campo) => {
		contexto.addIssue({ code: 'custom', path: [campo], message: 'falta inventarioComp: no tiene dónde llevarlo' });
	});
	if (actor.combateComp?.regenera && !actor.cadaver) {
		contexto.addIssue({ code: 'custom', path: ['cadaver'], message: 'falta: quien se regenera se levanta de su cadáver' });
	}
	if (actor.posada && !actor.inventarioComp) {
		contexto.addIssue({ code: 'custom', path: ['posada'], message: 'falta inventarioComp: cobra con las monedas que lleva' });
	}
	if (actor.contrato && (actor.contrato.precio > 0 || actor.contrato.salario > 0) && !actor.inventarioComp) {
		contexto.addIssue({ code: 'custom', path: ['contrato'], message: 'falta inventarioComp: cobra con las monedas que lleva' });
	}
	if (actor.domable && !actor.ganado) {
		contexto.addIssue({ code: 'custom', path: ['domable'], message: 'falta ganado: en eso se convierte al amansarlo' });
	}
	if (actor.ganado && !(actor.domable && actor.cadaver)) {
		contexto.addIssue({ code: 'custom', path: ['ganado'], message: 'falta domable o cadaver' });
	}
	if (actor.produce && !actor.ganado) {
		contexto.addIssue({ code: 'custom', path: ['produce'], message: 'falta ganado: da según lo que come' });
	}
	if ((actor.comercio || actor.maestro) && !actor.inventarioComp) {
		contexto.addIssue({ code: 'custom', path: [actor.comercio ? 'comercio' : 'maestro'], message: 'falta inventarioComp: cobra y paga con las monedas que lleva' });
	}
	// La salud máxima y el peso máximo se derivan de los atributos (ver `entidades/stats/derivados.ts`).
	if (actor.statsComp?.base) return;
	if (actor.statsComp?.salud) {
		contexto.addIssue({ code: 'custom', path: ['statsComp', 'base'], message: 'falta: la salud máxima se deriva de CON' });
	}
	if (actor.inventarioComp) {
		contexto.addIssue({ code: 'custom', path: ['statsComp', 'base'], message: 'falta: el peso máximo que puede cargar se deriva de STR' });
	}
});

export const esquemaItem = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.ITEM),
	/** En kg: el de una unidad (una pila pesa esto por su cantidad). */
	peso: z.number().nonnegative(),
	/** Varias unidades forman una pila: un solo item con `cantidad`. Sin el campo, no. */
	apilable: z.boolean().optional(),
	/** Se empuña en la mano principal (ver `entidades/equipo.ts`). */
	armaComp: esquemaArma.optional(),
	/** Se lleva puesto en su ranura (ver `entidades/equipo.ts`). */
	armaduraComp: esquemaArmadura.optional(),
	/** Se come, se bebe o se usa, y se gasta (ver `acciones/Usar.ts`). */
	usoComp: esquemaUso.optional(),
	/** Se arroja bien: su daño al arrojarlo (ver `entidades/distancia.ts`). */
	arrojadizoComp: esquemaArrojadizo.optional(),
	/** Una munición que suma daño al disparo (ver `ataqueADistancia`). Cuál dispara cada arma lo dice su `armaComp.disparo.municion`. */
	municionComp: esquemaMunicion.optional(),
	/** Da luz encendido y equipado, en la mano secundaria, y se gasta (ver `entidades/luces.ts`). */
	luzComp: esquemaLuzItem.optional(),
	/** Sirve de herramienta: sus cualidades con su nivel (ver `entidades/herramientas.ts`). */
	cualidades: esquemaCualidades.optional(),
	/** Un recurso: se carnea (un cadáver, ver `entidades/recoleccion.ts`). Desaparece al recolectarlo: no tiene `queda`. */
	recoleccion: esquemaRecoleccion.optional(),
	/**
	 * Segundos de juego hasta que se pudre a temperatura normal (spec `specs/archivo/19-heridas-y-enfermedades.md`, HERD-3): cada instancia
	 * guarda cuánto se pudrió (`podredumbre`, ver `entidades/perecedero.ts`). Comer algo podrido intoxica. Sin el campo, no se pudre.
	 */
	perecedero: z.number().positive().optional(),
	/** Se siembra en la tierra labrada (AGR-3 de `specs/archivo/55-agricultura-y-conservacion.md`; ver `acciones/Sembrar.ts`). */
	semillaComp: esquemaSemilla.optional(),
	/** Se lee y enseña recetas: un libro o un patrón (spec `specs/archivo/22-aprender-recetas.md`, APD-3; ver `entidades/lectura.ts`). */
	lecturaComp: esquemaLectura.optional(),
	/** Lleva escrito un hechizo, que lanza quien lo lee (spec `specs/archivo/34-mana-y-hechizos.md`, PERG-1; ver `entidades/magia/pergaminos.ts`). */
	pergaminoComp: esquemaPergamino.optional(),
	/** Lo que vale una unidad, en monedas (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, ALDD-1). Sin el campo, no se comercia. */
	valor: z.number().int().nonnegative().optional(),
	/**
	 * Cuántos usos aguanta entero (spec `specs/archivo/54-desgaste-y-reparacion.md`, DUR-1; ver `entidades/durabilidad.ts`): se gasta, se rompe y se
	 * repara. Sin el campo, no se gasta. Pide una receta que lo dé o una `reparacion` (lo valida `cargarRecetas`).
	 */
	durabilidad: z.number().int().min(1).optional(),
	/** Cómo se repara, si no tiene receta (DUR-2). */
	reparacion: esquemaReparacion.optional(),
	/** Sirve de carnada (PSC-3 de `specs/archivo/67-pesca-y-botes.md`; ver `entidades/pesca.ts`). */
	cebo: esquemaCebo.optional(),
}).superRefine((item, contexto) => {
	if (item.recoleccion?.pone !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['recoleccion', 'pone'], message: 'solo un terreno pone una feature' });
	}
	if (item.durabilidad !== undefined && item.apilable) {
		contexto.addIssue({ code: 'custom', path: ['durabilidad'], message: 'un item con durabilidad no puede ser apilable: cada uno tiene la suya' });
	}
	if (item.reparacion && item.durabilidad === undefined) {
		contexto.addIssue({ code: 'custom', path: ['reparacion'], message: 'pide durabilidad: lo que no se gasta no se repara' });
	}
	if (item.lecturaComp && item.usoComp) {
		contexto.addIssue({ code: 'custom', path: ['usoComp'], message: 'un item que se lee (lecturaComp) no se usa: los dos se eligen con la tecla de usar' });
	}
	if (item.pergaminoComp && (item.usoComp || item.lecturaComp || item.armaComp || item.armaduraComp || item.luzComp)) {
		contexto.addIssue({ code: 'custom', path: ['pergaminoComp'], message: 'un pergamino solo se lee para lanzar su hechizo: no puede tener usoComp, lecturaComp, armaComp, armaduraComp ni luzComp' });
	}
	if (item.pergaminoComp && !item.apilable) {
		contexto.addIssue({ code: 'custom', path: ['apilable'], message: 'un pergamino tiene que ser apilable' });
	}
	if (item.recoleccion?.queda !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['recoleccion', 'queda'], message: 'un item recolectado desaparece: no puede tener queda' });
	}
	if (item.recoleccion && item.apilable) {
		contexto.addIssue({ code: 'custom', path: ['apilable'], message: 'un item con recoleccion no puede ser apilable: se recolecta entero' });
	}
	if (item.luzComp && (item.armaComp || item.armaduraComp)) {
		contexto.addIssue({ code: 'custom', path: ['luzComp'], message: 'un item de luz va en la mano secundaria: no puede tener armaComp ni armaduraComp' });
	}
	if (item.luzComp && item.apilable) {
		contexto.addIssue({ code: 'custom', path: ['apilable'], message: 'un item de luz no puede ser apilable: cada uno tiene su combustible' });
	}
	if (item.luzComp && item.perecedero !== undefined) {
		contexto.addIssue({ code: 'custom', path: ['perecedero'], message: 'un item de luz no puede ser perecedero' });
	}
	if (item.armaComp && item.armaduraComp) {
		contexto.addIssue({ code: 'custom', path: ['armaduraComp'], message: 'un item no puede tener armaComp y armaduraComp: va en una sola ranura' });
	}
	if (item.apilable && (item.armaComp || item.armaduraComp)) {
		contexto.addIssue({ code: 'custom', path: ['apilable'], message: 'un item apilable no se puede equipar (no puede tener armaComp ni armaduraComp)' });
	}
});

const TIPOS_DEFINIDOS = [Tipo.TERRENO, Tipo.FEATURE, Tipo.ACTOR, Tipo.ITEM];

/** Cualquier definición: el campo `tipo` decide con qué esquema se valida el resto. */
export const esquemaDefinicion = z.discriminatedUnion('tipo', [esquemaTerreno, esquemaFeature, esquemaActor, esquemaItem], {
	error: (problema) => problema.code === 'invalid_union'
		? `inválido: se esperaba ${ TIPOS_DEFINIDOS.join(', ') }`
		: undefined,
});

export type DefinicionTerreno = z.infer<typeof esquemaTerreno>;
export type DefinicionFeature = z.infer<typeof esquemaFeature>;
export type DefinicionActor = z.infer<typeof esquemaActor>;
export type DefinicionItem = z.infer<typeof esquemaItem>;
export type Definicion = z.infer<typeof esquemaDefinicion>;
