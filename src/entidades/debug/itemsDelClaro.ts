/**
 * Los items de prueba que estaban en el claro del inicio hasta la spec `specs/archivo/65-balance-de-supervivencia.md` (BSI-1 y BSI-2): las piedras, las ramas,
 * las herramientas, los pergaminos y la fibra del cofre. Una partida nueva ya no los tiene: los da el menú de debug.
 */
export const ITEMS_DEL_CLARO: readonly { id: string, cantidad: number }[] = Object.freeze([
	{ id: 'stone', cantidad: 5 },
	{ id: 'branch', cantidad: 2 },
	{ id: 'axe', cantidad: 1 },
	{ id: 'pickaxe', cantidad: 1 },
	{ id: 'scroll_of_light', cantidad: 1 },
	{ id: 'scroll_of_fire_dart', cantidad: 1 },
	{ id: 'plant_fiber', cantidad: 8 },
]);
