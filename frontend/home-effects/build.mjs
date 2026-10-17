import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const output = fileURLToPath(new URL('../../src/main/resources/static/js/vendor/react-bits/', import.meta.url));
await mkdir(output, { recursive: true });
await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['src/home-effects.jsx'],
  outfile: `${output}/home-effects.js`,
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'linked',
  banner: { js: '/*! EventHub homepage • React Bits by David Haz. License: /js/vendor/react-bits/LICENSE.txt */' }
});
await copyFile(new URL('./react-bits/LICENSE', import.meta.url), `${output}/LICENSE.txt`);
console.log('Built local React Bits assets for Spring Boot.');
