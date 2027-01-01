import create from 'zustand';
import type { PestañaDeLaEnciclopedia } from '../entidades/enciclopedia/conocimiento';
import Entidad from '../entidades/Entidad';
import type { CuerpoMostrado } from '../vistas/gamescreen/utils/describirCuerpo';
import { MensajeConsola } from '../vistas/gamescreen/utils/MensajeConsola';
import { PosicionLocal } from '../mapa/Posicion';
import { momentoDelDia } from '../utils/tiempo/calendario';
import { IdComando } from '../vistas/gamescreen/controllers/teclas';
import { Atributo } from '../entidades/stats/tipos';
import type { ModoDePartida } from '../utils/partida/modo';
import type { VerboDeUso } from '../datos/esquemas/componentes';
import type { CategoriaDeReceta } from '../datos/esquemas/recetas';

/** La vida del jugador como la muestra el sidebar, con la explicación de la máxima (`describirStat`). */
export type SaludJugador = { actual: number; max: number; explicacion: string };

/** Un atributo del jugador como lo muestra el sidebar: el valor efectivo, la base y de dónde sale (`describirStat`). */
export type StatMostrado = { stat: Atributo; valor: number; base: number; explicacion: string };

/**
 * Un efecto del jugador como lo muestra el sidebar: su nombre, su descripción (para el `title`), si es perjudicial y
 * el tiempo que le queda (`tiempoRestante`), o `null` si es permanente.
 */
export type EfectoMostrado = { id: string; nombre: string; descripcion: string; perjudicial: boolean; restante: string | null };

/**
 * Una necesidad del jugador como la muestra el sidebar (`necesidadesParaElSidebar`): `Hunger`, su estado (`Hungry`),
 * el número del umbral (0 sin umbral: el color), si es grave (la marca `!`) y el texto del `title`.
 */
export type NecesidadMostrada = { id: string; nombre: string; estado: string; nivel: number; grave: boolean; titulo: string };

/** El modo mirar: el tile bajo el cursor y lo que el jugador sabe de él (`describirTile`). */
export type Mirada = { posicion: PosicionLocal; descripcion: string[] };

/**
 * El modo apuntar (spec `specs/archivo/13-ataques-a-distancia.md`, APU-3): disparar con el arma de la mano o arrojar el item en esa
 * posición del inventario (`indiceItem`), con el cursor en `posicion`. Lo arma `controllers/apuntar.ts` con todo lo que
 * muestran el mapa y el sidebar: la trayectoria hasta el cursor, el título (`Shooting: short bow (9 arrows)`), lo que el
 * jugador sabe del tile (`describirTile`), la chance de acertar (`62% to hit`) o, si no se puede, por qué, y el alcance.
 */
export type Apuntado = {
	tipo: 'disparar' | 'arrojar' | 'hechizo' | 'orden';
	indiceItem?: number;
	/** Lanzando (HEZI-4 de `specs/archivo/34-mana-y-hechizos.md`): el id del hechizo. */
	hechizo?: string;
	/** Mandando a un seguidor (SEI-1 de `specs/archivo/66-seguidores.md`): su `idInstancia`. */
	seguidor?: number;
	posicion: PosicionLocal;
	trayectoria: PosicionLocal[];
	/** Lanzando, los tiles que alcanzaría el hechizo (el área o la línea), que el mapa marca. */
	area?: PosicionLocal[];
	titulo: string;
	descripcion: string[];
	chance?: string;
	motivo?: string;
	/** Sin el campo, no tiene límite (mandar a un seguidor). */
	alcance?: number;
};

/**
 * El modo construir (spec `specs/archivo/23-construccion-y-muebles.md`, CONI-2): dónde poner lo que da la receta (un muro, un mueble), con el
 * cursor en `posicion`. Lo arma `controllers/construir.ts` con todo lo que muestran el mapa y el sidebar: los lugares
 * posibles, el título (`Building: wooden wall`), el símbolo y el color de lo que se construye (la vista previa), lo que el
 * jugador sabe del tile y, si ahí no se puede, por qué.
 */
export type Construccion = {
	receta: string;
	posicion: PosicionLocal;
	lugares: PosicionLocal[];
	titulo: string;
	simbolo: string;
	color: string;
	descripcion: string[];
	motivo?: string;
};

/** Para qué se elige un tile con el cursor del menú de debug (DBGM-1 de `specs/archivo/menu-de-debug.md`). */
export type PropositoDelCursorDebug =
	| { tipo: 'teletransportar' }
	| { tipo: 'crearActor'; idActor: string }
	| { tipo: 'elegirActor' };

/**
 * El cursor del menú de debug (DBGM-1 de `specs/archivo/menu-de-debug.md`): elige cualquier tile del mapa, también los que el jugador
 * nunca vio. Lo arma `controllers/controlDebug.ts` con lo que muestra el sidebar: qué se elige y qué hay en el tile.
 */
export type CursorDebug = {
	posicion: PosicionLocal;
	proposito: PropositoDelCursorDebug;
	titulo: string;
	descripcion: string[];
	motivo?: string;
};

/**
 * Un item del inventario, como lo muestra su ventana: su posición en el inventario (`indice`), la letra, si tiene (no
 * alcanzan para todos), el nombre con la cantidad (`20 arrows`), y la cantidad y el peso de una unidad, para el
 * selector de cantidad al soltar una parte. `descripcion` es lo que es y lo que hace (`describirItem`), que se ve al
 * resaltarlo. Un item equipable tiene `comparacion`: qué cambia si se lo pone (`compararConLoEquipado`), para la
 * acción Equipar. Uno usable tiene `uso`: su verbo y, si no se puede usar ahora, por qué (`motivoParaNoUsar`).
 */
export type ItemMostrado = {
	indice: number; letra?: string; nombre: string; simbolo: string; color: string; cantidad: number; pesoUnitario: number;
	/** El encabezado bajo el que va en la lista (MEN-2 de `specs/mejoras-menores.md`). */
	categoria: string;
	/** El id de su definición: su entrada de la enciclopedia (ENCV-5 de `specs/archivo/25-ayuda-en-el-juego.md`). */
	idDefinicion: string;
	descripcion: string[]; comparacion?: string[]; uso?: { verbo: VerboDeUso; motivo?: string };
	/** Por qué no se lo puede poner, si es equipable (MOC-2 de `specs/archivo/24-contenedores.md`). */
	motivoParaEquipar?: string;
	/** Si se puede arrojar (en el modo `arrojar`, también al objetivo) y, si no, por qué (`motivoParaNoArrojar`). */
	arrojar?: { motivo?: string };
	/**
	 * Una luz (LUZI-5 de `specs/archivo/16-luz-y-fuego.md`): por qué no se puede encender, si no se puede, y, si se recarga, por
	 * qué no se puede recargar.
	 */
	luz?: { motivo?: string; recarga?: { motivo?: string } };
	/** Se lee (API-2 de `specs/archivo/22-aprender-recetas.md`): por qué no se puede leer ahora, si no se puede. */
	lectura?: { motivo?: string };
	/** Un pergamino de un hechizo (HEZI-5 de `specs/archivo/34-mana-y-hechizos.md`): por qué no se puede lanzar ahora, si no se puede. */
	pergamino?: { motivo?: string };
	/** Un frasco vacío (AGRU-3 de `specs/archivo/55-agricultura-y-conservacion.md`): por qué no se puede llenar ahora, si no se puede. */
	llenar?: { motivo?: string };
	/** Una semilla (AGRU-3): por qué no se puede sembrar ahora, si no se puede. */
	sembrar?: { motivo?: string };
	/** Se gasta (DUI-2 de `specs/archivo/54-desgaste-y-reparacion.md`): por qué no se puede reparar ahora, si no se puede. */
	reparar?: { motivo?: string };
	/** Un pergamino que se estudia para aprender su hechizo (APHI-3 de `specs/archivo/35-aprender-hechizos.md`): por qué no se puede ahora, si no se puede. */
	estudio?: { motivo?: string };
};

/**
 * El inventario abierto: `ver` (tecla i), `soltar` (tecla d: elegir un item lo suelta), `usar` (tecla a: solo los
 * usables; elegir uno lo usa), `comer` (tecla E: solo lo que se come o se bebe) o `arrojar` (tecla t: elegir uno lo
 * arroja al `objetivo` o, sin objetivo, entra en el modo apuntar), con lo que muestra. Mientras está abierto el juego
 * está en pausa, así que su contenido solo cambia por lo que se haga en la ventana.
 */
export type VistaInventario = {
	modo: 'ver' | 'soltar' | 'usar' | 'comer' | 'arrojar';
	/** Arrojando desde el menú contextual: el tile al que se arroja y el nombre del actor que hay, si hay uno. */
	objetivo?: { posicion: PosicionLocal; nombre?: string };
	items: ItemMostrado[];
	peso: number;
	pesoMaximo: number;
	/** De dónde sale el peso máximo, para el `title` del peso (`describirStat`). */
	explicacionPeso: string;
	/** El nombre del encumbrance (`encumbered`), si carga más que su peso máximo (STMI-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). */
	encumbrance?: string;
};

/**
 * Un item en una columna de la pantalla de los contenedores (CTI-2 de `specs/archivo/24-contenedores.md`): su posición en su lista
 * (el inventario o los items del lugar), cómo se ve, cuántas unidades se pueden pasar al otro lado (`maximo`: las que
 * entran) y, si no se puede pasar ninguna, por qué. `descripcion` se ve al resaltarlo.
 */
export type ItemParaPasar = {
	indice: number; nombre: string; simbolo: string; color: string; cantidad: number; pesoUnitario: number;
	maximo: number; motivo?: string; descripcion: string[];
};

/**
 * Un lugar de la pantalla de los contenedores (CTI-2): el suelo o el contenedor de un tile, el propio o uno de al lado.
 * `pestaña` es su nombre corto (`Here`, `Chest (N)`) y `titulo`, el de su columna (`Ground here`, `Wooden chest
 * (north)`). Un contenedor tiene `capacidad`; uno que no se alcanza (cerrado con llave, alguien encima) tiene `motivo`
 * y ningún item.
 */
export type LugarMostrado = {
	posicion: PosicionLocal; pestaña: string; titulo: string; items: ItemParaPasar[];
	capacidad?: { peso: number; maximo: number }; motivo?: string;
	/** Si no es un lugar sino un seguidor de al lado (SEL-5 de `specs/archivo/66-seguidores.md`), su `idInstancia`. */
	seguidor?: number;
};

/**
 * La pantalla de dos columnas para pasar items (CTI-2): los lugares cercanos, el elegido y el inventario del jugador. La
 * arma `controllers/controlContenedores.ts`, que la vuelve a armar después de cada pasada.
 */
export type VistaContenedores = {
	lugares: LugarMostrado[];
	elegido: number;
	inventario: { items: ItemParaPasar[]; peso: number; pesoMaximo: number; explicacionPeso: string; encumbrance?: string };
};

/**
 * Un item en una columna de la pantalla de comercio (ALDI-3 de `specs/archivo/32-aldeas-npc-y-comercio.md`): su posición en su lista (las
 * mercancías del jugador o las del mercader), cómo se ve, lo que cuesta una unidad (al comprar, `precioDeVenta`; al vender,
 * `precioDeCompra`), cuántas se pueden comprar o vender ahora (`maximo`) y, si ninguna, por qué.
 */
export type ItemEnVenta = {
	indice: number; nombre: string; simbolo: string; color: string; cantidad: number; precioUnitario: number;
	maximo: number; motivo?: string; descripcion: string[];
};

/**
 * La pantalla de comercio (ALDI-3): el mercader en esa posición, el título (`Aldric, the merchant`) y las dos columnas, cada una
 * con las monedas de su dueño. La arma `controllers/controlComercio.ts`, que la vuelve a armar después de cada operación.
 */
export type VistaComercio = {
	posicion: PosicionLocal;
	titulo: string;
	jugador: { monedas: number; items: ItemEnVenta[] };
	mercader: { nombre: string; monedas: number; items: ItemEnVenta[] };
};

/**
 * Un punto del mapa en píxeles, relativo a su esquina superior izquierda, con el tamaño del mapa: para ubicar junto al
 * cursor el menú contextual y el tooltip hacia el lado donde hay más lugar (`estiloJuntoAlCursor`).
 */
export type PuntoEnElMapa = { x: number; y: number; ancho: number; alto: number };

/**
 * El menú del clic derecho (MOUSE-2): las acciones sobre el tile en esa posición, junto al cursor. Sin `punto`, centrado:
 * lo abre el comando interactuar, con el teclado (BARI-2 de `specs/archivo/20-cerraduras-y-barreras.md`).
 */
export type MenuContextual = { posicion: PosicionLocal; punto?: PuntoEnElMapa };

/**
 * La ventana abierta sobre el mapa (`CapaDeVentanas`): el inventario, la pregunta de si guardar y volver al menú (Escape),
 * el menú contextual, cuántas unidades recoger de la pila del tile en esa posición (`recogerParte`), cuánto descansar, el
 * equipo del jugador (`equipo`, que lee al jugador al dibujarse), el personaje (`personaje`, también), la ayuda o las
 * opciones. Mientras hay una, el juego está en pausa (`avanzarElJuego`) y la ventana es la dueña del teclado.
 */
export type VentanaAbierta =
	| ({ tipo: 'inventario' } & VistaInventario)
	| { tipo: 'abandonar' }
	/** La confirmación de entrar a un tile que quema (LUZI-4 de `specs/archivo/16-luz-y-fuego.md`): con un paso o caminando. */
	| { tipo: 'entrarAlFuego'; accion: 'mover' | 'caminar'; posicion: PosicionLocal }
	/** La confirmación de comer o beber algo podrido (HERI-6 de `specs/archivo/19-heridas-y-enfermedades.md`): el item en esa posición del inventario. */
	| { tipo: 'comerPodrido'; indice: number }
	/** La confirmación de beber agua que puede enfermar (AGRU-3 de `specs/archivo/55-agricultura-y-conservacion.md`): la del tile en esa posición. */
	| { tipo: 'beberAguaSucia'; posicion: PosicionLocal }
	/** La confirmación de la primera vez que se baja al subsuelo profundo (SUD-3 de `specs/archivo/63-subsuelo-profundo.md`): por la escalera de esa posición. */
	| { tipo: 'bajarAlProfundo'; posicion: PosicionLocal }
	/** En qué parte del cuerpo usar el item en esa posición del inventario (PCI-5 de `specs/archivo/50-partes-del-cuerpo.md`). */
	| { tipo: 'elegirParte'; indice: number }
	| ({ tipo: 'menuContextual' } & MenuContextual)
	| { tipo: 'recogerParte'; posicion: PosicionLocal }
	/** La pantalla para pasar items entre el inventario y un contenedor o el suelo (CTI-2 de `specs/archivo/24-contenedores.md`). */
	| ({ tipo: 'contenedores' } & VistaContenedores)
	/** La conversación con el NPC en esa posición (ALDI-2 de `specs/archivo/32-aldeas-npc-y-comercio.md`), con lo último que dijo (el rumor). */
	| { tipo: 'conversacion'; posicion: PosicionLocal; respuesta?: string }
	/** El comercio con el NPC en esa posición (ALDI-3). */
	| ({ tipo: 'comercio' } & VistaComercio)
	/** Lo que enseña el NPC en esa posición (ALDI-4): lee al jugador al dibujarse. */
	| { tipo: 'lecciones'; posicion: PosicionLocal }
	/**
	 * La confirmación de atacar a un neutral (ALDI-5): con la acción, el tile y, para arrojar, el item en esa posición del
	 * inventario.
	 */
	| { tipo: 'atacarNeutral'; accion: 'atacar' | 'disparar' | 'arrojar' | 'lanzar' | 'ordenAtacar'; posicion: PosicionLocal; pregunta: string; indice?: number; hechizo?: string }
	/** Los hechizos que el jugador puede lanzar (HEZI-3 de `specs/archivo/34-mana-y-hechizos.md`): lee al jugador al dibujarse. */
	| { tipo: 'hechizos' }
	| { tipo: 'descansar' }
	/** Cuánto esperar (PLW-2 de `specs/archivo/52-partidas-largas.md`). */
	| { tipo: 'esperar' }
	/** Cuánto pescar en el agua de esa posición (PEI-3 de `specs/archivo/67-pesca-y-botes.md`). */
	| { tipo: 'pescar'; posicion: PosicionLocal }
	| { tipo: 'equipo' }
	| { tipo: 'personaje' }
	/** El mapa del mundo (MAPI-1 de `specs/archivo/33-mapa-del-mundo.md`): lee al jugador al abrirse; con `centro`, empieza con el cursor en ese chunk. */
	| { tipo: 'mapa'; centro?: { cx: number; cy: number } }
	/** Los encargos que ofrece el aldeano en esa posición (ENI-1 de `specs/archivo/59-encargos.md`): lee al jugador al dibujarse. */
	| { tipo: 'trabajo'; posicion: PosicionLocal }
	/** Los encargos activos del jugador (ENI-2 de la misma spec): lo lee al dibujarse. */
	| { tipo: 'encargos' }
	/** Las órdenes a los seguidores (SEI-1 de `specs/archivo/66-seguidores.md`): los lee al dibujarse. */
	| { tipo: 'ordenes' }
	/** La pantalla de crafteo (CRI-1 de `specs/archivo/21-recetas-y-crafteo.md`): lee al jugador al dibujarse. */
	| { tipo: 'crafteo'; categoria?: CategoriaDeReceta }
	/**
	 * La enciclopedia (ENCV-2 de `specs/archivo/25-ayuda-en-el-juego.md`): lee al jugador al dibujarse; con `objetivo`, empieza en su pestaña
	 * con esa entrada resaltada.
	 */
	| { tipo: 'enciclopedia'; objetivo?: { categoria: PestañaDeLaEnciclopedia; id: string } }
	| { tipo: 'acciones' }
	| { tipo: 'ayuda' }
	| { tipo: 'opciones' }
	/**
	 * El menú de debug (DBG-3 de `specs/archivo/menu-de-debug.md`), solo en desarrollo; con `actor`, el inspector del actor que está en esa
	 * posición (DBGA-2).
	 */
	| { tipo: 'debug'; actor?: PosicionLocal };

/**
 * El ataque y la armadura del jugador como los muestra la ventana de equipo (EQI-6): `Attack 3–7 (short sword)`, `Armor 2`,
 * con la explicación de la armadura (`describirStat`) y, con un arma a distancia, su disparo (`Ranged 3–7 (9 arrows)`).
 */
export type CombateMostrado = { ataque: string; armadura: string; explicacionArmadura: string; distancia?: string };

/**
 * Lo que el jugador sabe del tile bajo el mouse (`describirTile`) y dónde mostrarlo (MOUSE-3). Si el clic dispararía
 * (DII-1 de `specs/archivo/13-ataques-a-distancia.md`), la trayectoria del disparo, que el mapa dibuja.
 */
export type Tooltip = { punto: PuntoEnElMapa; descripcion: string[]; trayectoria?: PosicionLocal[] };

/** El maná del jugador como lo muestra el sidebar (`Mana 14 / 20`), con su explicación para el `title` (HEZI-1 de `specs/archivo/34-mana-y-hechizos.md`). */
export type ManaMostrado = { actual: number; max: number; explicacion: string };
/** Un texto del sidebar con lo que dice su `title`. */
export type TextoConTitulo = { texto: string; titulo: string };
/**
 * La stamina del jugador como la muestra el sidebar (`Stamina 34 / 50`), con su explicación y, con poca, su estado (`Winded`, `Spent`):
 * STMI-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`.
 */
export type StaminaMostrada = { actual: number; max: number; explicacion: string; estado?: TextoConTitulo };

/**
 * Un botón de la barra de hechizos (HEZI-2 de `specs/archivo/34-mana-y-hechizos.md`): el hechizo, su nombre, cuántos pergaminos lleva, el costo
 * y, si no se puede lanzar ahora, por qué; si se puede, `titulo` dice qué hace y la chance.
 */
/**
 * Un botón de la barra de hechizos (HEZI-2 de `specs/archivo/34-mana-y-hechizos.md`): `conocido`, se lanza de memoria y no muestra los
 * pergaminos (APHI-1 de `specs/archivo/35-aprender-hechizos.md`).
 */
export type HechizoEnLaBarra = { id: string; nombre: string; conocido: boolean; cantidad: number; costo: number; motivo?: string; titulo: string };

/**
 * Un seguidor como lo muestra el sidebar (SEI-3 de `specs/archivo/66-seguidores.md`): `Oda, mercenary: 34/40, following`, con el nivel del color de su
 * vida (0, bien; 3, malherido) y, en el `title`, su lealtad, lo que cobra y si comió.
 */
export type SeguidorMostrado = TextoConTitulo & { id: number; nivel: number };

/** Con qué ve el jugador, como lo muestra el sidebar (`Light: torch (52 min)`), y su `title` (LUZI-6). */
export type LuzMostrada = { texto: string; titulo: string };
/** El sigilo del jugador, como lo muestra el sidebar (`Stealth: Sneaking, in shadow`), y su `title` (SIGI-2 de `specs/archivo/39-sigilo.md`). */
export type SigiloMostrado = { texto: string; titulo: string };
/** Un nombre con su descripción para el `title`, para el sidebar. */
export type NombreConDescripcion = { nombre: string; descripcion: string };
/**
 * Dónde está el jugador: el bioma de la zona o `Underground` (BIOI-1 de `specs/archivo/29-biomas.md`) y, si está en una, la locación
 * (LOCI-2 de `specs/archivo/30-locaciones-procedurales.md`).
 */
export type ZonaMostrada = NombreConDescripcion & {
	lugar?: NombreConDescripcion,
	/** El peligro del nivel del mundo ahí (NVU-1 de `specs/archivo/57-niveles-del-mundo.md`): `Danger: low`. */
	peligro: TextoConTitulo,
};
/**
 * La fecha, el tiempo y el abrigo del jugador como los muestra el sidebar (`climaParaElSidebar`, CLII-1 de
 * `specs/archivo/31-clima-y-temperatura.md`): `Spring, day 15`, `Weather: Rain, 8 °C` y `Warmth: Cold (feels 2 °C)`, con sus `title`.
 * El abrigo, con el nivel del umbral (el color) y si es grave, solo si el jugador siente la temperatura.
 */
export type ClimaMostrado = {
	fecha: string;
	tiempo: string;
	tituloTiempo: string;
	/** `Warm room`, en una habitación cerrada con un fuego (REFI-1 de `specs/archivo/56-refugio-y-base.md`). */
	habitacion?: string;
	tituloHabitacion?: string;
	abrigo?: string;
	tituloAbrigo?: string;
	nivel?: number;
	grave?: boolean;
};

/** Por qué no se puede usar ahora cada comando del menú de acciones; los que no están, se pueden (PANT-4). */
export type MotivosDelMenuDeAcciones = Partial<Record<IdComando, string>>;

/** Una dirección que se está pidiendo para una acción (qué puerta cerrar, qué desarmar), con lo que se le pide. */
export type AccionPendiente = { accion: 'cerrar' | 'incendiar' | 'recolectar' | 'minar' | 'interactuar' | 'desarmar'; pregunta: string };

type State = {
	player: Entidad,
	usarComoPlayer: (nuevoPlayer: Entidad) => void,
	mensajesConsola: Array<MensajeConsola>,
	agregarMensajeALaConsola: (nuevoMensaje: MensajeConsola) => void,
	vaciarConsola: () => void,

	/**
	 * El momento del día que muestra el sidebar (`momentoDelDia`: `Dawn`, `Afternoon`, `Night`...), sin la hora exacta.
	 * Lo copia el game loop cuando cambia.
	 */
	momentoDelDia: string;
	setMomentoDelDia: (momento: string) => void;

	/** Copia de `player.statsComp.salud`, que cambia fuera de React (por ejemplo, cuando lo atacan). */
	saludJugador: SaludJugador;
	setSaludJugador: (salud: SaludJugador) => void;

	/** Los atributos del jugador (`statsParaElSidebar`), copiados por el game loop cuando cambian. */
	statsJugador: StatMostrado[];
	setStatsJugador: (stats: StatMostrado[]) => void;

	/** Los efectos del jugador (`efectosParaElSidebar`), copiados por el game loop cuando cambian. */
	/** El cuerpo y el dolor del jugador (PCI-1 de `specs/archivo/50-partes-del-cuerpo.md`). Lo copia el game loop cuando cambia. */
	cuerpoJugador: CuerpoMostrado | null;
	setCuerpoJugador: (cuerpo: CuerpoMostrado | null) => void;
	efectosJugador: EfectoMostrado[];
	setEfectosJugador: (efectos: EfectoMostrado[]) => void;

	/** Las necesidades del jugador (`necesidadesParaElSidebar`), copiadas por el game loop cuando cambian. */
	necesidadesJugador: NecesidadMostrada[];
	setNecesidadesJugador: (necesidades: NecesidadMostrada[]) => void;

	/** El maná del jugador, o `null` (sin jugador). Lo copia el game loop cuando cambia. */
	manaJugador: ManaMostrado | null;
	setManaJugador: (mana: ManaMostrado | null) => void;
	/** La stamina del jugador, o `null` sin jugador. La copia el game loop cuando cambia. */
	staminaJugador: StaminaMostrada | null;
	setStaminaJugador: (stamina: StaminaMostrada | null) => void;
	/** Lo que carga el jugador, con su encumbrance (`cargaParaElSidebar`), o `null`. Lo copia el game loop cuando cambia. */
	cargaJugador: TextoConTitulo | null;
	setCargaJugador: (carga: TextoConTitulo | null) => void;
	/** Si el jugador corre (el botón `Run`). Lo copia el game loop cuando cambia. */
	correJugador: boolean;
	setCorreJugador: (corre: boolean) => void;

	/** Los hechizos de la barra de hechizos (`hechizosParaLaBarra`). Los copia el game loop cuando cambian. */
	hechizosDeLaBarra: HechizoEnLaBarra[];
	setHechizosDeLaBarra: (hechizos: HechizoEnLaBarra[]) => void;

	/** Con qué ve el jugador (`luzParaElSidebar`), o `null`. La copia el game loop cuando cambia. */
	luzJugador: LuzMostrada | null;
	setLuzJugador: (luz: LuzMostrada | null) => void;

	/** Si el jugador anda sigiloso y si está a la vista (`sigiloParaElSidebar`), o `null`. Lo copia el game loop cuando cambia. */
	sigiloJugador: SigiloMostrado | null;
	setSigiloJugador: (sigilo: SigiloMostrado | null) => void;

	/** Lo que monta y el carro que arrastra el jugador (`monturaParaElSidebar`: `Riding: horse`), o `null`. Lo copia el game loop cuando cambia. */
	monturaJugador: string | null;
	setMonturaJugador: (montura: string | null) => void;

	/** Los que siguen al jugador (`seguidoresParaElSidebar`). Los copia el game loop cuando cambian. */
	seguidoresJugador: SeguidorMostrado[];
	setSeguidoresJugador: (seguidores: SeguidorMostrado[]) => void;

	/** Copia de `EventManager.partidaTerminada()`: murió el jugador. */
	partidaTerminada: boolean;
	setPartidaTerminada: (terminada: boolean) => void;

	/** El nombre del jugador (CRI-4 de `specs/archivo/28-creacion-de-personaje.md`), o `null` si no tiene: lo copia `sincronizarSidebar`. */
	nombreJugador: string | null;
	setNombreJugador: (nombre: string | null) => void;
	/** Dónde está el jugador, copiado por el game loop (`sincronizarSidebar`). */
	zonaJugador: ZonaMostrada | null;
	setZonaJugador: (zona: ZonaMostrada | null) => void;
	/** La fecha, el tiempo y el abrigo del jugador (`climaParaElSidebar`), copiados por el game loop cuando cambian. */
	climaJugador: ClimaMostrado | null;
	setClimaJugador: (clima: ClimaMostrado | null) => void;

	/** El modo de la partida en curso (PART-7): lo fijan `comenzarNuevaPartida` y `cargarPartida`. */
	modoDePartida: ModoDePartida;
	setModoDePartida: (modo: ModoDePartida) => void;

	/** El modo mirar (tecla l), o `null` si no está activo. */
	mirada: Mirada | null;
	setMirada: (mirada: Mirada | null) => void;

	/** El modo apuntar (teclas f y t), o `null` si no está activo. */
	apuntado: Apuntado | null;
	setApuntado: (apuntado: Apuntado | null) => void;

	/** El modo construir (elegida una construcción en la pantalla de crafteo), o `null` si no está activo. */
	construccion: Construccion | null;
	setConstruccion: (construccion: Construccion | null) => void;

	/** El cursor del menú de debug, o `null` si no está activo (DBGM-1 de `specs/archivo/menu-de-debug.md`). */
	cursorDebug: CursorDebug | null;
	setCursorDebug: (cursor: CursorDebug | null) => void;

	/**
	 * El interruptor "ver todo" del menú de debug (DBGM-4): el mapa dibuja todos los tiles como visibles. Es de la vista: no
	 * cambia lo que ve el jugador ni se guarda.
	 */
	verTodo: boolean;
	setVerTodo: (verTodo: boolean) => void;

	/** La acción que espera una dirección, o `null`. Mientras hay una, el numpad elige la dirección. */
	accionPendiente: AccionPendiente | null;
	setAccionPendiente: (accion: AccionPendiente | null) => void;

	/** La ventana abierta, o `null`. */
	ventana: VentanaAbierta | null;
	setVentana: (ventana: VentanaAbierta | null) => void;

	/** Los nombres de los items del tile del jugador (el de arriba primero), copiados por el game loop. */
	itemsAqui: string[];
	setItemsAqui: (items: string[]) => void;

	/** El tooltip del tile bajo el mouse, o `null` (fuera del mapa o sobre un tile desconocido). Lo copia el game loop. */
	tooltip: Tooltip | null;
	setTooltip: (tooltip: Tooltip | null) => void;

};

/** Los mensajes más viejos que estos se descartan: la consola no crece sin límite. */
export const MAX_MENSAJES_CONSOLA = 100;

export const useStore = create<State>((set) => ({
	player: null as Entidad,
	usarComoPlayer: (nuevoPlayer: Entidad) => set(() => ({ player: nuevoPlayer })),
	mensajesConsola: [],
	// Devuelve el estado nuevo sin mutar el anterior: Zustand compara referencias para avisar a los suscriptores.
	agregarMensajeALaConsola: (nuevoMensaje: MensajeConsola) => set((state) => ({
		mensajesConsola: [nuevoMensaje, ...state.mensajesConsola.slice(0, MAX_MENSAJES_CONSOLA - 1)],
	})),
	vaciarConsola: () => set(() => ({ mensajesConsola: [] })),

	momentoDelDia: momentoDelDia(),
	setMomentoDelDia: (momento: string) => set(() => ({ momentoDelDia: momento })),

	saludJugador: { actual: 0, max: 0, explicacion: '' },
	setSaludJugador: (salud: SaludJugador) => set(() => ({ saludJugador: salud })),

	statsJugador: [],
	setStatsJugador: (stats: StatMostrado[]) => set(() => ({ statsJugador: stats })),

	cuerpoJugador: null,
	setCuerpoJugador: (cuerpoJugador: CuerpoMostrado | null) => set(() => ({ cuerpoJugador })),

	efectosJugador: [],
	setEfectosJugador: (efectos: EfectoMostrado[]) => set(() => ({ efectosJugador: efectos })),

	necesidadesJugador: [],
	setNecesidadesJugador: (necesidades: NecesidadMostrada[]) => set(() => ({ necesidadesJugador: necesidades })),

	manaJugador: null,
	setManaJugador: (manaJugador: ManaMostrado | null) => set(() => ({ manaJugador })),
	staminaJugador: null,
	setStaminaJugador: (staminaJugador: StaminaMostrada | null) => set(() => ({ staminaJugador })),
	cargaJugador: null,
	setCargaJugador: (cargaJugador: TextoConTitulo | null) => set(() => ({ cargaJugador })),
	correJugador: false,
	setCorreJugador: (correJugador: boolean) => set(() => ({ correJugador })),

	hechizosDeLaBarra: [],
	setHechizosDeLaBarra: (hechizosDeLaBarra: HechizoEnLaBarra[]) => set(() => ({ hechizosDeLaBarra })),

	luzJugador: null,
	setLuzJugador: (luzJugador: LuzMostrada | null) => set(() => ({ luzJugador })),

	seguidoresJugador: [],
	setSeguidoresJugador: (seguidoresJugador: SeguidorMostrado[]) => set(() => ({ seguidoresJugador })),

	sigiloJugador: null,
	setSigiloJugador: (sigiloJugador: SigiloMostrado | null) => set(() => ({ sigiloJugador })),

	monturaJugador: null,
	setMonturaJugador: (monturaJugador: string | null) => set(() => ({ monturaJugador })),

	partidaTerminada: false,
	setPartidaTerminada: (terminada: boolean) => set(() => ({ partidaTerminada: terminada })),

	nombreJugador: null,
	setNombreJugador: (nombreJugador: string | null) => set(() => ({ nombreJugador })),
	zonaJugador: null,
	setZonaJugador: (zonaJugador: ZonaMostrada | null) => set(() => ({ zonaJugador })),
	climaJugador: null,
	setClimaJugador: (climaJugador: ClimaMostrado | null) => set(() => ({ climaJugador })),

	modoDePartida: 'normal',
	setModoDePartida: (modoDePartida: ModoDePartida) => set(() => ({ modoDePartida })),

	mirada: null,
	setMirada: (mirada: Mirada | null) => set(() => ({ mirada })),

	apuntado: null,
	setApuntado: (apuntado: Apuntado | null) => set(() => ({ apuntado })),

	construccion: null,
	setConstruccion: (construccion: Construccion | null) => set(() => ({ construccion })),

	cursorDebug: null,
	setCursorDebug: (cursorDebug: CursorDebug | null) => set(() => ({ cursorDebug })),

	verTodo: false,
	setVerTodo: (verTodo: boolean) => set(() => ({ verTodo })),

	accionPendiente: null,
	setAccionPendiente: (accionPendiente: AccionPendiente | null) => set(() => ({ accionPendiente })),

	ventana: null,
	setVentana: (ventana: VentanaAbierta | null) => set(() => ({ ventana })),

	itemsAqui: [],
	setItemsAqui: (itemsAqui: string[]) => set(() => ({ itemsAqui })),

	tooltip: null,
	setTooltip: (tooltip: Tooltip | null) => set(() => ({ tooltip })),
}));