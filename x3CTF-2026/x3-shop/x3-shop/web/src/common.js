import express from 'express';

export const DOMAIN = (process.env.DOMAIN ?? 'x3.net').toLowerCase();
export const CDN_HOST = `cdn.${DOMAIN}`;

export const products = [
  {id: 1, name: 'Brass Hinge Set', price: '14.99', color: '#b5893a'},
  {id: 2, name: 'Walnut Drawer Pull', price: '6.50', color: '#6b4a2f'},
  {id: 3, name: 'Cast Iron Bracket', price: '22.00', color: '#3d3f44'},
  {id: 4, name: 'Linen Dust Sheet', price: '18.75', color: '#c9bfa8'},
];

export const escapeHtml = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export const host = req => (req.headers.host ?? '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');

export function send(res, status, body, headers = {}) {
  res.status(status).set({
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "frame-ancestors 'none'",
    ...headers,
  }).send(body);
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.set('case sensitive routing', true);
  app.set('strict routing', true);
  return app;
}

export function handleError(error, req, res, next) {
  if (!error.status || error.status >= 500) console.error(error);
  if (res.headersSent) return next(error);
  send(res, error.status ?? 500, 'error', {'Content-Type': 'text/plain'});
}
