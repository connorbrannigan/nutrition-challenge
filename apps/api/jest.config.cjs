const path = require('node:path');

// Local runs read the repository's .env; CI may set the variables directly.
try {
  process.loadEnvFile(path.join(__dirname, '../../.env'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

const swc = (syntax) => [
  '@swc/jest',
  { jsc: { parser: { syntax }, target: 'es2023' }, module: { type: 'commonjs' } },
];

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  globalSetup: '<rootDir>/tests/support/global-setup.ts',
  transform: {
    '^.+\\.ts$': swc('typescript'),
    '^.+\\.js$': swc('ecmascript'),
  },
  // These ship only ES modules, so Jest has to transform them (the rest come with Fastify).
  transformIgnorePatterns: ['/node_modules/(?!(kysely|cookie|set-cookie-parser|toad-cache)/)'],
  collectCoverageFrom: ['src/**/*.ts'],
};
