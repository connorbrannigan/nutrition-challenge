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
  globalSetup: '<rootDir>/tests/support/global-setup.ts',
  transform: {
    '^.+\\.ts$': swc('typescript'),
    '^.+\\.js$': swc('ecmascript'),
  },
  // These ship only ES modules, so Jest has to transform them (the rest come with Fastify).
  transformIgnorePatterns: ['/node_modules/(?!(kysely|cookie|set-cookie-parser|toad-cache)/)'],
  // server.ts and cli/ are tested by running them as processes, which Jest can't measure.
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts', '!src/cli/**'],
  // Constitution II: 90% for business logic (src/domain), 80% overall.
  coverageThreshold: {
    global: { lines: 80, branches: 80, functions: 80, statements: 80 },
    './src/domain/': { lines: 90, branches: 90, functions: 90, statements: 90 },
  },
};
