// Empaqueta el código del navegador (React + Remotion Player + Motion) en public/build/.
// Dos páginas comparten un mismo bloque con React y Remotion (code splitting).
import { build } from 'esbuild';
import { rmSync } from 'node:fs';

rmSync('public/build', { recursive: true, force: true });
await build({
  entryPoints: { profile: 'client/profile.jsx', landing: 'client/landing.jsx', site: 'client/site.js' },
  bundle: true,
  splitting: true,
  minify: true,
  format: 'esm',
  target: ['es2020'],
  jsx: 'automatic',
  outdir: 'public/build',
  chunkNames: 'chunk-[hash]',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'linked',
  logLevel: 'info',
});
