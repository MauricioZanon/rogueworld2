# Jugar desde la consola

`herramientas/jugar.js` abre el juego en Electron, hace una lista de pasos (teclas, clics, capturas) y lo cierra. Sirve para ver un cambio de la interfaz o del mapa funcionando sin jugar a mano: los tests prueban la lógica, pero no muestran si un color, una ventana o un efecto quedó bien. Lo usa Claude; también se puede correr a mano.

```bash
node herramientas/jugar.js --ayuda
node herramientas/jugar.js --nueva foto:inicio 'Numpad6*3' foto:caminar
node herramientas/jugar.js --nueva=hunter --semilla=7 F9 'clic:Spawn actor' escribir:goblin Enter texto
npm run jugar -- --nueva foto
```

## Opciones

- `--nueva[=personaje]`: empieza una partida con ese personaje armado (el texto de la opción en `Choose a character`: `soldier`, `hunter`, `smith`, `healer`; por defecto, `soldier`). Sin `--nueva` ni `--continuar`, se queda en el menú principal.
- `--continuar`: sigue la partida de la corrida anterior. Sin esto, cada corrida empieza con los datos vacíos (la partida y las opciones guardadas).
- `--semilla=N`: la semilla del mundo (por defecto, 1). Con la misma semilla y los mismos pasos, las capturas salen iguales byte a byte.
- `--ventana=ANCHOxALTO`: el tamaño del contenido de la ventana (por defecto, 1400x900).
- `--visible`: deja la ventana a la vista. Por defecto se abre fuera de la pantalla, para no tapar lo que se está haciendo.
- `--compilar`: compila aunque no haya cambios.

## Pasos

En orden, cada uno un argumento (entre comillas si tiene `*`, espacios o caracteres del shell):

- Una tecla, con los nombres de Playwright: `g`, `F9`, `Enter`, `Escape`, `Numpad8`, `ArrowUp`, `?`, `<`. `Numpad6*5` la aprieta cinco veces. Una letra mayúscula va con Shift: `Shift+B` (construir), no `B`.
- `escribir:texto`: escribe el texto letra por letra (filtrar una lista, el nombre del personaje).
- `clic:texto`: clic en el primer elemento de la interfaz que contiene ese texto (una opción de una lista, un botón).
- `celda:dx,dy`, `derecho:dx,dy`, `sobre:dx,dy`: clic, clic derecho o el mouse encima de una celda del mapa, contada desde la del jugador (`1,0` es la del este, `0,-1` la del norte). La celda se calcula como `ajustarGrilla`.
- `esperar:ms`: espera (una actividad larga, un camino).
- `foto[:nombre]`: captura de la ventana; `mapa[:nombre]`: solo del mapa. Quedan en `.jugar/fotos/`, numeradas en orden, y se borran al empezar cada corrida.
- `texto`: muestra el texto de la interfaz (el sidebar, la consola y las ventanas abiertas). Es más barato que una captura cuando alcanza con leer.

Si los pasos no piden ninguna captura ni ningún texto, al final saca una. Después de cada paso espera 150 ms (el juego dibuja a 15 cuadros por segundo).

## Cómo funciona

- **Compila en su propia carpeta** (`.jugar/app`), con la API de webpack y las configuraciones de `webpack/`: el renderer en desarrollo (para tener el menú de debug, `F9`) y el proceso principal en producción, para que cargue el renderer del disco y no del dev server. Solo compila si algo de `src/`, `electron/`, `webpack/`, `babel.config.js` o `package-lock.json` es más nuevo que la última compilación. No toca `dist/` ni el dev server de `npm run dev`, que pueden estar corriendo a la vez.
- **Datos aparte**: Electron arranca con `--user-data-dir=.jugar/datos`, así que la partida guardada y el `localStorage` son de la herramienta. Antes de seguir, comprueba que Electron usa esa carpeta: nunca toca la partida del usuario.
- **La semilla**: el `RNG` toma su semilla de `Math.random` al cargarse (es el único uso de `Math.random` del juego, en `RNG.ts`). Un script que corre antes que los del juego hace que `Math.random` devuelva `N / 2^32` hasta `DOMContentLoaded`, así que la semilla sale `N`; después vuelve a ser el de siempre.
- **Errores**: un error de la página o de la consola (`error`, `warning`) se muestra; un paso que falla (un `clic:` que no encuentra el texto, una tecla que Playwright no conoce) saca la captura `fallo` y termina con código 1, igual que si la página tiró un error.
- Usa `playwright-core` (sin navegadores: maneja el Electron de `node_modules`). La variable `ELECTRON_RUN_AS_NODE`, que VS Code pone en sus terminales, se borra para Electron.
