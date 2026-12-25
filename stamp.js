// Gives every script and stylesheet a ?v=<content hash> so browsers never mix an
// old cached file with a new one. Run `npm run stamp` before committing.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('./', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8').replace(/\r\n/g, '\n');

export function stamped() {
  const src = readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js')).sort().map((f) => `src/${f}`);
  const vendor = ['vendor/three.module.js', 'vendor/three.core.js'];
  const hash = (files) => createHash('sha256').update(files.map(read).join('\0')).digest('hex').slice(0, 10);
  const v = hash([...src, 'style.css']), lib = hash(vendor);
  const imports = { three: `./vendor/three.module.js?v=${lib}` };
  for (const f of vendor) imports[`./${f}`] = `./${f}?v=${lib}`;
  for (const f of src) imports[`./${f}`] = `./${f}?v=${v}`;
  return read('index.html')
    .replace(/<script type="importmap">.*?<\/script>/s, () => `<script type="importmap">${JSON.stringify({ imports })}</script>`)
    .replace(/href="style\.css[^"]*"/, `href="style.css?v=${v}"`)
    .replace(/src="src\/main\.js[^"]*"/, `src="src/main.js?v=${v}"`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('index.html', root), stamped());
