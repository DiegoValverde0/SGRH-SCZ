/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.spec.ts'],
  testTimeout: 20000,
  maxWorkers: 1,
  moduleDirectories: ['node_modules', '<rootDir>/apps/api/node_modules'],
  moduleNameMapper: {
    '^@sgrh/domain$': '<rootDir>/packages/domain/src/index.ts',
    '^@sgrh/domain/(.*)$': '<rootDir>/packages/domain/src/$1',
  },
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: {
          target: 'ES2022',
          module: 'CommonJS',
          moduleResolution: 'node',
          strict: true,
          skipLibCheck: true,
          esModuleInterop: true,
          forceConsistentCasingInFileNames: true,
          resolveJsonModule: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          baseUrl: '.',
          paths: {
            '@sgrh/domain': ['packages/domain/src/index.ts'],
            '@sgrh/domain/*': ['packages/domain/src/*'],
            '@nestjs/*': ['apps/api/node_modules/@nestjs/*'],
            bcrypt: ['apps/api/node_modules/@types/bcrypt'],
            'reflect-metadata': ['apps/api/node_modules/reflect-metadata'],
          },
        },
        diagnostics: {
          ignoreCodes: [151002],
        },
      },
    ],
  },
};
