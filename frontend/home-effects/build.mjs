import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const output = fileURLToPath(new URL('../../src/main/resources/static/js/vendor/react-bits/', import.meta.url));
await mkdir(output, { recursive: true });
await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: { 'home-app': 'src/homepage.jsx', 'event-detail': 'src/event-detail.ts' },
  outdir: output,
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'linked',
  banner: { js: '/*! EventHub effects. Licenses: /js/vendor/react-bits/LICENSE.txt and /js/vendor/react-bits/ASCII-REVEAL-LICENSE.txt */' }
});
await copyFile(new URL('./react-bits/LICENSE', import.meta.url), `${output}/LICENSE.txt`);
await copyFile(new URL('./node_modules/ascii-reveal/LICENSE', import.meta.url), `${output}/ASCII-REVEAL-LICENSE.txt`);
console.log('Built EventHub React and ASCII reveal assets for Spring Boot.');
