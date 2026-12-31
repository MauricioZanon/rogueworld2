// Referencia de opciones: https://jestjs.io/docs/configuration

module.exports = {
	// Los tests se transforman con babel-jest, que usa el mismo babel.config.js que el build
	testEnvironment: 'jsdom',
	roots: ['<rootDir>/tests'],
	setupFilesAfterEnv: ['<rootDir>/tests/setupTests.ts'],
	clearMocks: true,
	// Las curvas de balance y los presupuestos de una partida larga van en su propio proyecto (`jest.balance.config.js`,
	// `npm run test:balance`): tardan más.
	testPathIgnorePatterns: ['/node_modules/', '/tests/balance/(curvas\\w*|equipo|botin|economia)\\.test\\.ts$', '/tests/rendimiento/'],
};
