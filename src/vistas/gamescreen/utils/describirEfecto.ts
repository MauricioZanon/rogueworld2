import { efectosConcedidos, itemQueConcede } from '../../../entidades/efectos/concedidos';
import { EfectoActivo, Efectos } from '../../../entidades/efectos/Efectos';
import { comoSeTrata } from '../../../entidades/efectos/tratamientos';
import Entidad from '../../../entidades/Entidad';
import { Necesidades } from '../../../entidades/necesidades/Necesidades';
import { esEfectoDeStamina } from '../../../entidades/stamina';
import { EfectoMostrado } from '../../../store/store';

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

/**
 * El tiempo que le queda a un efecto, en la unidad más grande que tenga sentido y redondeado hacia arriba (`13 s`,
 * `2 min`, `1 h` y, desde dos días, `6 days`): un efecto no muestra 0 mientras dura. Un permanente (sin tiempo) da `null`.
 */
export function tiempoRestante(milisegundos: number | undefined): string | null {
	if (milisegundos === undefined) return null;
	const segundos = Math.ceil(milisegundos / SEGUNDO);
	if (segundos < 60) return `${ segundos } s`;
	const minutos = Math.ceil(milisegundos / MINUTO);
	if (minutos < 60) return `${ minutos } min`;
	if (milisegundos < 2 * DIA) return `${ Math.ceil(milisegundos / HORA) } h`;
	return `${ Math.ceil(milisegundos / DIA) } days`;
}

/**
 * Los efectos del actor como los muestra el sidebar, en el orden en que se aplicaron. Los de las necesidades y la stamina no: el
 * sidebar las muestra aparte, y los de una parte del cuerpo, con ella (PCI-1 de `specs/archivo/50-partes-del-cuerpo.md`; NECI-1 de `specs/archivo/15-necesidades.md`, STMI-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). La descripción (el `title`) dice además con qué se
 * trata y, si empeora solo, en qué y cuándo (HERI-2 de `specs/archivo/19-heridas-y-enfermedades.md`).
 */
export function efectosParaElSidebar(entidad: Entidad): EfectoMostrado[] {
	const activos = Efectos.activos(entidad).filter(({ id, parte }) => parte === undefined && !Necesidades.esEfectoDeNecesidad(id) && !esEfectoDeStamina(id)).map((activo) => {
		const { id, nombre, perjudicial } = Efectos.obtener(activo.id);
		return { id, nombre, descripcion: descripcionCompleta(activo), perjudicial: !!perjudicial, restante: tiempoRestante(activo.restante) };
	});
	// Los que concede lo que tiene puesto y no tiene de otra forma (MAGU-3 de `specs/archivo/38-contenido-magico.md`): `water breathing (worn)`.
	const concedidos = efectosConcedidos(entidad).filter((id) => !activos.some((activo) => activo.id === id)).map((id) => {
		const { nombre, descripcion } = Efectos.obtener(id);
		const item = itemQueConcede(entidad, id);
		return { id, nombre, descripcion: `${ descripcion } From the ${ item?.nombreComp?.nombre ?? 'equipment' }.`, perjudicial: false, restante: POR_LO_PUESTO };
	});
	return [...activos, ...concedidos];
}

/** Lo que muestra el sidebar en lugar del tiempo de un efecto concedido por lo que se tiene puesto. */
export const POR_LO_PUESTO = '(worn)';

/**
 * La descripción del efecto, con cómo se trata (`Treat it with a bandage.`) y, si tiene `alVencer`, en qué se convierte y
 * cuándo (`It will become infected in 52 min.`).
 */
export function descripcionCompleta(activo: EfectoActivo): string {
	const efecto = Efectos.obtener(activo.id);
	const evolucion = efecto.alVencer && activo.restante !== undefined
		? `It will become ${ Efectos.obtener(efecto.alVencer).nombre } in ${ tiempoRestante(activo.restante) }.`
		: undefined;
	return [efecto.descripcion, comoSeTrata(efecto.id), evolucion].filter(Boolean).join(' ');
}

/** Lo que muestra el sidebar de un efecto: `! envenenado 20 s` (la marca, solo si es perjudicial; el tiempo, si vence). */
export function textoDelEfecto(efecto: EfectoMostrado): string {
	return [efecto.perjudicial ? '!' : '', efecto.nombre, efecto.restante ?? ''].filter(Boolean).join(' ');
}
