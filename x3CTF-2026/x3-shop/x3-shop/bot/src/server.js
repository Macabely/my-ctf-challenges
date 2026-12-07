import fs from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import express from 'express';
import puppeteer from 'puppeteer-core';

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
const DOMAIN = (process.env.DOMAIN ?? 'x3.net').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? '';
const CHROME_PATH = process.env.PUPPETEER_EXECUTABLE_PATH ?? '/opt/google/chrome/chrome';
const SPKI_FILE = process.env.SPKI_FILE ?? '/certs/spki.txt';
const VISIT_TIME_MS = 15_000;

const app = express();
let visitInProgress = false;

app.use(express.json({limit: '8kb'}));
app.use(express.urlencoded({extended: false, limit: '8kb'}));

function submittedUrl(request) {
  const rawUrl = typeof request.body?.url === 'string' ? request.body.url : '';
  const url = new URL(rawUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are allowed.');
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host === DOMAIN || host.endsWith(`.${DOMAIN}`)) {
    throw new Error('Send me your own page, not ours.');
  }
  return url;
}

async function visit(url) {
  const args = ['--no-sandbox', '--disable-dev-shm-usage'];
  if (fs.existsSync(SPKI_FILE)) {
    args.push(`--ignore-certificate-errors-spki-list=${fs.readFileSync(SPKI_FILE, 'utf8').trim()}`);
  }
  const browser = await puppeteer.launch({executablePath: CHROME_PATH, headless: true, args});

  try {
    const cdp = await browser.target().createCDPSession();
    cdp.on('Fetch.requestPaused', ({requestId, request}) => {
      const safe = request.method === 'GET' || request.method === 'HEAD';
      cdp.send(safe ? 'Fetch.continueRequest' : 'Fetch.failRequest',
        safe ? {requestId} : {requestId, errorReason: 'BlockedByClient'}).catch(() => {});
    });
    await cdp.send('Fetch.enable', {patterns: [{urlPattern: 'http://*', requestStage: 'Request'}]});

    const page = await browser.newPage();

    await page.goto(`https://${DOMAIN}/login`, {waitUntil: 'domcontentloaded', timeout: 10_000});
    await page.type('#username', 'administrator');
    await page.type('#password', ADMIN_PASSWORD);
    await Promise.all([
      page.waitForNavigation({waitUntil: 'domcontentloaded', timeout: 10_000}),
      page.click('button[type=submit]'),
    ]);
    if (new URL(page.url()).pathname !== '/account') {
      throw new Error('Admin login failed.');
    }

    await page.goto(url.href, {waitUntil: 'domcontentloaded', timeout: 10_000}).catch(() => {});
    await delay(VISIT_TIME_MS);
  } finally {
    await browser.close().catch(() => {});
  }
}

app.get('/', (_request, response) => {
  response.type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>x3 Bot</title>
  </head>
  <body>
    <main>
      <h1>x3 bot</h1>
      <form method="post" action="/visit">
        <label for="url">URL to visit</label>
        <input id="url" name="url" type="url" required placeholder="https://example.com">
        <button type="submit">Send to bot</button>
      </form>
    </main>
  </body>
</html>`);
});

app.post('/visit', async (request, response) => {
  if (visitInProgress) {
    response.status(429).type('text').send('The bot is already visiting a URL.');
    return;
  }

  let url;
  try {
    url = submittedUrl(request);
  } catch (error) {
    response.status(400).type('text').send(error instanceof Error ? error.message : 'Invalid URL.');
    return;
  }

  visitInProgress = true;
  try {
    console.log(`[bot] visiting ${url.href}`);
    await visit(url);
    console.log('[bot] visit finished');
    response.type('text').send(`The bot visited the URL for ${VISIT_TIME_MS / 1000} seconds.`);
  } catch (error) {
    console.error('[bot] visit failed', error);
    response.status(500).type('text').send('The bot could not complete the visit.');
  } finally {
    visitInProgress = false;
  }
});

if (!ADMIN_PASSWORD) {
  console.error('[bot] ADMIN_PASSWORD is required');
  process.exit(1);
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[bot] listening on port ${PORT}`);
  console.log(`[bot] shop: https://${DOMAIN}/`);
});
