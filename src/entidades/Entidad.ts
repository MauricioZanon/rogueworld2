import { Tipo } from './Tipos';
import {
	DatosArma, DatosArmadura, DatosArrojadizo, DatosBote, DatosCalor, DatosCama, DatosCebo, DatosNasa, DatosCerradura, DatosCombate, DatosComercio, DatosContenedor, DatosContrato, DatosCrece, DatosDesarmar, DatosCualidades, DatosDomable, DatosGanado, DatosInflamable, DatosLuzFeature, DatosLuzItem, DatosMecanismo, DatosMunicion,
	DatosLazo, DatosLectura, DatosMaestro, DatosMontura, DatosPergamino, DatosNombre, DatosPaso, DatosPeligro, DatosPosada, DatosProduce, DatosAbreSellos, DatosGuarda, DatosRebrota, DatosRecoleccion, DatosRender, DatosRomper, DatosSantuario, DatosSemilla, DatosTaller, DatosTranca, DatosUso
} from '../datos/esquemas/componentes';
import type { DatosJefe, DatosReparacion } from '../datos/esquemas/definiciones';
import { StatsComp } from './componentes/StatsComp';
import { PosicionLocal } from '../mapa/Posicion';
import { Flag } from '../types/types';
import { VisionComp } from './componentes/VisionComp';
import AIComp from './componentes/AIComp';
import { MovimientoComp } from './componentes/MovimientoComp';
import { InventarioComp } from './componentes/InventarioComp';
import type { Atributo, Modificador } from './stats/tipos';
import type { EfectoActivo } from './efectos/Efectos';
import type { Actividad } from './actividades/Actividades';
import type { RegionPos } from '../mapa/locaciones/regiones';
import type { EncargoActivo, EncargosTomados } from './encargos/tipos';
import type { NotaDelMapa } from './mapaDelMundo/notas';
import type { Recluta } from '../mapa/locaciones/compañia';
import type { Confianza } from './domar';
import type { EstadoDelGanado } from './ganado';
import type { Seguidor } from './seguidores';
import type { VueltaALaAldea } from './volverALaAldea';
import type { Enciclopedia, RasgoDescubierto } from './enciclopedia/conocimiento';

export default class Entidad {
	/** Id de la definición (`dirt_wall`): identifica a la entidad. El nombre visible (`nombreComp`) solo se muestra. */
	public id: string;
	public tipo: Tipo;
	public posicion: PosicionLocal;
	public flags: Set<Flag>;
	/** Qué es, para el jugador (la enciclopedia; spec `specs/archivo/25-ayuda-en-el-juego.md`, AYD-1). Dato de la definición, opcional. */
	public descripcion?: string;
	/**
	 * Id del terreno en el que se convierte esta entidad al excavarla (por ejemplo, una pared en su piso).
	 * Se valida al cargar los datos; puede no estar en `IdEntidad`.
	 */
	public pisoEquivalente?: string;
	/** Una puerta cerrada: el id del terreno en que se convierte al abrirla (ver `Acciones.abrir`). */
	public abrir?: string;
	/** Una puerta abierta: el id del terreno en que se convierte al cerrarla (ver `Acciones.cerrar`). */
	public cerrar?: string;
	/** Un terreno: cuánto más tarda el próximo turno de quien entra en él (sin el campo, 1). */
	public costoMovimiento?: number;
	/** Un terreno: con qué fracción del peso máximo, como mucho, se pasa (ver `motivoParaNoLlevar` en `monturas.ts`). */
	public cargaMaxima?: number;
	/** Un terreno a merced del viento: cuando nieva, ahí es una ventisca (ver `tiempoDelCieloEn`). */
	public expuesto?: true;
	/** Un terreno intransitable: quién pasa igual (spec `specs/archivo/36-transitabilidad-por-actor.md`; ver `entidades/transitabilidad.ts`). */
	public paso?: DatosPaso;
	/**
	 * Un terreno: el efecto que le aplica a quien entra o termina su turno ahí (ver `entidades/peligros.ts`). Una feature: lo que le hace a quien cae
	 * en ella (`DatosPeligroDeFeature`, ver `trampaDe` en `entidades/trampas.ts`).
	 */
	public peligro?: DatosPeligro | DatosPeligro[];
	/** Un terreno: en qué terreno se convierte en invierno, y helado (ver `mapa/invierno.ts`, spec `specs/archivo/53-renovacion-del-mundo.md`). */
	public enInvierno?: string;
	public alHelarse?: string;
	/** Un piso: en qué terreno queda al techarlo (ver `mapa/habitaciones.ts`, spec `specs/archivo/56-refugio-y-base.md`). */
	public alTechar?: string;
	/** Una feature: un lazo, y uno disparado, en qué queda al rearmarlo (ver `mapa/trampas.ts`, de la misma spec). */
	public lazo?: DatosLazo;
	public rearma?: string;
	/** Una feature: una nasa, un hoyo en el hielo y un bote (spec `specs/archivo/67-pesca-y-botes.md`; ver `mapa/pesca/` y `botes.ts`). */
	public nasa?: DatosNasa;
	public hoyo?: true;
	public bote?: DatosBote;
	/** Una feature: cuántos turnos pierde quien cae en ella (ver `entidades/trampas.ts`). */
	public atrapa?: number;
	/** Una feature: vuelve a crecer (ver `mapa/rebrotes.ts`, spec `specs/archivo/53-renovacion-del-mundo.md`). */
	public rebrota?: DatosRebrota;
	/** Una feature: la etapa de un cultivo (ver `mapa/rebrotes.ts`, AGR-2 de `specs/archivo/55-agricultura-y-conservacion.md`). */
	public crece?: DatosCrece;
	/** Un terreno del que se bebe: la chance de enfermarse, y si es agua salada, que no se bebe (ver `agua.ts`, HRV-1 de la misma spec). */
	public aguaSucia?: number;
	public aguaSalada?: true;
	/** Un terreno de agua sin superficie (un pasaje inundado): no se pesca ni flota una balsa (BOT-3 de `specs/archivo/67-pesca-y-botes.md`). */
	public sumergido?: true;
	/** Un terreno: arde (ver `entidades/fuego/Fuego.ts`). */
	public inflamable?: DatosInflamable;
	/**
	 * Un terreno o un contenedor: cerrado con llave (specs `specs/archivo/20-cerraduras-y-barreras.md` y `specs/archivo/24-contenedores.md`; ver
	 * `acciones/Cerraduras.ts`).
	 */
	public cerradura?: DatosCerradura;
	/** Una puerta cerrada que se cierra con llave: el id del terreno con `cerradura` en que se convierte. */
	public cerrarConLlave?: string;
	/** Un terreno: trabado, se destraba solo del lado de la tranca (ver `acciones/puertas.ts`). */
	public tranca?: DatosTranca;
	/** Un terreno: se rompe a golpes (ver `entidades/romper.ts`). */
	public romper?: DatosRomper;
	/** Una feature: un mecanismo que cambia los terrenos de alrededor (ver `acciones/Accionar.ts`). */
	public mecanismo?: DatosMecanismo;
	/** Un terreno o una feature: se desarma (spec `specs/archivo/23-construccion-y-muebles.md`; ver `construccion/desarmar.ts`). */
	public desarmar?: DatosDesarmar;
	/** Una feature: una cama, en la que dormir descansa más (ver `Necesidades.eficaciaDelDescanso`). */
	public cama?: DatosCama;
	/** Una feature: un taller que cuenta como otro, y más rápido (LPA-2 de `specs/archivo/62-locaciones-por-nivel.md`; ver `sirveDe` en `crafteo.ts`). */
	public taller?: DatosTaller;
	/** Un actor: alquila las camas de su posada (LPB-4 de la misma spec; ver `posada.ts`). Dato de la definición. */
	public posada?: DatosPosada;
	/** Un actor: puede seguir a alguien (SEG-1 de `specs/archivo/66-seguidores.md`; ver `seguidores.ts`). Dato de la definición. */
	public contrato?: DatosContrato;
	/** Un actor: se amansa con comida (DOM-2 de `specs/archivo/68-domar-y-criar.md`; ver `domar.ts`). Dato de la definición. */
	public domable?: DatosDomable;
	/** Un actor: es un animal de corral, lo que come y su cría (puntos 2 y 3 de la misma spec; ver `ganado.ts`). Dato de la definición. */
	public ganado?: DatosGanado;
	/** Un actor: lo que da en el corral (GAN-1 de la misma spec). Dato de la definición. */
	public produce?: DatosProduce;
	/** Un actor: cuánto confía en el jugador (DOM-3 de la misma spec). Estado de la instancia. */
	public confianza?: Confianza;
	/** Un animal de corral manso: lo que comió, lo que tiene para dar y hasta qué día se calculó (GAN-2). Estado de la instancia. */
	public corral?: EstadoDelGanado;
	/** Un animal que nació en el corral: cuándo, en ms de juego (GAN-3). Estado de la instancia. */
	public nacioEn?: number;
	/** Un actor: el nivel con que empieza en cada skill. Dato de la definición. */
	public skillsIniciales?: Readonly<Record<string, number>>;
	/** Un actor: a quién sigue, con qué orden y con cuánta lealtad (SEG-2 de la misma spec). Estado de la instancia. */
	public seguidor?: Seguidor;
	/** Un actor: atado, no hace nada hasta que lo liberan (SEC-4 y SEC-5 de la misma spec). Estado de la instancia: se guarda si es `true`. */
	public atado?: true;
	/** Un actor: vuelve a una aldea (SEG-11 de la misma spec; ver `volverALaAldea.ts`). Estado de la instancia. */
	public vuelve?: VueltaALaAldea;
	/** Un actor: el día en que el jugador trató con él por última vez (SEG-8 de la misma spec). Estado de la instancia. */
	public ultimoTrato?: number;
	/** Un vecino: quién se ofrece para acompañar al jugador en su aldea (SEC-2 de `specs/archivo/66-seguidores.md`). Estado: se guarda. */
	public recluta?: Recluta;
	/** Un actor: abre los sellos de su torre (LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`; ver `sellos.ts`). Dato de la definición. */
	public abreSellos?: DatosAbreSellos;
	/** Un actor: lo que cuida (LPC-3 de la misma spec; ver `GuardianAI`). Dato de la definición. */
	public guarda?: DatosGuarda;
	/** Una feature: da calor (ver `entidades/temperatura/temperatura.ts`). */
	public calor?: DatosCalor;
	/** Una feature: un contenedor, con los items de su tile adentro (ver `contenedores.ts`). */
	public contenedor?: DatosContenedor;
	/** Una feature: un santuario, que enseña sus hechizos a quien medita junto a él (ver `magia/santuarios.ts`). */
	public santuario?: DatosSantuario;
	/**
	 * Un terreno, una feature o un item (un cadáver): un recurso que se recolecta (ver `recoleccion.ts`, specs
	 * `specs/archivo/17-herramientas-y-recoleccion.md` y `specs/archivo/18-fauna-y-caza.md`).
	 */
	public recoleccion?: DatosRecoleccion;
	/** Todos los recursos de un terreno o una feature, si tiene varios (el pasto se corta y se ara): `recoleccion` es el primero. */
	public recolecciones?: readonly DatosRecoleccion[];
	/**
	 * Un item o una feature: da luz (spec `specs/archivo/16-luz-y-fuego.md`). Una feature, siempre; un item (`DatosLuzItem`),
	 * encendido y equipado (ver `luces.ts`).
	 */
	public luzComp?: DatosLuzItem | DatosLuzFeature;
	/** Un actor: el id de su facción (ver `Facciones`). */
	public faccion?: string;
	/** Un actor: el id de su cuerpo (`cuerpos.json`, ver `cuerpo.ts`). Dato de la definición; sin él, no tiene partes. */
	public cuerpo?: string;
	/**
	 * Un actor: el daño acumulado en cada parte de su cuerpo, por id, solo las dañadas (PCG-2 de `specs/archivo/50-partes-del-cuerpo.md`). Estado de
	 * la instancia: se lee con `dañoEnParte` (`cuerpo.ts`).
	 */
	public partes?: Record<string, number>;
	/**
	 * Un actor: cuánto le duele, de 0 a 100 (DLR-1 de la misma spec). Estado de la instancia: se lee con `dolorDe` (`dolor.ts`), que le cuenta el
	 * piso de sus efectos.
	 */
	public dolor?: number;
	/** Un actor: el id del item que deja al morir (ver `acciones/Morir.ts`). Dato de la definición. */
	public cadaver?: string;
	/** Un item: su peso en kg (el de una unidad). */
	public peso?: number;
	/** Un item: si varias unidades forman una pila (ver `Item.cantidad`). */
	public apilable?: boolean;
	/** Un item: los segundos de juego que tarda en pudrirse a temperatura normal (ver `perecedero.ts`). */
	public perecedero?: number;
	/** Un item: se empuña en la mano principal (ver `equipo.ts`). */
	public armaComp?: DatosArma;
	/** Un item: se lleva puesto en su ranura (ver `equipo.ts`). */
	public armaduraComp?: DatosArmadura;
	/** Un item: se come, se bebe o se usa, y se gasta (ver `acciones/Usar.ts`). */
	public usoComp?: DatosUso;
	/** Un item: una semilla, que se siembra (ver `acciones/Sembrar.ts`). */
	public semillaComp?: DatosSemilla;
	/** Un item: se arroja bien, con este daño (ver `distancia.ts`). */
	public arrojadizoComp?: DatosArrojadizo;
	/** Un item: una munición que suma daño al disparo (ver `ataqueADistancia` en `combate.ts`). */
	public municionComp?: DatosMunicion;
	/** Un item: sirve de herramienta, con estas cualidades y su nivel (ver `herramientas.ts`). */
	public cualidades?: DatosCualidades;
	/** Un item: se lee y enseña recetas, hechizos o una skill (un libro, un patrón, un manual; ver `lectura.ts`). */
	public lecturaComp?: DatosLectura;
	/** Un item: lleva escrito un hechizo, que lanza quien lo lee (ver `magia/pergaminos.ts`, spec `specs/archivo/34-mana-y-hechizos.md`). */
	public pergaminoComp?: DatosPergamino;
	/** Un item: lo que vale una unidad, en monedas (ver `comercio.ts`). Sin el campo, no se comercia. */
	public valor?: number;
	/** Un item: cuántos usos aguanta entero (ver `durabilidad.ts`). Sin el campo, no se gasta. */
	public durabilidad?: number;
	/** Un item: sirve de carnada (ver `pesca.ts`, PSC-3 de `specs/archivo/67-pesca-y-botes.md`). */
	public cebo?: DatosCebo;
	/** Un item: cómo se repara, si no tiene receta (ver `reparacion.ts`). */
	public reparacion?: DatosReparacion;
	/** Un actor: compra y vende (un mercader, ver `comercio.ts`). Dato de la definición. */
	public comercio?: DatosComercio;
	/** Un actor: enseña recetas y skills (un maestro, ver `maestros.ts`). Dato de la definición. */
	public maestro?: DatosMaestro;
	/** Un actor: lo que lleva además si lo crea la fábrica de una locación (BTN-4 de `specs/archivo/57-niveles-del-mundo.md`; ver `mapa/locaciones/habitantes.ts`). Dato de la definición. */
	public botin?: { tabla: string, cuantos: number };
	/** Un actor: es un jefe, con su nombre y su botín asegurado (CRJ-1 de `specs/archivo/61-criaturas.md`; ver `jefes.ts`). Dato de la definición. */
	public jefe?: DatosJefe;
	/** Quien se regenera: cuándo recibió por última vez daño de lo que se lo impide, en ms de juego (CRR-4 de la misma spec; ver `rasgos.ts`). Estado de la instancia. */
	public ultimoFuegoEn?: number;
	/** Quien se regenera: cuándo se avisó por última vez que se cura. No se guarda. */
	public seCuroEn?: number;
	/** Quien aterra: el jugador ya tiró al verlo (CRR-6; ver `terror.ts`). Estado de la instancia. */
	public yaAterro?: boolean;
	/** El jugador: los rasgos que descubrió de cada criatura, por el id de su definición (CRU-1; ver `enciclopedia/conocimiento.ts`). Estado de la instancia. */
	public rasgosDescubiertos?: Record<string, RasgoDescubierto[]>;
	/** Un actor: lo que dice al saludar; sin el campo, no habla. Dato de la definición. */
	public saludos?: readonly string[];
	/**
	 * Un actor: su reputación con cada facción, por id (sin la facción, la base de los datos). Estado de la instancia (ver
	 * `reputacion.ts`, spec `specs/archivo/reputacion-bidireccional.md`).
	 */
	public reputacion?: Record<string, number>;
	/** Un actor: las regiones de las locaciones de las que oyó hablar. Estado de la instancia (MAPC-3 de `specs/archivo/33-mapa-del-mundo.md`). */
	public rumores?: RegionPos[];
	/** Un actor: las regiones de las locaciones de las que sabe la variante. Estado de la instancia (ver `mapaDelMundo/variantes.ts`). */
	public variantesConocidas?: RegionPos[];
	/** Un actor: los encargos que tomó y no cobró ni falló. Estado de la instancia (ENR-1 de `specs/archivo/59-encargos.md`; ver `encargos/encargos.ts`). */
	public encargos?: EncargoActivo[];
	/** Un actor: los encargos que ya tomó de cada aldea en la última semana. Estado de la instancia (ENR-1). */
	public encargosTomados?: EncargosTomados;
	/** Un actor: sus notas en el mapa del mundo. Estado de la instancia (MAPN-1 de `specs/archivo/33-mapa-del-mundo.md`). */
	public notas?: NotaDelMapa[];
	/** Un actor: los chunks de la superficie que descubrió en el mapa del mundo, por clave. Estado de la instancia (ver `mapaDelMundo/descubiertos.ts`). */
	public chunksDescubiertos?: Set<string>;
	/**
	 * El jugador: lo que vio, por categoría, para la enciclopedia (ver `enciclopedia/conocimiento.ts`, spec
	 * `specs/archivo/25-ayuda-en-el-juego.md`, ENCC-1). Estado de la instancia; un NPC no lo tiene.
	 */
	public enciclopedia?: Enciclopedia;
	/** Un actor: si anda sigiloso (spec `specs/archivo/39-sigilo.md`, SIGA-1; ver `sigilo.ts`). Estado de la instancia: se guarda si es `true`. */
	public sigiloso?: true;
	/** Un actor: se monta (el caballo, la mula: spec `specs/archivo/43-monturas-y-carros.md`, MOND-2; ver `monturas.ts`). Dato de la definición. */
	public montura?: DatosMontura;
	/** Una feature: es un carro, que se engancha y se arrastra (MOND-4). Dato de la definición. */
	public carro?: true;
	/** Un actor: la montura que está montando, fuera del mapa mientras tanto (MONM-1). Estado de la instancia. */
	public montando?: Entidad;
	/** Un actor: el `idInstancia` de su dueño, si es una montura con dueño (MONM-1). Estado de la instancia. */
	public dueño?: number;
	/** Un actor: dónde está el bote en el que está embarcado, que es donde está él (BOT-2 de `specs/archivo/67-pesca-y-botes.md`). Estado de la instancia. */
	public navegando?: PosicionLocal;
	/** Un actor embarcado: el seguidor que lleva, fuera del mapa mientras tanto (BOT-5 de la misma spec). Estado de la instancia. */
	public pasajero?: Entidad;
	/** Un actor: dónde está el carro que arrastra (CAR-1). Estado de la instancia. */
	public arrastrando?: PosicionLocal;
	/** Un animal de la fauna: la clave del chunk que lo pobló, su zona de cría (RNF-1 de `specs/archivo/53-renovacion-del-mundo.md`). */
	public origen?: string;
	/** Un enemigo que puso la fábrica de una locación: la región de ella (ENG-3 de `specs/archivo/59-encargos.md`). Estado de la instancia. */
	public locacion?: RegionPos;
	/** Un mercader: cuándo repuso su mercadería por última vez, en ms de juego (RNM-1 de la misma spec). */
	public repuestoEn?: number;
	/** Un mercader: lo que vuelve a tener al reponer (RNM-1): los ids y cantidades de sus datos, con las monedas de su nivel. */
	public mercanciaInicial?: Record<string, number>;
	/** Un actor: los modificadores de sus stats, estado de la instancia (se leen con `Stats`). */
	public modificadores?: Modificador[];
	/** Un actor: los efectos que tiene, estado de la instancia (se manejan con `Efectos`). */
	public efectos?: EfectoActivo[];
	/** Un actor: la acción de varios turnos que está haciendo o que dejó pausada (ver `Actividades`). */
	public actividad?: Actividad;
	/** Un actor: la experiencia de cada skill que practicó, por id (sin la skill, 0). Estado de la instancia (ver `Skills`). */
	public skills?: Record<string, number>;
	/**
	 * Un actor: el id de su raza (`razas.json`), o ninguna. Estado de la instancia: lo que da se lee de los datos (ver
	 * `razas/razas.ts`, spec `specs/archivo/26-razas.md`).
	 */
	public raza?: string;
	/**
	 * Un actor: los ids de los traits que eligió (`traits.json`), en el orden de los datos. Estado de la instancia: los innatos
	 * salen de su raza y lo que dan se lee de los datos (ver `traits/traits.ts`, spec `specs/archivo/27-traits.md`).
	 */
	public traits?: readonly string[];
	/**
	 * Un actor: la diferencia elegida con la base de cada atributo, al crear al personaje (`specs/archivo/28-creacion-de-personaje.md`).
	 * Estado de la instancia: `Stats` la suma a la base.
	 */
	public atributos?: Readonly<Partial<Record<Atributo, number>>>;
	/**
	 * Un actor: el id de su trasfondo (`trasfondos.json`), o ninguno. Estado de la instancia: sus recetas se leen de los datos
	 * (ver `trasfondos/trasfondos.ts`).
	 */
	public trasfondo?: string;
	/** Un actor: su nombre propio (el jugador), o ninguno. Estado de la instancia. */
	public nombrePropio?: string;
	/** Un actor: las necesidades que tiene (ids de `necesidades.json`, ver `Necesidades`). Dato de la definición. */
	public necesidades?: readonly string[];
	/**
	 * Un actor con `necesidades`: cuánto le falta de cada una, por id, en minutos de juego. Estado de la instancia (ver
	 * `Necesidades`).
	 */
	public carencias?: Record<string, number>;
	/** Un actor: las recetas que conoce desde que se crea (ids de `recetas.json`). Dato de la definición. */
	public recetasIniciales?: readonly string[];
	/** Un actor: los hechizos que conoce desde que se crea (ids de `hechizos.json`). Dato de la definición. */
	public hechizosIniciales?: readonly string[];
	/**
	 * Un actor: las recetas que aprendió (leyendo), en orden. Estado de la instancia (ver `crafteo/conocimiento.ts`, spec
	 * `specs/archivo/22-aprender-recetas.md`): las iniciales y las de la práctica se deducen.
	 */
	public recetasAprendidas?: string[];
	/**
	 * Un actor: los hechizos que aprendió, en orden. Estado de la instancia (ver `magia/conocimiento.ts`, spec
	 * `specs/archivo/35-aprender-hechizos.md`, CONH-2): los del trasfondo se deducen.
	 */
	public hechizosAprendidos?: string[];
	/**
	 * Solo en la vista de lectura de un ataque arrojado (`vistaDelAtaque` en `distancia.ts`): con ella, la skill del
	 * ataque es la de arrojar y no la del arma de la mano. No es estado ni se guarda.
	 */
	public arrojando?: true;
	/**
	 * Solo en la vista de lectura de una receta (`vistaDelCrafteo` en `crafteo/crafteo.ts`): la skill de la receta, que es la
	 * única de crafteo que aplica (spec `specs/archivo/21-recetas-y-crafteo.md`, RCD-3). No es estado ni se guarda.
	 */
	public crafteando?: string;
	/**
	 * Solo en la vista de lectura de un lanzamiento (`vistaDelLanzamiento` en `magia/hechizos.ts`): la escuela del hechizo, que es la
	 * única que aplica (spec `specs/archivo/34-mana-y-hechizos.md`, HEZD-1). No es estado ni se guarda.
	 */
	public lanzando?: string;
	/**
	 * Un actor: el maná actual (spec `specs/archivo/34-mana-y-hechizos.md`, MAN-2), con decimales. Sin el campo, lleno. Estado de la instancia: se
	 * lee con `Mana.actual`, que lo recorta al máximo.
	 */
	public mana?: number;
	/**
	 * Un actor: la stamina actual (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, STM-1), con decimales. Sin el campo, llena. Estado de la
	 * instancia: se lee con `staminaDe` (`stamina.ts`), que la recorta a la máxima.
	 */
	public stamina?: number;
	/** Un actor: si en este turno gastó stamina en otra cosa que caminar, así que no recupera (STM-3). No se guarda. */
	public gastoStamina?: boolean;
	/** Un actor: si corre (CORR-1; ver `correr.ts`). Estado de la instancia: se guarda si es `true`. */
	public corriendo?: true;

	// COMPONENTES: los datos de cada uno se tipan con los esquemas (`datos/esquemas/componentes.ts`), más el estado
	// de partida de la instancia (`componentes/`).
	public nombreComp: DatosNombre;
	public renderComp?: DatosRender;
	public statsComp?: StatsComp;
	public visionComp?: VisionComp;
	/** Un actor: su ataque y su armadura naturales (solo datos; se leen con `Stats` y `combate.ts`). */
	public combateComp?: DatosCombate;
	public aiComp?: AIComp;
	public movimientoComp?: MovimientoComp;
	public inventarioComp?: InventarioComp;

	public constructor (id?: string, tipo?: Tipo) {
		this.id = id;
		this.tipo = tipo;
		this.flags = new Set();
	}
}
