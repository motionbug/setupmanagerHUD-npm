import { defineConfig } from 'tsup';
import { readFileSync } from 'node:fs';

const packageJson = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  outDir: 'dist-worker',
  external: ['cloudflare:workers'],
  target: 'es2022',
  platform: 'browser',
  sourcemap: true,
  define: {
    __PACKAGE_VERSION__: JSON.stringify(packageJson.version),
  },
});
