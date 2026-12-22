import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/main.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
  // @fuku/shared is consumed as TypeScript source, so it must be bundled in.
  noExternal: ['@fuku/shared'],
});
