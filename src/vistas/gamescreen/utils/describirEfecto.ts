import { Efectos } from '../../../entidades/efectos/Efectos';
import Entidad from '../../../entidades/Entidad';
import { EfectoMostrado } from '../../../store/store';

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;
const HORA = 60 * MINUTO;

/**
 * El tiempo que le queda a un efecto, en la unidad más grande que tenga sentido y redondeado hacia arriba (`13 s`,
 * `2 min`, `1 h`): un efecto no muestra 0 mientras dura. Un permanente (sin tiempo) da `null`.
 */
export function tiempoRestante(milisegundos: number | undefined): string | null {
	if (milisegundos === undefined) return null;
	const segundos = Math.ceil(milisegundos / SEGUNDO);
	if (segundos < 60) return `${ segundos } s`;
	const minutos = Math.ceil(milisegundos / MINUTO);
	if (minutos < 60) return `${ minutos } min`;
	return `${ Math.ceil(milisegundos / HORA) } h`;
}

/** Los efectos del actor como los muestra el sidebar, en el orden en que se aplicaron. */
export function efectosParaElSidebar(entidad: Entidad): EfectoMostrado[] {
	return Efectos.activos(entidad).map((activo) => {
		const { id, nombre, descripcion, perjudicial } = Efectos.obtener(activo.id);
		return { id, nombre, descripcion, perjudicial: !!perjudicial, restante: tiempoRestante(activo.restante) };
	});
}

/** Lo que muestra el sidebar de un efecto: `! envenenado 20 s` (la marca, solo si es perjudicial; el tiempo, si vence). */
export function textoDelEfecto(efecto: EfectoMostrado): string {
	return [efecto.perjudicial ? '!' : '', efecto.nombre, efecto.restante ?? ''].filter(Boolean).join(' ');
}
