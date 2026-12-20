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
  transform: {
    '^.+\\.ts$': swc('typescript'),
    '^.+\\.js$': swc('ecmascript'),
  },
  // Kysely ships only ES modules, so Jest has to transform it.
  transformIgnorePatterns: ['/node_modules/(?!kysely/)'],
  passWithNoTests: true,
  collectCoverageFrom: ['src/**/*.ts'],
};
