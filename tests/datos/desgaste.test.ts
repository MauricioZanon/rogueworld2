import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS, ArchivoDeDatos } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { durabilidadDe, fraccionDeDurabilidad } from '../../src/entidades/durabilidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Tipo } from '../../src/entidades/Tipos';
import { IdEntidad } from '../../src/types/types';

/** Los datos del desgaste (spec `specs/archivo/54-desgaste-y-reparacion.md`, punto 1). */

const COSA = { id: 'cosa_que_se_gasta', tipo: 'ITEM', nombreComp: { nombre: 'thing' }, renderComp: { simbolo: ')', colorSimbolo: '#ffffff' }, peso: 1, durabilidad: 10 };
const REPARACION = { componentes: [[{ id: 'stone' }]], tiempo: 60 };

function cargarCon(item: Record<string, unknown>): ReturnType<typeof cargarDefiniciones> {
	const archivos = ARCHIVOS_DE_DATOS.map((archivo) => JSON.parse(JSON.stringify(archivo)) as ArchivoDeDatos);
	(archivos.find(({ ruta }) => ruta.endsWith('items.json')).datos as unknown[]).push({ ...COSA, ...item });
	return cargarDefiniciones(archivos);
}

test('sin receta ni reparacion | no carga, y el error nombra el archivo y el id (DUR-3)', () => {
	expect(() => cargarCon({})).toThrow(/items\.json: cosa_que_se_gasta: durabilidad: no se podría reparar/);
});

test('con reparacion | carga', () => {
	expect(() => cargarCon({ reparacion: REPARACION })).not.toThrow();
});

test.each([
	['un componente que no existe', { componentes: [[{ id: 'nada' }]] }, /reparacion\.componentes\.0\.0\.id: no existe: nada/],
	['una feature que no lo es', { cerca: ['stone'] }, /reparacion\.cerca\.0: stone no es una feature/],
	['una skill que no existe', { skill: 'nada' }, /reparacion\.skill: no existe la skill: nada/],
	['una skill que no es de crafteo', { skill: 'dodge' }, /reparacion\.skill: dodge no es una skill de crafteo/],
])('una reparacion con %s | no carga', (_caso, cambio, error) => {
	expect(() => cargarCon({ reparacion: { ...REPARACION, ...cambio } })).toThrow(error);
});

test.each([
	['apilable', { reparacion: REPARACION, apilable: true }],
	['durabilidad 0', { reparacion: REPARACION, durabilidad: 0 }],
	['reparacion sin durabilidad', { reparacion: REPARACION, durabilidad: undefined }],
])('%s | no carga', (_caso, cambio) => {
	expect(() => cargarCon(cambio)).toThrow(/cosa_que_se_gasta/);
});

test('la espada corta nueva | 300 de 300 (DUR-4)', () => {
	const espada = EntidadFactory.crearItem('short_sword' as IdEntidad);

	expect(espada.durabilidad).toBeUndefined();
	expect(espada.durabilidadMaxima).toBe(300);
	expect(durabilidadDe(espada)).toBe(300);
	expect(fraccionDeDurabilidad(espada)).toBe(1);
});

test('las armas, lo que protege y las herramientas | se gastan todas, salvo lo que se apila (DUR-1)', () => {
	const sinDurabilidad = Definiciones.todas()
		.filter(({ tipo, apilable }) => tipo === Tipo.ITEM && !apilable)
		.filter(({ armaComp, armaduraComp, cualidades }) => armaComp || armaduraComp?.armadura || cualidades)
		.filter(({ durabilidad }) => durabilidad === undefined);

	expect(sinDurabilidad.map(({ id }) => id)).toEqual([]);
});
