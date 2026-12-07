import Mapa from '../../mapa/Mapa';
import { EventManager } from '../../utils/event-manager/eventManager';
import Entidad from '../Entidad';

export default (entidad: Entidad): void => {
	Mapa.obtenerTile(entidad.posicion).actor = null;
	if(entidad.aiComp) {
		entidad.aiComp.estaActivo = false;
	}
	EventManager.quitar(entidad);
};
