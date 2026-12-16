/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// import EsLint from 'vite-plugin-linter'
import tsConfigPaths from 'vite-tsconfig-paths';
import * as packageJson from './package.json';

// const { EsLinter, linterPlugin } = EsLint
// https://vitejs.dev/config/
// export default defineConfig((configEnv) => ({
export default defineConfig(() => ({
  plugins: [
    react(),
    tsConfigPaths(),
    // linterPlugin({
    //   include: ['./src}/**/*.{ts,tsx}'],
    //   linters: [new EsLinter({ configEnv })],
    // }),
    // dts({
    //   include: ['src/'],
    // }),
  ],
  server: {
    port: 4000,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['src/test/**/*.test.tsx'],
  },
  build: {
    lib: {
      entry: resolve('src', 'main.tsx'),
      name: 'ReactDataTable',
      formats: ['es', 'umd'],
      fileName: (format) => `react-turbo-table.${format}.js`,
    },
    rollupOptions: {
      external: (id) => {
        // Externalize all peer dependencies and their sub-paths
        const peerDeps = Object.keys(packageJson.peerDependencies || {});
        return peerDeps.some(dep => id === dep || id.startsWith(`${dep}/`)) ||
               id === 'react' ||
               id === 'react-dom' ||
               id === 'react/jsx-runtime' ||
               id.startsWith('react/') ||
               id.startsWith('@mui/') ||
               id.startsWith('@emotion/') ||
               id === 'styled-components';
      },
      output: {
        exports: 'named',
        globals: {
          'react': 'React',
          'react-dom': 'ReactDOM',
          'react/jsx-runtime': 'ReactJSXRuntime',
          '@mui/material': 'MaterialUI',
          '@mui/icons-material': 'MaterialUIIcons',
          '@emotion/react': 'EmotionReact',
          '@emotion/styled': 'EmotionStyled',
          'styled-components': 'styled',
        },
      },
    },
  },
}))