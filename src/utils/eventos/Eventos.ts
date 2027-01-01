import type { DatosRecoleccion, VerboDeUso } from '../../datos/esquemas/componentes';
import type { DatosEfecto } from '../../datos/esquemas/efectos';
import type { Actitud } from '../../datos/esquemas/facciones';
import type { DatosHechizo } from '../../datos/esquemas/hechizos';
import type { DatosNecesidad, DatosUmbral } from '../../datos/esquemas/necesidades';
import type { DatosReceta } from '../../datos/esquemas/recetas';
import type { DatosSkill } from '../../datos/esquemas/skills';
import type { ComoSeRevela } from '../../entidades/AI-states/emboscada';
import type { DefinicionDeActividad } from '../../entidades/actividades/Actividades';
import type { TipoDeAtaque } from '../../entidades/combate';
import type { MotivoParaNoCorrer } from '../../entidades/correr';
import type { MotivoDelFallo } from '../../entidades/encargos/fallar';
import type { EncargoActivo } from '../../entidades/encargos/tipos';
import Entidad from '../../entidades/Entidad';
import type Item from '../../entidades/Item';
import type { Ranura } from '../../entidades/ranuras';
import type { MetodoDeForzar } from '../../entidades/acciones/Cerraduras';
import type { NovedadDelGanado } from '../../mapa/corrales';
import type { Locacion } from '../../mapa/locaciones/locaciones';
import type { IdTiempo } from '../../mapa/meteorologia/meteorologia';
import type { PosicionLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';

/** Los eventos de juego y los datos que lleva cada uno. */
export type EventosDeJuego = {
	/**
	 * Un actor atacó a otro (ver `combate.ts`): si acertó, el daño que hizo (0 si la armadura lo absorbió entero), si
	 * fue crítico y cuánto absorbió la armadura, y si lo mató (después se emite `muerte`). `tipo` dice si fue un golpe,
	 * un disparo o un item arrojado; en los dos últimos, `proyectil` es la unidad disparada o arrojada. `efectos` son los
	 * ids de los que le aplica el golpe (las heridas, HERC-3 de `specs/archivo/19-heridas-y-enfermedades.md`), que avisan después con
	 * `efectoAplicado`.
	 */
	ataque: {
		atacante: Entidad; objetivo: Entidad; tile: Tile;
		acerto: boolean; critico: boolean; daño: number; absorbido: number; mata: boolean;
		tipo: TipoDeAtaque; proyectil?: Item; efectos: string[];
		/** Fue un golpe a traición: el defensor estaba desprevenido (SIGT-3 de `specs/archivo/39-sigilo.md`). */
		aTraicion?: true;
		/** La parte del cuerpo del defensor en que pegó (PCG-2 de `specs/archivo/50-partes-del-cuerpo.md`), si acertó y tiene partes. */
		parte?: string;
		/** El arma de la mano con que atacó, si tenía (lo arrojado y lo disparado, en `proyectil`). */
		arma?: Item;
		/** El defensor resiste ese tipo de daño (CRR-2 de `specs/archivo/61-criaturas.md`). */
		resistido?: true;
		/** El golpe casi no le hizo nada: no era de plata ni mágico (CRR-3). */
		atraviesa?: true;
	};
	/** Un golpe le fracturó una parte al actor (PCE-3 de la misma spec). Después, `efectoAplicado` con `fractured`. */
	fractura: { actor: Entidad; parte: string };
	/** El dolor le hizo perder el turno al actor (DLR-3 de la misma spec). */
	paralizado: { actor: Entidad };
	/**
	 * Un actor arrojó una unidad de un item de su inventario al tile (ver `acciones/Arrojar.ts`): `item` es la pila del
	 * tile en que quedó y `objetivo`, el actor al que se la arrojó, si había uno (el ataque se avisa con `ataque`).
	 */
	arrojar: { actor: Entidad; item: Item; tile: Tile; objetivo?: Entidad };
	/**
	 * Murió un actor, que ya no está en el mapa ni en la cola de turnos: lo mató `atacante` o, sin atacante, la
	 * `causa` (el nombre del efecto que lo mató, como "envenenado"). `jefe`, si era uno (CRJ-3 de `specs/archivo/61-criaturas.md`).
	 */
	muerte: { atacante?: Entidad; objetivo: Entidad; tile: Tile; causa?: string; jefe?: true };
	/** Un actor que se regenera (el trol) se está curando (CRR-4 de la misma spec): una vez cada tanto, no cada turno. */
	seCura: { actor: Entidad };
	/** Una criatura se levantó de su cadáver en el tile (CRR-4). */
	seLevanta: { actor: Entidad; tile: Tile };
	/** Se quemó un cadáver del que se iba a levantar una criatura (CRR-4): ya no se levanta. */
	cadaverQuemado: { tile: Tile; cadaver: Item };
	/**
	 * Un actor lanzó un hechizo (HEZ-8 de `specs/archivo/34-mana-y-hechizos.md`): si salió bien y, si falló con contragolpe, el daño y los efectos
	 * que se llevó; `pergamino` es la pila que leyó (si salió bien, ya con una unidad menos) y `tile`, a dónde apuntó. Después, por
	 * cada actor alcanzado, `hechizoAlcanzo`.
	 */
	lanzamiento: {
		actor: Entidad; hechizo: DatosHechizo; exito: boolean; contragolpe?: { daño: number; efectos: string[] }; pergamino?: Item; tile?: Tile;
	};
	/** Un hechizo que salió bien alcanzó a un actor: el daño, lo que lo curó, los efectos que le aplicó y si lo mató (después, `muerte`). */
	hechizoAlcanzo: { lanzador: Entidad; objetivo: Entidad; hechizo: DatosHechizo; daño: number; curado: number; efectos: string[]; mata: boolean; resistido?: true };
	/** El actor recibió un efecto o, con `renovado`, se le renovó uno que ya tenía (ver `Efectos.aplicar`). */
	efectoAplicado: { actor: Entidad; efecto: DatosEfecto; renovado?: true; parte?: string };
	/** Al actor se le terminó un efecto: venció o se lo quitaron. */
	efectoTerminado: { actor: Entidad; efecto: DatosEfecto; parte?: string };
	/**
	 * Un efecto del actor venció sin que se lo quitaran y se convirtió en `siguiente` (su `alVencer`, HERC-4 de
	 * `specs/archivo/19-heridas-y-enfermedades.md`: la herida se infectó), o un item lo convirtió (la férula, `usoComp.convierte`). No se emiten `efectoTerminado` ni `efectoAplicado`.
	 */
	efectoEvoluciono: { actor: Entidad; efecto: DatosEfecto; siguiente: DatosEfecto; parte?: string };
	/**
	 * Una necesidad del actor cambió de umbral (ver `Necesidades`): `umbral` es el nuevo (`null`: volvió a la
	 * normalidad), y `empeoro`, si subió. Los efectos de los umbrales avisan antes con sus propios eventos.
	 */
	necesidad: { actor: Entidad; necesidad: DatosNecesidad; umbral: DatosUmbral | null; empeoro: boolean };
	/** Un actor recogió `cantidad` unidades de un item del tile: `item` es la pila de su inventario en que quedaron. */
	recoger: { actor: Entidad; item: Item; cantidad: number; tile: Tile };
	/** Un actor soltó `cantidad` unidades de un item de su inventario: `item` es la pila del tile en que quedaron. */
	soltar: { actor: Entidad; item: Item; cantidad: number; tile: Tile };
	/** Un actor se puso un item de su inventario en `ranura`; `quitados` es lo que se quitó para eso (volvió al inventario). */
	equipar: { actor: Entidad; item: Item; ranura: Ranura; quitados: Item[] };
	/** Un item de `dueño` dejó de estar entero: rinde menos (spec `specs/archivo/54-desgaste-y-reparacion.md`; ver `desgaste.ts`). */
	itemGastado: { item: Item; dueño: Entidad };
	/** Un item de `dueño` se rompió (DUD-1): no sirve hasta repararlo. Si lo tenía puesto, sigue puesto. */
	itemRoto: { item: Item; dueño: Entidad };
	/** Un actor terminó de reparar un item suyo (RPR-3): quedó entero. */
	reparado: { actor: Entidad; item: Item };
	/** Un actor se quitó el item que tenía en `ranura`: volvió a su inventario. */
	desequipar: { actor: Entidad; item: Item; ranura: Ranura };
	/**
	 * Un actor comió, bebió o usó (`verbo`) una unidad de un item de su inventario: `item` es la unidad gastada, y
	 * `curado`, la vida que recuperó de verdad (sin pasar de la máxima). Los efectos que aplica o quita avisan después.
	 * Si lo usó en otro actor (el chamán), `objetivo` es ese actor, y la vida y los efectos son suyos. `podrido`, si estaba
	 * podrido (POD-6 de `specs/archivo/19-heridas-y-enfermedades.md`: intoxica). `parte`, la del cuerpo que trató (la venda), si trata una.
	 */
	usar: { actor: Entidad; item: Item; verbo: VerboDeUso; curado: number; objetivo?: Entidad; podrido?: true; parte?: string };
	/**
	 * Un actor encendió una luz (spec `specs/archivo/16-luz-y-fuego.md`, ANT-2): si no la tenía puesta, se la puso y `quitados` es lo que
	 * se quitó para eso; `recargada`, si estaba vacía y la llenó.
	 */
	encender: { actor: Entidad; item: Item; quitados: Item[]; recargada: boolean };
	/** Un actor apagó la luz que tiene puesta. */
	apagar: { actor: Entidad; item: Item };
	/** Un actor llenó una luz con su recarga (el farol con aceite). */
	recargar: { actor: Entidad; item: Item };
	/** A una luz encendida del actor le queda poco combustible (`AVISO_DE_COMBUSTIBLE_MS`). */
	luzPorAgotarse: { actor: Entidad; item: Item };
	/** A una luz encendida del actor se le terminó el combustible: se apagó y, si `consumida` (la antorcha), desapareció. */
	luzAgotada: { actor: Entidad; item: Item; consumida: boolean };
	/**
	 * Cambió el tiempo que hace donde está el jugador (TIEE-5 de `specs/archivo/31-clima-y-temperatura.md`): `anterior` y `actual` son ids de
	 * `TIPOS_DE_TIEMPO`. No se emite al entrar o salir del subsuelo ni la primera vez después de empezar o cargar.
	 */
	cambioDelTiempo: { actor: Entidad; anterior: IdTiempo; actual: IdTiempo };
	/** Empezó a arder el tile (`Fuego.prender`, spec `specs/archivo/16-luz-y-fuego.md`). */
	fuegoPrendido: { tile: Tile };
	/** Se apagó el fuego del tile: se terminó y el terreno quedó quemado. */
	fuegoApagado: { tile: Tile };
	/** Un actor le prendió fuego a un tile (`Acciones.incendiar`). */
	incendiar: { actor: Entidad; tile: Tile };
	/**
	 * Un actor terminó de recolectar el recurso del tile (spec `specs/archivo/17-herramientas-y-recoleccion.md`, REC-4): `obtenidos` es lo
	 * que fue a su inventario y `enElSuelo`, lo que no le entró (cada pila con la cantidad que recibió).
	 */
	recolectar: { actor: Entidad; tile: Tile; recoleccion: DatosRecoleccion; obtenidos: Item[]; enElSuelo: Item[] };
	/**
	 * Un actor llenó un frasco en el agua del tile (HRV-3 de `specs/archivo/55-agricultura-y-conservacion.md`): `id` es el del frasco lleno, que
	 * quedó en el suelo si no le entraba.
	 */
	llenar: { actor: Entidad; id: string; tile: Tile; enElSuelo: boolean };
	/** Un actor sembró en el tile (AGR-3 de la misma spec): `item` es la semilla que gastó. */
	sembrar: { actor: Entidad; item: Item; tile: Tile };
	/**
	 * Un actor terminó una receta (spec `specs/archivo/21-recetas-y-crafteo.md`, CRA-7): `obtenidos` es lo que fue a su inventario y
	 * `enElSuelo`, lo que no le entró; si la receta se construye (una feature o un terreno), `tile` es donde quedó.
	 */
	craftear: { actor: Entidad; receta: DatosReceta; obtenidos: Item[]; enElSuelo: Item[]; tile?: Tile };
	/**
	 * Un actor desarmó lo del tile (spec `specs/archivo/23-construccion-y-muebles.md`, DES-3): `definicion` es lo que tenía (el muro, la
	 * cama), `obtenidos` lo que fue a su inventario y `enElSuelo`, lo que no le entró.
	 */
	desarmar: { actor: Entidad; tile: Tile; definicion: Entidad; obtenidos: Item[]; enElSuelo: Item[] };
	/**
	 * Un actor aprendió recetas (spec `specs/archivo/22-aprender-recetas.md`, CON-2, CON-3): leyendo el `libro`, o con la práctica de la
	 * `skill` (después de `skillSubio`). `recetas` son solo las nuevas, en el orden de los datos o del libro.
	 */
	aprenderRecetas: { actor: Entidad; recetas: DatosReceta[]; libro?: Item; skill?: DatosSkill; maestro?: Entidad };
	/**
	 * Un actor aprendió hechizos (spec `specs/archivo/35-aprender-hechizos.md`, CONH-4): `hechizos` son solo los nuevos, en orden, y el origen, el
	 * `libro` (un grimorio o un pergamino que estudió), el `maestro` o el `santuario` (el id de la feature).
	 */
	aprenderHechizos: { actor: Entidad; hechizos: DatosHechizo[]; libro?: Item; maestro?: Entidad; santuario?: string };
	/**
	 * Un actor le compró (`compra`) o le vendió (`venta`) a un mercader (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, COMR-4): `item` es la
	 * pila en que quedó lo que pasó, `cantidad` cuántas unidades pasaron y `precio`, las monedas que se pagaron.
	 */
	comercio: { actor: Entidad; mercader: Entidad; item: Item; cantidad: number; precio: number; tipo: 'compra' | 'venta' };
	/** Un mercader repuso su mercadería (RNM-2 de `specs/archivo/53-renovacion-del-mundo.md`). */
	reponer: { mercader: Entidad };
	/** Un alumno le pagó a un maestro una lección de la skill, hasta `nivel` (MAE-3): empieza la actividad `leccion`. */
	leccion: { alumno: Entidad; maestro: Entidad; skill: DatosSkill; nivel: number; precio: number };
	/** Un actor abrió la cerradura de la puerta del tile con su llave (spec `specs/archivo/20-cerraduras-y-barreras.md`, CER-2). */
	abrirConLlave: { actor: Entidad; tile: Tile; llave: Item; parte: 'terreno' | 'feature' };
	/** Un actor cerró con llave la puerta del tile (CER-3). */
	cerrarConLlave: { actor: Entidad; tile: Tile; llave: Item };
	/** Un actor trabó la puerta del tile con una tranca, de su lado (TRB-2 de `specs/archivo/56-refugio-y-base.md`). */
	trabar: { actor: Entidad; tile: Tile };
	/** Un actor rearmó el lazo disparado del tile (TRP-1 de la misma spec). */
	rearmar: { actor: Entidad; tile: Tile };
	/** El jugador se enteró de que un lazo atrapó un animal (REFI-3): `presa` es la definición del animal. */
	lazoAtrapo: { tile: Tile; presa: Entidad };
	/** Un actor sacó un pez con la caña (PSC-4 de `specs/archivo/67-pesca-y-botes.md`). `enElSuelo`: no lo podía cargar y quedó en su tile. */
	pescar: { actor: Entidad; tile: Tile; pez: Item; enElSuelo: boolean };
	/** Un actor dejó sin peces la zona donde pescaba (PSC-5 de la misma). */
	sinPeces: { actor: Entidad; tile: Tile };
	/** El jugador se enteró de que una nasa atrapó algo (PEI-5 de la misma): `cuantos` peces tiene. */
	nasaConPeces: { tile: Tile; cuantos: number };
	/** Un hoyo en el hielo que el jugador ve se cerró (HIE-3 de la misma). */
	hoyoCerrado: { tile: Tile };
	/** Un actor subió al bote del tile o bajó de él (BOT-2 de la misma): `pasajero`, el seguidor que va con él, si hay. */
	embarcar: { actor: Entidad; tile: Tile; pasajero?: Entidad };
	desembarcar: { actor: Entidad; tile: Tile; pasajero?: Entidad };
	/**
	 * Un actor cayó en la trampa del tile (TRP-3): `trampa` es su definición, y `parte`, la pierna lastimada (sin ella, un cuerpo sin partes). Si lo
	 * mata, después `muerte`.
	 */
	caerEnTrampa: { actor: Entidad; tile: Tile; trampa: Entidad; daño: number; mata: boolean; parte?: string };
	/** Un actor destrabó la puerta del tile desde el lado de la tranca (TRA-2). */
	destrabar: { actor: Entidad; tile: Tile };
	/**
	 * Un actor terminó un intento de forzar la cerradura del tile (CER-4), con una ganzúa o con una pata de cabra: si lo
	 * logró y, si falló con la ganzúa, si se le rompió una.
	 */
	forzar: { actor: Entidad; tile: Tile; metodo: MetodoDeForzar; exito: boolean; rompioLaGanzua: boolean; parte: 'terreno' | 'feature' };
	/**
	 * Un actor golpeó o terminó de romper el terreno del tile (ROM-2, ROM-3): `rompio` si quedó roto; `terreno`, el id del
	 * que golpeó (si lo rompió, el tile ya tiene otro).
	 */
	romper: { actor: Entidad; tile: Tile; terreno: string; rompio: boolean };
	/**
	 * Un actor accionó el mecanismo de la feature del tile (MEC-1): `accion` es el texto del mecanismo (`Pull the lever`;
	 * la feature ya es otra) y `cambiados`, los tiles cuyo terreno cambió.
	 */
	accionar: { actor: Entidad; tile: Tile; accion: string; cambiados: Tile[] };
	/**
	 * Hubo un ruido en el tile (ROM-4), hecho por `actor` si hay uno: `oyentes` son los NPC que fueron a ver. Con `leve` (los pasos y
	 * las peleas del jugador, SIGR-1 de `specs/archivo/39-sigilo.md`), son los que sumaron sospecha.
	 */
	ruido: { tile: Tile; radio: number; actor?: Entidad; oyentes: Entidad[]; leve?: true };
	/** El actor empezó o dejó de andar sigiloso (SIGA-1 de `specs/archivo/39-sigilo.md`). */
	sigilo: { actor: Entidad; sigiloso: boolean };
	/**
	 * El actor empezó o dejó de correr (CORR-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). Con `motivo`, dejó solo: ya no puede (sin
	 * stamina, a oscuras, con demasiada carga).
	 */
	correr: { actor: Entidad; corre: boolean; motivo?: MotivoParaNoCorrer };
	/** El actor montó (`monta`) o desmontó la montura (MONM-2, MONM-3 de `specs/archivo/43-monturas-y-carros.md`). */
	montura: { actor: Entidad; montura: Entidad; monta: boolean };
	/** El actor le compró la montura al mercader por `precio` monedas (MONC-2). */
	monturaComprada: { actor: Entidad; mercader: Entidad; montura: Entidad; precio: number };
	/** El actor le pagó la noche al posadero (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`). */
	camaAlquilada: { actor: Entidad; posadero: Entidad; precio: number };
	/** El actor empezó a seguir al jefe (SEG-5 de `specs/archivo/66-seguidores.md`). */
	seguidorSeUnio: { actor: Entidad; jefe: Entidad };
	/** El actor dejó de seguirlo, vivo (SEG-5, SEL-4): lo despidió o perdió la lealtad. */
	seguidorSeFue: { actor: Entidad; jefe: Entidad; motivo: 'despedido' | 'lealtad' };
	/** Murió un seguidor (SEG-7). Después, `muerte`. */
	seguidorMurio: { actor: Entidad; jefe: Entidad };
	/** Un día de cobro del seguidor (SEL-1, SEL-2): si cobró (sin el campo, no cobra) y si comió. */
	diaDelSeguidor: { actor: Entidad; jefe: Entidad; cobro?: boolean; comio: boolean };
	/** El seguidor quedó con la vida en un cuarto o menos (SEI-4). */
	seguidorMalherido: { actor: Entidad; jefe: Entidad };
	/** El seguidor se queda donde está y espera (SEM-2, SEM-5): no pasó por la escalera, o quedó lejos. */
	seguidorSeQueda: { actor: Entidad; jefe: Entidad };
	/** Llegó a la aldea el que volvía (SEG-11): con `premio`, un cautivo que liberó el jugador. */
	llegoALaAldea: { actor: Entidad; destino: PosicionLocal; premio?: true };
	/** Se pasaron un item entre el jefe y un seguidor (SEL-5): la pila donde quedó y cuántos. */
	pasarle: { de: Entidad; a: Entidad; item: Item; cantidad: number };
	/** Un animal quedó manso (DOM-5 de `specs/archivo/68-domar-y-criar.md`): `jefe` es quien lo amansó. */
	amansado: { actor: Entidad; jefe: Entidad };
	/** Un animal comió lo que le dio el actor, de la mano o del suelo, y sigue sin ser manso (DOM-3). */
	alimentado: { actor: Entidad; animal: Entidad; item: Item; enElSuelo?: true };
	/** Lo que le pasó al ganado de ese jefe en los días que se calcularon (GNI-3): `ausente`, mientras no estaba. */
	novedadesDelGanado: { jefe: Entidad; novedades: NovedadDelGanado[]; ausente: boolean };
	/** El actor ordeñó o esquiló a un animal (GAN-2): qué sacó y cuánto. `enElSuelo`: no lo podía cargar todo. */
	sacado: { actor: Entidad; animal: Entidad; id: string; cantidad: number; enElSuelo: boolean };
	/** El actor faenó a un animal suyo (DOM-8). */
	faenado: { actor: Entidad; animal: Entidad };
	/** El actor le compró un animal al mercader por `precio` monedas (DOM-6). */
	ganadoComprado: { actor: Entidad; mercader: Entidad; animal: Entidad; precio: number };
	/** Liberó a un cautivo (SEC-5). */
	liberado: { actor: Entidad; cautivo: Entidad };
	/** El hechicero le abrió al actor los sellos de su torre (LPC-3 de la misma spec). */
	selloAbierto: { actor: Entidad; dueño: Entidad; sellos: Tile[] };
	/** El actor enganchó (`enganchado`) o soltó el carro (CAR-2). */
	carro: { actor: Entidad; carro: Entidad; enganchado: boolean };
	/** La sospecha del NPC llegó al máximo: descubrió al jugador (SIGN-3). */
	descubierto: { npc: Entidad; jugador: Entidad };
	/** La sospecha del NPC pasó el umbral: sospecha y va a investigar la pista (SIGN-3). */
	sospecha: { npc: Entidad; pista: PosicionLocal };
	/** Un actor con poca vida empezó a huir (pasó al estado `flee`, spec `specs/archivo/14-ia-ampliada.md`). */
	huida: { actor: Entidad };
	/**
	 * Un actor que entró en combate gritó para avisar a sus aliados de `enemigo`; `avisados` son los que pasaron a `combat`. Con el motivo
	 * `manada` (IAM-3 de `specs/archivo/51-ia-tactica.md`), su manada se retira: `avisados` son los demás, que pasaron a `flee`.
	 */
	aviso: { actor: Entidad; enemigo?: Entidad; avisados: Entidad[]; motivo?: 'manada' };
	/** La manada del actor se juntó y ataca al enemigo (IAM-2): `manada` son los demás. */
	manadaAtaca: { actor: Entidad; enemigo: Entidad; manada: Entidad[] };
	/** El emboscador dejó de estar oculto (IAE-2 e IAE-3), y cómo. */
	revelado: { actor: Entidad; como: ComoSeRevela };
	/** Un rastreador encontró el rastro del jugador por primera vez (IAU-2). */
	rastro: { actor: Entidad };
	/** Un actor terminó de leer un manual que le enseña la skill (LIBR-1 de `specs/archivo/60-materiales-y-equipo.md`): antes del `skillSubio`, si sube. */
	estudiar: { actor: Entidad; libro: Item; skill: DatosSkill };
	/** El actor descubrió una skill, practicándola o con una lección (`Skills.descubierta`): antes del `skillSubio`, si además sube. */
	skillDescubierta: { actor: Entidad; skill: DatosSkill };
	/** Una skill del actor subió de nivel al practicarla (ver `Skills.practicar`): `nivel` es el nuevo. */
	skillSubio: { actor: Entidad; skill: DatosSkill; nivel: number };
	/**
	 * Cambió la reputación del actor con una facción (spec `specs/archivo/reputacion-bidireccional.md`, RB-10): de `antes` a `despues`,
	 * con la actitud que corresponde a cada valor.
	 */
	reputacion: { actor: Entidad; faccion: string; antes: number; despues: number; actitudAntes: Actitud; actitudDespues: Actitud };
	/**
	 * El actor tomó un encargo de la aldea del aldeano (ENR-2 de `specs/archivo/59-encargos.md`): `destino` es la aldea a la que hay que llevar algo, si no la
	 * conocía y quedó anotada en su mapa.
	 */
	encargoAceptado: { actor: Entidad; aldeano: Entidad; encargo: EncargoActivo; destino?: Locacion };
	/** Murió el último de los que pedía un encargo de cazar o despejar del actor (ENX-1): falta cobrarlo. */
	encargoHecho: { actor: Entidad; encargo: EncargoActivo };
	/** El actor cobró un encargo (ENX-2): las monedas y los items de la recompensa, y cuáles no le entraron. Después, `reputacion`. */
	encargoCobrado: { actor: Entidad; aldeano: Entidad; encargo: EncargoActivo; monedas: number; items: Item[]; enElSuelo: Item[] };
	/** Un encargo del actor falló (ENX-3): por el plazo o porque lo abandonó. Después, `reputacion`. */
	encargoFallado: { actor: Entidad; encargo: EncargoActivo; motivo: MotivoDelFallo };
	/**
	 * El actor dejó de seguir su camino porque apareció un enemigo a la vista (`enemigo`, el nuevo más cercano), porque
	 * recibió daño (sin `enemigo`) o porque el próximo paso quema (`fuego`). No se emite cuando el camino se descarta
	 * por un obstáculo.
	 */
	caminoInterrumpido: { actor: Entidad; enemigo?: Entidad; fuego?: true; rezagado?: Entidad };
	/** El actor terminó una actividad (ver `Actividades`): ya no la tiene. */
	actividadTerminada: { actor: Entidad; actividad: DefinicionDeActividad };
	/**
	 * La actividad del actor quedó pausada: `motivo` es la frase de la pausa (`ves un goblin`, `pierdes vida`), con el
	 * enemigo nuevo a la vista si fue por eso, o `porElJugador` si la detuvo él (con Escape o haciendo otra cosa).
	 */
	actividadInterrumpida: { actor: Entidad; actividad: DefinicionDeActividad; motivo: string; enemigo?: Entidad; porElJugador?: true };
};

export type TipoEvento = keyof EventosDeJuego;
type Oyente<T extends TipoEvento> = (datos: EventosDeJuego[T]) => void;

/**
 * Bus de eventos: la lógica de juego avisa lo que pasa sin conocer a la vista (la consola, los sonidos...),
 * y la vista se suscribe a lo que le interesa.
 */
export class Eventos {

	private static oyentes: { [T in TipoEvento]?: Set<Oyente<T>> } = {};

	/** Devuelve la función que quita la suscripción. */
	public static suscribir<T extends TipoEvento>(tipo: T, oyente: Oyente<T>): () => void {
		const oyentes: Set<Oyente<T>> = Eventos.oyentes[tipo] ?? new Set();
		Eventos.oyentes[tipo] = oyentes as (typeof Eventos.oyentes)[T];
		oyentes.add(oyente);
		return () => {
			oyentes.delete(oyente);
		};
	}

	public static emitir<T extends TipoEvento>(tipo: T, datos: EventosDeJuego[T]): void {
		// Copia: un oyente puede desuscribirse mientras se recorre.
		const oyentes: Set<Oyente<T>> = Eventos.oyentes[tipo] ?? new Set();
		[...oyentes].forEach((oyente) => oyente(datos));
	}

	/** Quita todos los oyentes. */
	public static reiniciar(): void {
		Eventos.oyentes = {};
	}

}
