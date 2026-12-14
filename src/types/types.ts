import Entidad from '../entidades/Entidad';

/**
 * Flags que puede tener una entidad. La lógica de juego identifica entidades por sus flags, nunca por su nombre.
 * - `PISO`: terreno transitable sobre el que se puede construir (lo usa la generación de dungeons).
 * - `SUBIDA` / `BAJADA`: features que permiten cambiar de nivel.
 * - `JUGADOR`: la entidad controlada por el jugador.
 * - `ABRE_PUERTAS`: actores que pueden abrir y cerrar puertas (terrenos con `abrir` / `cerrar`).
 * - `AGUA`: terreno del que se puede beber (estando encima o al lado, ver `actividades/consumir.ts`).
 * - `QUEMA`: feature que quema a quien está en su tile (el fuego, la fogata; ver `entidades/fuego/Fuego.ts`).
 * - `ENCENDEDOR`: item con el que se encienden luces y se prende fuego (el yesquero; ver `entidades/luces.ts`).
 * - `ANIMAL`: actor que se puede cazar: atacarlo está permitido aunque sea neutral, y lo provoca (ver
 *   `acciones/motivoParaNoAtacar.ts`).
 * - `ROMPE_PUERTAS`: actor que rompe a golpes las puertas que no abre (los no muertos; ver `entidades/romper.ts`).
 * - `LEE`: actor que sabe leer (ver `entidades/lectura.ts`).
 * - `NADA`: actor que nada: cruza el agua profunda (su `paso`; ver `entidades/transitabilidad.ts`).
 */
export const FLAGS = [
	'INTRANSITABLE',
	'OPACO',
	'PISO',
	'SUBIDA',
	'BAJADA',
	'JUGADOR',
	'ABRE_PUERTAS',
	'AGUA',
	'QUEMA',
	'ENCENDEDOR',
	'ANIMAL',
	'ROMPE_PUERTAS',
	'LEE',
	'NADA',
] as const;

export type Flag = typeof FLAGS[number];

/**
 * Ids de las entidades que el código usa directamente (`EntidadFactory.crearEntidad('...')` u `obtenerDefinicion('...')`).
 * No son todos los de `entidades.json`: una definición que solo se referencia desde los datos (por ejemplo,
 * desde `pisoEquivalente`) no hace falta agregarla acá. Un test verifica que cada id exista en los datos.
 */
export const IDS_ENTIDADES = [
	'piso_pasto', 'piso_tierra', 'piso_piedra', 'piso_madera', 'piso_ladrillo',
	'pared_tierra', 'pared_piedra', 'pared_madera', 'pared_ladrillo',
	'reja_hierro', 'puerta_cerrada', 'puerta_abierta', 'agua_poco_profunda', 'agua_profunda',
	'piso_ceniza', 'arbol', 'veta_hierro',
	'escalera_bajada', 'escalera_subida', 'tumba', 'sarcofago', 'huesos', 'altar', 'fuego', 'fogata', 'brasero',
	'arbusto_bayas', 'arbusto', 'ramas_caidas', 'piedras_sueltas', 'planta_milenrama',
	'daga_oxidada', 'espada_corta', 'espada_larga', 'escudo_madera', 'garrote', 'hacha', 'lanza', 'armadura_cuero', 'cota_malla', 'arco_corto', 'honda', 'hueso', 'pan', 'flecha', 'moneda', 'piedra',
	'pocion_curacion', 'hierba_curativa', 'antidoto', 'venda', 'milenrama', 'baya', 'frasco_agua', 'antorcha', 'farol', 'aceite', 'yesquero',
	'pico', 'pala', 'tronco', 'rama', 'fibra', 'mineral_hierro',
	'goblin', 'goblin_arquero', 'goblin_chaman', 'esqueleto', 'zombi', 'jugador',
	'conejo', 'ciervo', 'jabali', 'lobo', 'oso', 'carne_cruda', 'cuero',
	'puerta_mausoleo_con_llave', 'puerta_mausoleo_cerrada', 'puerta_mausoleo_abierta', 'puerta_trabada_norte', 'puerta_trabada_sur', 'puerta_trabada_este', 'puerta_trabada_oeste', 'puerta_rota',
	'derrumbe', 'zarzal', 'rastrillo_cerrado', 'rastrillo_abierto', 'palanca_arriba', 'palanca_abajo', 'llave_mausoleo', 'ganzua', 'pata_de_cabra',
	'libro_flecheria', 'libro_herbolaria', 'patron_armadura_cuero',
	'cofre', 'cofre_cerrado', 'cofre_roto', 'barril', 'bolsa_fibra', 'mochila_cuero',
	'empalizada', 'cama', 'bandido', 'bandido_arquero', 'cofre_bandidos', 'llave_bandidos',
	'aldeano', 'mercader', 'herrero', 'curandero', 'guardia', 'horno', 'yunque',
	'ermitano', 'santuario_elementos', 'santuario_vida', 'santuario_mente', 'santuario_tierra', 'santuario_sombra',
	'grimorio_elementos', 'grimorio_mente', 'grimorio_tierra', 'grimorio_sombra',
	'puerta_sellada', 'rastrillo_sellado', 'roca_viva', 'agua_sumergida', 'barro_maldito', 'pocion_respirar_agua', 'tonico_amargo',
	'pergamino_romper_sello', 'pergamino_respirar_bajo_el_agua', 'pergamino_calor_interior', 'pergamino_moldear_piedra',
	'nigromante', 'notas_alquimista', 'pocion_mana', 'mesa_alquimia', 'hongos_luminosos', 'planta_raiz_amarga', 'algas', 'planta_flor_escarcha',
	'anillo_proteccion', 'anillo_fuerza', 'amuleto_buho', 'amuleto_calor', 'daga_venenosa', 'anillo_profundidades', 'amuleto_arcano',
	'espada_escarcha', 'espada_llameante', 'baston_arcano', 'pico_runico',
] as const;

export type IdEntidad = typeof IDS_ENTIDADES[number];

/** Prototipos por id. Es un `Map` de `string`: los datos pueden tener ids que no están en `IdEntidad`. */
export type ListaEntidades = Map<string, Entidad>;
