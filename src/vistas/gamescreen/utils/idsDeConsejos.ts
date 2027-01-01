/**
 * Los ids de los consejos de primera vez (spec `specs/archivo/25-ayuda-en-el-juego.md`, CONS-2), en el orden del registro (`consejos.ts`).
 * Aparte del registro y sin imports: las opciones (`utils/opciones/Opciones.ts`) validan con ellos los consejos ya vistos, y
 * el registro usa las opciones.
 */
export const IDS_CONSEJOS = [
	'bienvenida', 'primer_item', 'enemigo', 'aldeano', 'hambre', 'sed', 'cansancio', 'frio', 'calor', 'noche', 'herida', 'vida_baja',
	'recolectar', 'skill', 'pergamino', 'agitado', 'encumbrance', 'fractura', 'dolor', 'manada', 'invierno', 'desgaste',
	'agua_sucia', 'conservar_carne', 'techo', 'resistencia', 'subsuelo_profundo', 'seguidor', 'pescar', 'corral', 'forraje',
] as const;

export type IdConsejo = typeof IDS_CONSEJOS[number];

export function esIdDeConsejo(id: unknown): id is IdConsejo {
	return (IDS_CONSEJOS as readonly unknown[]).includes(id);
}
