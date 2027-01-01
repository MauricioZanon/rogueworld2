import { render, screen } from '@testing-library/react';
import React from 'react';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Tipo } from '../../src/entidades/Tipos';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import { VistaInventario, useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import VentanaInventario from '../../src/vistas/gamescreen/components/VentanaInventario';
import { abrirInventario } from '../../src/vistas/gamescreen/controllers/controlInventario';
import { CATEGORIAS_DE_ITEMS, categoriaDeItem } from '../../src/vistas/gamescreen/utils/categoriaDeItem';

/** El inventario por categorías (MEN-2 de `specs/mejoras-menores.md`). */

let jugador: Actor;

function vista(modo: VistaInventario['modo']): VistaInventario {
	abrirInventario(modo);
	return useStore.getState().ventana as unknown as VistaInventario;
}

beforeEach(() => {
	Mapa.reiniciar();
	EventManager.reiniciar();
	reiniciarTeclado();
	jugador = EntidadFactory.crearEntidad('player');
	Mapa.obtenerTile(obtenerLocal({ x: 1, y: 1, z: 1 })).actor = jugador;
	const ids: IdEntidad[] = ['branch', 'bread', 'pickaxe', 'flask_of_water', 'long_sword'];
	jugador.inventarioComp.items = ids.map((id) => EntidadFactory.crearItem(id));
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ ventana: null, mensajesConsola: [] });
});

test.each([
	['long_sword', 'Weapons and ammunition'], ['rusty_dagger', 'Weapons and ammunition'], ['arrow', 'Weapons and ammunition'], ['bolt', 'Weapons and ammunition'],
	['javelin', 'Weapons and ammunition'], ['leather_cap', 'Armor and clothing'], ['leather_backpack', 'Armor and clothing'], ['ring_of_strength', 'Armor and clothing'],
	['pickaxe', 'Tools and light'], ['skinning_knife', 'Tools and light'], ['lockpick', 'Tools and light'], ['torch', 'Tools and light'], ['tinderbox', 'Tools and light'],
	['flask_of_lamp_oil', 'Tools and light'], ['bread', 'Food and drink'], ['flask_of_water', 'Food and drink'], ['healing_potion', 'Medicine and potions'],
	['bandage', 'Medicine and potions'], ['herbal', 'Books and scrolls'], ['scroll_of_light', 'Books and scrolls'], ['branch', 'Materials'], ['stone', 'Materials'],
	['wheat_seed', 'Materials'], ['coin', 'Other'], ['iron_key', 'Other'],
] as [IdEntidad, string][])('%s | %s', (id, categoria) => {
	expect(categoriaDeItem(EntidadFactory.crearItem(id))).toBe(categoria);
});

test('en la ventana | un encabezado por categoría, en orden, y las letras de arriba hacia abajo', () => {
	render(<VentanaInventario vista={ vista('ver') } />);

	const lineas = Array.from(screen.getByRole('listbox', { name: 'Items' }).children).map((linea) => linea.textContent);
	expect(lineas).toEqual([
		'Weapons and ammunition', expect.stringMatching(/^a\).*long sword/), 'Tools and light', expect.stringMatching(/^b\).*pickaxe/),
		'Food and drink', expect.stringMatching(/^c\).*bread/), expect.stringMatching(/^e\).*flask of water/), 'Materials', expect.stringMatching(/^f\).*branch/),
	]);
});

test('en el modo comer | la letra es la misma que al ver, y el índice, el del inventario', () => {
	expect(vista('comer').items.map(({ letra, indice }) => ({ letra, indice }))).toEqual([{ letra: 'c', indice: 1 }, { letra: 'e', indice: 3 }]);
});

test('todos los items tienen una categoría conocida', () => {
	const items = Definiciones.todas().filter(({ tipo }) => tipo === Tipo.ITEM);
	items.forEach(({ id }) => expect(CATEGORIAS_DE_ITEMS).toContain(categoriaDeItem(EntidadFactory.crearItem(id as IdEntidad))));
});
