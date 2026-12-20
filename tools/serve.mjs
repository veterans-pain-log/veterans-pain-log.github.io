// Runs the app on this computer only, for trying it out: node tools/serve.mjs  (then open the address it prints)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
const port = Number(process.argv[2]) || 8440;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
  try {
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error('outside');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': `${TYPES[extname(file)] || 'text/plain'}; charset=utf-8`, 'Cache-Control': 'no-cache' }).end(body);
  } catch (e) { res.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}/`));
