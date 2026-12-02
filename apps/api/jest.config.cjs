const path = require('node:path');

// Local runs read the repo's .env; CI sets the variables directly.
try {
  process.loadEnvFile(path.join(__dirname, '../../.env'));
} catch {
  /* no .env file */
}

const swc = (syntax) => [
  '@swc/jest',
  { jsc: { parser: { syntax }, target: 'es2023' }, module: { type: 'commonjs' } },
];

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  globalSetup: '<rootDir>/tests/support/global-setup.ts',
  transform: {
    '^.+\\.ts$': swc('typescript'),
    // Packages that ship as ES modules only.
    '^.+\\.js$': swc('ecmascript'),
  },
  transformIgnorePatterns: ['/node_modules/(?!(kysely|fastify-openapi-glue|@seriousme)/)'],
  passWithNoTests: true,
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/db/types.ts',
    '!src/db/migrations/**',
    '!src/db/migrate.ts',
    '!src/server.ts',
    '!src/cli/create-orchestrator.ts', // interactive prompts; the logic is in bootstrap.ts
  ],
  // Constitution Principle II: 90% for business logic, 80% overall.
  coverageThreshold: {
    global: { lines: 80, branches: 80, functions: 80, statements: 80 },
    './src/domain/': { lines: 90, branches: 90 },
  },
};
