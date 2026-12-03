// Throwaway bootstrap only: no product API or task data.
const http = require('node:http');
const crypto = require('node:crypto');
let bootstrap = '';
process.stdin.setEncoding('utf8');
process.stdin.once('data', chunk => {
  bootstrap = chunk.trim();
  const session = crypto.randomBytes(32).toString('hex');
  const server = http.createServer((req, res) => {
    const origin = `http://127.0.0.1:${server.address().port}`;
    if (req.headers.host !== `127.0.0.1:${server.address().port}` ||
        (req.headers.origin && req.headers.origin !== origin)) {
      res.writeHead(403).end(); return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    if (req.method === 'POST' && req.url === '/bootstrap' && bootstrap && req.headers['x-bootstrap'] === bootstrap) {
      bootstrap = '';
      res.setHeader('Set-Cookie', `session=${session}; HttpOnly; SameSite=Strict; Path=/`);
      res.writeHead(303, {Location:'/'}).end(); return;
    }
    if (req.headers.cookie !== `session=${session}`) { res.writeHead(401).end('Unauthorized'); return; }
    if (req.method !== 'GET' || req.url !== '/') { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('AI Collaboration Board — DEV-21 bootstrap\nProtected local workbench. Product features are not implemented.');
  });
  server.listen(0, '127.0.0.1', () => process.stdout.write(`${server.address().port}\n`));
});
process.stdin.on('end', () => process.exit(0));
