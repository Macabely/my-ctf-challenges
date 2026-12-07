import {setTimeout as delay} from 'node:timers/promises';
import express from 'express';
import puppeteer from 'puppeteer-core';

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
const CHALLENGE_URL = new URL(
  process.env.CHALLENGE_URL
    || (process.env.RENDERER_ENDPOINT && `https://${process.env.RENDERER_ENDPOINT}/`)
    || 'http://challenge/',
);
const FLAG = process.env.FLAG ?? 'x3c{local_test_flag}';
const CHROME_PATH = process.env.PUPPETEER_EXECUTABLE_PATH ?? '/opt/google/chrome/chrome';
const VISIT_TIME_MS = 10_000;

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
  return url;
}

async function visit(url) {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--js-flags=--jitless --no-expose-wasm',
    ],
  });

  try {
    const context = await browser.createBrowserContext();
    try {
      await context.setCookie({
        name: 'flag',
        value: FLAG,
        url: CHALLENGE_URL.href,
        path: '/',
        httpOnly: false,
        secure: CHALLENGE_URL.protocol === 'https:',
        sameSite: 'Lax',
      });

      const flagCookieInstalled = (await context.cookies()).some(cookie =>
        cookie.name === 'flag' && cookie.domain === CHALLENGE_URL.hostname,
      );
      if (!flagCookieInstalled) {
        throw new Error('The flag cookie could not be installed.');
      }

      const page = await context.newPage();
      await page.goto(url.href, {
        waitUntil: 'domcontentloaded',
        timeout: 10_000,
      }).catch(() => {});
      await delay(VISIT_TIME_MS);
    } finally {
      await context.close().catch(() => {});
    }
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
    response.type('text').send('The bot visited the URL for 10 seconds.');
  } catch (error) {
    console.error('[bot] visit failed', error);
    response.status(500).type('text').send('The bot could not complete the visit.');
  } finally {
    visitInProgress = false;
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[bot] listening on port ${PORT}`);
  console.log(`[bot] challenge origin: ${CHALLENGE_URL.origin}`);
});

