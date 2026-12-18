import { contextBridge, ipcRenderer } from 'electron';
import type { ApiRogueworld } from '../src/utils/partida/almacen';

/**
 * Lo único del proceso principal que ve el renderer (ALM-2 de `specs/archivo/08-guardar-y-cargar.md`): leer, escribir y borrar la
 * partida guardada, y cerrar la app. El renderer no tiene Node (`contextIsolation`): esto le llega en
 * `window.rogueworld`.
 */
const api: ApiRogueworld = {
	partida: {
		leer: () => ipcRenderer.invoke('partida:leer'),
		escribir: (texto) => ipcRenderer.invoke('partida:escribir', texto),
		borrar: () => ipcRenderer.invoke('partida:borrar'),
		escribirAlCerrar: (texto) => {
			ipcRenderer.sendSync('partida:escribir-sincronico', texto);
		},
	},
	salir: () => ipcRenderer.send('app:salir'),
};

contextBridge.exposeInMainWorld('rogueworld', api);
