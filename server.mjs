// Runs the site on your own machine or server: npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile(new URL('.env', import.meta.url));
} catch {
  // no .env file: sample titles, or a key set some other way
}
const { handle } = await import('./lib/routes.js');

const root = fileURLToPath(new URL('public', import.meta.url));
const vercel = JSON.parse(await readFile(new URL('vercel.json', import.meta.url), 'utf8'));
const headers = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api')) {
      const out = await handle(new Request(url, { method: req.method }));
      res.writeHead(out.status, { ...headers, ...Object.fromEntries(out.headers) });
      return res.end(req.method === 'HEAD' ? undefined : await out.text());
    }
    const path = normalize(join(root, decodeURIComponent(url.pathname)));
    if (path !== root && !path.startsWith(root + sep)) throw new Error('outside');
    const file = url.pathname.endsWith('/') ? join(path, 'index.html') : path;
    const body = await readFile(file);
    res.writeHead(200, { ...headers, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { ...headers, 'content-type': 'text/plain' });
    res.end('Not found');
  }
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => {
  console.log(`http://localhost:${port}`);
  if (!process.env.TMDB_KEY) console.log('No TMDB_KEY yet, so you will see made-up sample titles.');
});
