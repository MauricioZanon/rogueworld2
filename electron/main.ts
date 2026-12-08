import { app, BrowserWindow } from 'electron';
import * as path from 'path';
import * as url from 'url';
import { installExtension, REACT_DEVELOPER_TOOLS } from 'electron-devtools-installer';

let mainWindow: Electron.BrowserWindow | null;

function createWindow() {
	mainWindow = new BrowserWindow({
		width: 1100,
		height: 700,
		backgroundColor: 'white',
		webPreferences: {
			// El renderer no tiene acceso a Node: entidades.json viene en el bundle (ver EntidadRepository).
			nodeIntegration: false,
			contextIsolation: true,
		},
	});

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