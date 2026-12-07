import { z } from 'zod';

// Los mensajes de validación en castellano, como el resto del juego. Los esquemas importan `z` desde acá
// para que la configuración se aplique antes de usarlos.
z.config(z.locales.es());

export { z };
