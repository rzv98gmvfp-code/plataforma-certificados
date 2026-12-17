// Empaqueta el código del navegador del perfil (React + Remotion Player + Motion) en public/build/profile.js
import { build } from 'esbuild';

await build({
  entryPoints: ['client/profile.jsx'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020'],
  jsx: 'automatic',
  outfile: 'public/build/profile.js',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'linked',
  logLevel: 'info',
});
