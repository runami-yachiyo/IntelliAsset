const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('../backend/app');
const pool = require('../backend/db');
let server, base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('all private resources require authentication before database access', async () => {
  for (const resource of [
    'items',
    'items/1',
    'categories',
    'locations',
    'dashboard/stats',
    'auth/me',
    'protected',
  ]) {
    const response = await fetch(`${base}/api/${resource}`);
    assert.equal(response.status, 401, resource);
    assert.equal((await response.json()).success, false);
  }
});
test('the React application, compiled assets and active media are served', async () => {
  const page = await fetch(`${base}/app/login`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /id="root"/);
  const assets = [...html.matchAll(/(?:src|href)="(\/app\/assets\/[^\"]+)"/g)].map(
    (match) => match[1],
  );
  assert(
    assets.some((url) => url.endsWith('.js')),
    'React bundle',
  );
  assert(
    assets.some((url) => url.endsWith('.css')),
    'Tailwind stylesheet',
  );
  for (const asset of assets) {
    const response = await fetch(base + asset);
    assert.equal(response.status, 200, asset);
    await response.arrayBuffer();
  }
  for (const resource of [
    'frontend/login.html',
    'frontend/workspace.html',
    'assets/audio/click.wav',
    'assets/audio/just-a-dream.mp3',
    'assets/fonts/THSarabunNew.ttf',
    'assets/fonts/THSarabunNew%20Bold.ttf',
  ]) {
    const response = await fetch(`${base}/${resource}`);
    assert.equal(response.status, 200, resource);
    await response.arrayBuffer();
  }
});
test('private files and unknown endpoints are not served', async () => {
  for (const resource of [
    '.env',
    'backend/config.js',
    'node_modules/pg/package.json',
    'api/not-a-route',
    'legacy/frontend/inventory.html',
    'js/core/config.js',
    'css/style.css',
  ]) {
    assert.equal((await fetch(`${base}/${resource}`)).status, 404, resource);
  }
});
test('invalid JSON has a safe error response', async () => {
  const response = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { success: false, message: 'Invalid JSON body' });
});
