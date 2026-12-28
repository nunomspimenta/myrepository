// Gera dist/hub-local.html: a aplicação completa num único ficheiro.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const icon = `data:image/svg+xml;base64,${Buffer.from(read('public/icon.svg')).toString('base64')}`;
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('main.js', import.meta.url))],
  bundle: true, write: false, minify: true, format: 'esm', target: 'es2022', charset: 'utf8',
  loader: { '.wasm': 'binary' }, external: ['node:fs', 'node:crypto', 'fs', 'path', 'crypto'], legalComments: 'none',
});
const js = outputFiles[0].text.replaceAll('/icon.svg', icon).replaceAll('</script', '<\\/script');
const html = read('public/index.html')
  .replace('/icon.svg', icon)
  .replace('<link rel="stylesheet" href="/style.css">', () => `<style>${read('public/style.css')}</style>`)
  .replace('<script type="module" src="/main.js"></script>', () => `<script type="module">${js}</script>`);
if (/(src|href)="\//.test(html)) throw new Error('Ficou uma referência externa por incluir.');
mkdirSync(new URL('dist/', root), { recursive: true });
writeFileSync(new URL('dist/hub-local.html', root), html);
console.log(`dist/hub-local.html (${Math.round(html.length / 1024)} KB)`);
