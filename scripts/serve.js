import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve(process.env.STATIC_ROOT || 'app');
const base = (process.env.BASE_PATH || '').replace(/\/$/,'');
if(base && (!base.startsWith('/') || base.includes('..')))throw new Error('BASE_PATH must be an absolute URL prefix.');
const port = Number(process.env.PORT || 4174);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.obj': 'text/plain', '.txt': 'text/plain' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if(base&&url.pathname===base){res.writeHead(302,{Location:base+'/'}).end();return;}
    if(base&&!url.pathname.startsWith(base+'/')){res.writeHead(404).end('Not found');return;}
    const path = resolve(root, '.' + decodeURIComponent(url.pathname.slice(base.length)));
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const file = (await stat(path)).isDirectory() ? resolve(path, 'index.html') : path;
    res.writeHead(200, { 'Content-Type': `${mime[extname(file)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('Not found'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Remeshing Lab: http://127.0.0.1:${server.address().port}${base}/`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { server.closeAllConnections(); server.close(); });
