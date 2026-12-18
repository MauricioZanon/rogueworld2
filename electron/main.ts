import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';
import * as url from 'url';
import { installExtension, REACT_DEVELOPER_TOOLS } from 'electron-devtools-installer';
import { borrarPartida, escribirPartida, leerPartida } from './archivoDePartida';

/** La partida guardada va en la carpeta de datos del usuario (ALM-1). */
const carpetaDeDatos = (): string => app.getPath('userData');

// Lo que pide el renderer por `window.rogueworld` (ver `preload.ts`).
ipcMain.handle('partida:leer', () => leerPartida(carpetaDeDatos()));
ipcMain.handle('partida:escribir', (_evento, texto: string) => escribirPartida(carpetaDeDatos(), texto));
ipcMain.handle('partida:borrar', () => borrarPartida(carpetaDeDatos()));
// Sincrónico: el renderer lo usa mientras se cierra la ventana, cuando ya no puede esperar una promesa.
ipcMain.on('partida:escribir-sincronico', (evento, texto: string) => {
	try {
		escribirPartida(carpetaDeDatos(), texto);
		evento.returnValue = true;
	} catch (error) {
		console.error('No se pudo guardar la partida al cerrar:', error);
		evento.returnValue = false;
	}
});
ipcMain.on('app:salir', () => app.quit());

let mainWindow: BrowserWindow | null;

function createWindow() {
	mainWindow = new BrowserWindow({
		width: 1100,
		height: 700,
		// Se muestra recién maximizada (abajo), para que no se vea primero chica.
		show: false,
		backgroundColor: 'white',
		webPreferences: {
			// El renderer no tiene acceso a Node: entidades.json viene en el bundle (ver EntidadRepository), y la
			// partida guardada le llega por la API del preload.
			nodeIntegration: false,
			contextIsolation: true,
			preload: path.join(__dirname, 'preload.js'),
		},
	});

	mainWindow.maximize();
	mainWindow.show();

	if (process.env.NODE_ENV === 'development') {
		mainWindow.loadURL('http://localhost:4000');
	} else {
		mainWindow.loadURL(
			url.format({
				pathname: path.join(__dirname, 'renderer/index.html'),
				protocol: 'file:',
				slashes: true,
			})
		);
	}

	mainWindow.on('closed', () => {
		mainWindow = null;
	});
}

app.on('ready', createWindow)
	.whenReady()
	.then(() => {
		if (process.env.NODE_ENV === 'development') {
			installExtension(REACT_DEVELOPER_TOOLS)
				.then((extension) => console.log(`Added Extension:  ${ extension.name }`))
				.catch((err) => console.log('An error occurred: ', err));
		}
	});