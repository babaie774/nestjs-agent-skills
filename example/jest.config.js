/** @type {import('jest').Config} */
module.exports = {
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }] },
  moduleFileExtensions: ['js', 'json', 'ts'],
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/../test/support/silence-logs.ts'],
  collectCoverageFrom: ['**/*.service.ts', '**/*.guard.ts', '**/*.processor.ts'],
  coverageDirectory: '../coverage',
};
