// Small local preview server: npm run dev
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(join('dist', p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'text/plain' }).end(b); }
  catch { res.writeHead(404, { 'content-type': types['.html'] }).end(await readFile('dist/404.html')); }
}).listen(4321, '127.0.0.1', () => console.log('http://localhost:4321'));
