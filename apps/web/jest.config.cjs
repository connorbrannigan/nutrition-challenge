/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/tests'],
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
  passWithNoTests: true,
  collectCoverageFrom: ['src/**/*.{ts,tsx}'],
};
