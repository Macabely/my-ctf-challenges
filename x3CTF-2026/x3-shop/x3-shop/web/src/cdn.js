import http from 'node:http';
import {CDN_HOST, DOMAIN, createApp, escapeHtml, handleError, host, products, send} from './common.js';

const app = createApp();

app.use((req, res, next) => {
  const h = host(req);
  if (h === CDN_HOST) return next();
  if (h === DOMAIN) return res.redirect(301, `https://${DOMAIN}${req.originalUrl}`);
  send(res, 404, 'Unknown host');
});

app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  res.status(405).set('Allow', 'GET, HEAD').type('text/plain').send('Method Not Allowed');
});

app.get('/', (req, res) => send(res, 200, '<!doctype html><title>x3 CDN</title><p>x3 Shop CDN</p>'));

app.get(/^\/img\/(\d+)\.svg$/, (req, res) => {
  const product = products.find(p => p.id === Number(req.params[0]));
  if (!product) return send(res, 404, 'Not found', {'Content-Type': 'text/plain'});
  send(res, 200, `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">
<rect width="480" height="320" fill="${product.color}"/>
<text x="240" y="170" font-family="system-ui,sans-serif" font-size="28" fill="#fff" text-anchor="middle">${escapeHtml(product.name)}</text>
</svg>`, {'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400'});
});

app.get(/^\/view\/(\d+)$/, (req, res, next) => {
  const product = products.find(p => p.id === Number(req.params[0]));
  if (!product) return next();
  send(res, 200, `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(product.name)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem}img{width:100%;height:auto;border-radius:.5rem}</style></head>
<body>
<h2>${escapeHtml(product.name)}</h2>
<img src="/img/${product.id}.svg" alt="${escapeHtml(product.name)}">
<p id="who"></p>
<script>
fetch('https://${DOMAIN}/api/account', {credentials: 'include'})
  .then(r => r.ok ? r.json() : null)
  .then(d => { if (d) who.textContent = 'Signed in as ' + d.username + '.'; })
  .catch(() => {});
</script>
</body>
</html>`);
});

app.use((req, res) => send(res, 404, '<!doctype html><title>Not found</title><h4>Not found</h4>'));
app.use(handleError);

http.createServer(app).listen(80, '0.0.0.0', () => console.log(`[web] cdn on http://${CDN_HOST}/`));
