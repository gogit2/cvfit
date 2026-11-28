import type { Config } from 'jest';
// Default import: jest-preset-angular/presets is CommonJS and this file is loaded with
// Node's native TypeScript support (no ts-node needed).
import presets from 'jest-preset-angular/presets/index.js';

const presetConfig = presets.createCjsPreset({ tsconfig: '<rootDir>/tsconfig.spec.json' });

const config: Config = {
  ...presetConfig,
  testEnvironment: 'jest-preset-angular/environments/jest-jsdom-env',
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'html', 'js', 'json', 'mjs'],
};

export default config;
