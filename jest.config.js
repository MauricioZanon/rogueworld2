// Referencia de opciones: https://jestjs.io/docs/configuration

module.exports = {
	// Los tests se transforman con babel-jest, que usa el mismo babel.config.js que el build
	testEnvironment: 'jsdom',
	roots: ['<rootDir>/tests'],
	setupFilesAfterEnv: ['<rootDir>/tests/setupTests.ts'],
	clearMocks: true,
};
