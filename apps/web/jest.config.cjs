/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jsdom',
  transform: {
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
  moduleNameMapper: { '\\.css$': '<rootDir>/tests/support/style-stub.cjs' },
  setupFilesAfterEnv: ['@testing-library/jest-dom'],
  // main.tsx only mounts the page.
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/main.tsx'],
  // Constitution II: 80% overall. Add 90% for business logic with the first business logic.
  coverageThreshold: { global: { lines: 80, branches: 80, functions: 80, statements: 80 } },
};
