/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: '<rootDir>/tests/support/jsdom-env.cjs',
  // Use packages' CommonJS builds (react-router, openapi-fetch) rather than their ESM browser builds.
  testEnvironmentOptions: { customExportConditions: ['require', 'default'] },
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.{ts,tsx}'],
  transform: {
    // Packages that ship as ES modules only.
    '^.+\\.m?js$': [
      '@swc/jest',
      {
        jsc: {
          parser: { syntax: 'ecmascript' },
          target: 'es2023',
          // React Router checks Vite's import.meta.hot, which CommonJS cannot parse.
          transform: { optimizer: { globals: { vars: { 'import.meta.hot': 'undefined' } } } },
        },
        module: { type: 'commonjs' },
      },
    ],
    '^.+\\.tsx?$': [
      '@swc/jest',
      {
        jsc: {
          parser: { syntax: 'typescript', tsx: true },
          transform: { react: { runtime: 'automatic' } },
          target: 'es2023',
        },
        module: { type: 'commonjs' },
      },
    ],
  },
  transformIgnorePatterns: ['/node_modules/(?!(react-router|@remix-run|cookie-es)/)'],
  moduleNameMapper: { '\\.css$': '<rootDir>/tests/support/style-stub.cjs' },
  setupFilesAfterEnv: ['@testing-library/jest-dom'],
  passWithNoTests: true,
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/main.tsx'],
  coverageThreshold: { global: { lines: 80, branches: 80, functions: 80, statements: 80 } },
};
