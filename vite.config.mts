import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // React 16 does not have the automatic JSX runtime
  plugins: [react({ jsxRuntime: 'classic' })],
  // Keep the variable names from the Create React App days (.env files)
  envPrefix: 'REACT_APP_',
  // Some older libraries expect the `global` variable that webpack provided
  define: { global: 'globalThis' },
  server: { port: 3000 },
  preview: { port: 3000 },
  // The bundle is one file, as it was with Create React App
  build: { outDir: 'build', chunkSizeWarningLimit: 1500 },
  css: {
    preprocessorOptions: {
      // Bootstrap 4 uses Sass features that newer Sass versions warn about
      scss: { quietDeps: true, silenceDeprecations: ['import'] },
    },
  },
  test: { environment: 'jsdom' },
});
