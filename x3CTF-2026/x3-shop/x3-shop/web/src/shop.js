import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import tls from 'node:tls';
import {execFileSync} from 'node:child_process';
import express from 'express';
import {CDN_HOST, DOMAIN, createApp, escapeHtml, handleError, host, products, send} from './common.js';

const FLAG = process.env.FLAG ?? 'x3c{fake_flag}';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? crypto.randomBytes(16).toString('hex');
const CERT_DIR = process.env.CERT_DIR ?? '/certs';

function loadOrCreateCertificate() {
  const certFile = path.join(CERT_DIR, 'cert.pem');
  const keyFile = path.join(CERT_DIR, 'key.pem');

  if (!fs.existsSync(certFile) || !fs.existsSync(keyFile)) {
    fs.mkdirSync(CERT_DIR, {recursive: true});
    execFileSync('openssl', [
      'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes',
      '-keyout', keyFile, '-out', certFile, '-days', '365',
      '-subj', `/CN=${DOMAIN}`, '-addext', `subjectAltName=DNS:${DOMAIN}`,
    ], {stdio: 'ignore'});
    const der = crypto.createPublicKey(fs.readFileSync(keyFile)).export({type: 'spki', format: 'der'});
    fs.writeFileSync(path.join(CERT_DIR, 'spki.txt'), crypto.createHash('sha256').update(der).digest('base64'));
    console.log(`[web] generated a self-signed certificate for ${DOMAIN}`);
  }
  return {cert: fs.readFileSync(certFile), key: fs.readFileSync(keyFile)};
}

const users = new Map([
  ['administrator', {password: ADMIN_PASSWORD, apiKey: FLAG}],
  ['guest', {password: 'guest', apiKey: 'guest-' + crypto.randomBytes(12).toString('hex')}],
]);
const sessions = new Map();

const cookieValue = (req, name) =>
  (req.headers.cookie ?? '').split(';').map(c => c.trim().split('=')).find(([k]) => k === name)?.[1];
const currentUser = req => sessions.get(cookieValue(req, 'session') ?? '');

const layout = (title, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  :root{color-scheme:light dark;--bg:#f6f4ef;--fg:#1d1b16;--muted:#6b6658;--card:#fffdf8;--line:#ddd6c6;--accent:#8a5a1f}
  @media (prefers-color-scheme:dark){:root{--bg:#15140f;--fg:#ece7da;--muted:#a39c8a;--card:#1e1c16;--line:#36322a;--accent:#d9a35b}}
  body{margin:0;font:16px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--fg)}
  header{display:flex;justify-content:space-between;align-items:center;padding:1rem clamp(1rem,4vw,3rem);border-bottom:1px solid var(--line)}
  header a{color:inherit;text-decoration:none;font-weight:700}
  nav a{font-weight:400;margin-left:1rem;color:var(--muted)}
  main{max-width:56rem;margin:2rem auto;padding:0 1rem}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(12rem,1fr));gap:1rem}
  .card{background:var(--card);border:1px solid var(--line);border-radius:.75rem;padding:1rem}
  .card a{color:var(--accent)}
  form{display:grid;gap:.6rem;max-width:20rem}
  input,button{font:inherit;padding:.55rem .7rem;border-radius:.45rem;border:1px solid var(--line);background:var(--card);color:inherit}
  button{background:var(--accent);color:#fff;border:0;cursor:pointer}
  pre{background:var(--card);border:1px solid var(--line);border-radius:.5rem;padding:1rem;overflow:auto}
  .muted{color:var(--muted)}
</style>
</head>
<body>
<header><a href="https://${DOMAIN}/">x3 Shop</a><nav><a href="https://${DOMAIN}/account">My account</a></nav></header>
<main>${body}</main>
</body>
</html>`;

const TRUSTED_ORIGIN = new RegExp(`^https?://${RegExp.escape(CDN_HOST)}$`);

const app = createApp();

app.use((req, res, next) => host(req) === DOMAIN ? next() : send(res, 421, 'Misdirected request'));

app.all('/api/account', (req, res) => {
  const origin = req.get('Origin');
  res.set('Vary', 'Origin');

  if (origin && TRUSTED_ORIGIN.test(origin)) {
    res.set({'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true'});
  }

  if (req.method !== 'GET') return res.status(405).end();

  const user = currentUser(req);
  res.status(user ? 200 : 401).set('Cache-Control', 'no-store')
    .json(user ? {username: user, apiKey: users.get(user).apiKey} : {error: 'Unauthorized'});
});

app.get('/login', (req, res) => send(res, 200, layout('Log in', `<h1>Log in</h1>
<form method="post" action="/login">
  <label>Username <input id="username" name="username" autocomplete="username" required></label>
  <label>Password <input id="password" name="password" type="password" autocomplete="current-password" required></label>
  <button type="submit">Log in</button>
</form>
<p class="muted">Demo account: guest / guest</p>`)));

app.post('/login', express.urlencoded({extended: false, limit: '4kb'}), (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const user = users.get(username);

  if (!user || !crypto.timingSafeEqual(
    crypto.createHash('sha256').update(password).digest(),
    crypto.createHash('sha256').update(user.password).digest())) {
    return send(res, 401, layout('Log in', '<h1>Log in</h1><p>Invalid username or password.</p><p><a href="/login">Try again</a></p>'));
  }

  const token = crypto.randomBytes(24).toString('hex');
  if (sessions.size >= 10_000) {
    for (const [oldToken, owner] of sessions) {
      if (owner !== 'administrator') { sessions.delete(oldToken); break; }
    }
  }
  
  sessions.set(token, username);
  res.cookie('session', token, {path: '/', secure: true, httpOnly: true, sameSite: 'none'});
  res.redirect(302, '/account');
});

app.post('/logout', (req, res) => {
  sessions.delete(cookieValue(req, 'session') ?? '');
  res.clearCookie('session', {path: '/', secure: true, httpOnly: true, sameSite: 'none'});
  res.redirect(302, '/');
});

app.get('/account', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.redirect(302, '/login');
  send(res, 200, layout('My account', `<h1>My account</h1>
<p>Signed in as <b>${escapeHtml(user)}</b>.</p>
<p>Your API key:</p><pre id="key">loading…</pre>
<form method="post" action="/logout"><button type="submit">Log out</button></form>
<script>fetch('/api/account').then(r => r.json()).then(d => { key.textContent = d.apiKey; });</script>`));
});

app.get('/', (req, res) => {
  const cards = products.map(p => `<div class="card">
  <h3>${escapeHtml(p.name)}</h3>
  <p>$${p.price}</p>
  <a href="http://${CDN_HOST}/view/${p.id}" target="_blank">View photo</a>
</div>`).join('');
  send(res, 200, layout('x3 Shop', `<h1>x3 Shop</h1>
<p class="muted">Product photos are served from our CDN at ${CDN_HOST}.</p>
<div class="grid">${cards}</div>`));
});

app.use((req, res) => send(res, 404, layout('Not found', '<h1>Not found</h1>')));
app.use(handleError);

const {cert, key} = loadOrCreateCertificate();
const shopContext = tls.createSecureContext({cert, key});

https.createServer({
  cert, key,
  SNICallback: (servername, cb) => servername.toLowerCase() === DOMAIN
    ? cb(null, shopContext)
    : cb(new Error(`no certificate for ${servername}`)),
}, app).listen(443, '0.0.0.0', () => console.log(`[web] shop on https://${DOMAIN}/`));
