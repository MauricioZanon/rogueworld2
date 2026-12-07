import Entidad from './Entidad';
import clone from 'fast-clone';
import RenderComp from './componentes/RenderComp';
import chroma, { Scale } from 'chroma-js';
import EntidadRepository from './EntidadRepository';
import RNG from '../utils/RNG/RNG';
import { NombreEntidad, ListaEntidades } from '../types/types';
import AIComp from './componentes/AIComp';
import { EventManager } from '../utils/event-manager/eventManager';

export default class EntidadFactory {

	private static readonly prototipos: ListaEntidades = EntidadFactory.crearMapaDeEntidades();

	private static crearMapaDeEntidades(): ListaEntidades {
		const resultado = {} as ListaEntidades;
		const entidades: Entidad[] = EntidadRepository.obtenerEntidades();
		entidades.forEach((entidad) => {
			entidad.posicion = { cx: 0, cy: 0, cz: 0, tx: 0, ty: 0 };
			resultado[entidad.nombreComp.nombre] = entidad;
		});

		return resultado;
	}

	public static crearEntidad(nombre: NombreEntidad): Entidad {
		const entidadAClonar = EntidadFactory.prototipos[nombre];
		if (!entidadAClonar) {
			// Sin esto, el error sería un "Cannot read properties of undefined" lejos de la causa.
			throw new Error(`Entidad desconocida: ${ nombre }`);
		}
		const nuevaEntidad: Entidad = clone(entidadAClonar);
		if (nuevaEntidad.renderComp?.colorFondo) {
			this.randomizarColores(nuevaEntidad.renderComp);
		}
		if(nuevaEntidad.aiComp) {
			this.crearAIComp(nuevaEntidad);
		}
		// Cada entidad tiene su propio Set: modificar sus flags no afecta al prototipo ni a otras entidades.
		nuevaEntidad.flags = new Set(entidadAClonar.flags);
		if(nuevaEntidad.aiComp) {
			EventManager.agregar(nuevaEntidad);
		}
		return nuevaEntidad;
	}

	private static crearAIComp(entidad:Entidad): void {
		entidad.aiComp = new AIComp(entidad.aiComp as any);
	}

	/** Una escala por par de colores: crearla para cada tile era casi la mitad del costo de generar un chunk. */
	private static readonly escalas = new Map<string, Scale>();

	/** Desplaza el color de fondo entre 0 % y 14 % hacia el color del símbolo. */
	private static randomizarColores(componente: RenderComp): void {
		const clave = `${ componente.colorFondo }|${ componente.colorSimbolo }`;
		let espectro = EntidadFactory.escalas.get(clave);
		if (!espectro) {
			espectro = chroma.scale([componente.colorFondo, componente.colorSimbolo]);
			EntidadFactory.escalas.set(clave, espectro);
		}
		componente.colorFondo = espectro(RNG.getRandom() * 0.14).hex('rgba');
	}
}
