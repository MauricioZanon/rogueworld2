// El proyecto `balance` de Jest (spec specs/archivo/48-herramientas-de-balance.md, HBC-3): las curvas objetivo y los presupuestos de
// una partida larga (specs/archivo/52-partidas-largas.md, PLP-1), que tardan más que los demás tests. Corre con `npm run test:balance` y en el CI, no con `npm test`. El reporte (`npm run balance`) usa esta misma
// configuración con otro `testMatch`.
const base = require('./jest.config');

module.exports = {
	...base,
	displayName: 'balance',
	testMatch: ['<rootDir>/tests/balance/curvas*.test.ts', '<rootDir>/tests/balance/{equipo,botin,economia}.test.ts', '<rootDir>/tests/rendimiento/**/*.test.ts'],
	testPathIgnorePatterns: [],
	// Cada curva son cien peleas, y el reporte, muchas más.
	testTimeout: 10 * 60 * 1000,
};
