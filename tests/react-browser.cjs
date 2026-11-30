// End-to-end tests use a disposable schema, never the user's existing accounts or inventory.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { once } = require('node:events');
const { Pool } = require('pg');
const { chromium } = require('playwright');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const schema = 'intelliasset_react_test_' + Date.now();
const admin = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});
let browser, server, pool, db;
let checks = 0;
const check = (v, message) => {
  assert(v, message);
  checks++;
};
(async () => {
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    process.env.DB_SCHEMA = schema;
    pool = require('../backend/db');
    await pool.query(await fs.readFile(path.join(__dirname, '../database/schema.sql'), 'utf8'));
    await require('../backend/migrate')();
    await pool.query(
      "INSERT INTO roles(role_name) VALUES('User');INSERT INTO categories(category_name) VALUES('Electronics'),('Books')",
    );
    require('tsx/cjs');
    const app = require('../backend/src/app.ts').default;
    db = require('../backend/src/db.ts').db;
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    async function api(route, body, token) {
      const r = await fetch(base + '/api/' + route, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await r.json();
      assert(r.ok, route + ':' + JSON.stringify(json));
      return json;
    }
    await api('auth/register', {
      username: 'react_demo',
      email: 'react@example.test',
      full_name: 'React Demo',
      password: 'TestBrowser123!',
    });
    browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.CHROME_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await context.addInitScript(() => localStorage.setItem('intelliasset.language', 'en'));
    const p = await context.newPage(),
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base + '/app/login');
    const authDir =
      process.env.BROWSER_OUTPUT || path.join(os.tmpdir(), 'IntelliAsset-tests', 'react');
    await fs.mkdir(authDir, { recursive: true });
    await p.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
    await p.screenshot({
      path: path.join(authDir, 'login-desktop.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await p.setViewportSize({ width: 360, height: 844 });
    check(
      await p.locator('html').evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      'Login card fits a 360px mobile viewport',
    );
    await p.screenshot({
      path: path.join(authDir, 'login-mobile.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await p.getByRole('link', { name: 'Create account', exact: true }).click();
    check(
      await p.getByLabel(/^Confirm password/).isVisible(),
      'Registration form remains accessible on mobile',
    );
    await p.screenshot({
      path: path.join(authDir, 'register-mobile.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await p.getByRole('link', { name: 'Sign in', exact: true }).click();
    await p.setViewportSize({ width: 1440, height: 1100 });
    await p.getByLabel(/^Email address/).fill('react@example.test');
    await p.getByLabel(/^Password/).fill('TestBrowser123!');
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await p.waitForURL('**/app/dashboard');
    await p.getByRole('heading', { name: /A little order/ }).waitFor();
    check(p.url().includes('/app/dashboard'), 'React login and dashboard');
    check(
      await p.evaluate(() => {
        const script = document.createElement('script');
        script.textContent = 'window.__cspProbe = 1';
        document.body.append(script);
        script.remove();
        return window.__cspProbe === undefined;
      }),
      'Browser CSP blocks injected inline scripts',
    );
    const nav = (name) =>
      p
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name, exact: true })
        .click();
    await nav('Locations');
    await p.getByRole('button', { name: /Add location/ }).click();
    check(
      await p
        .locator('dialog[open]')
        .evaluate((e) => getComputedStyle(e).animationName === 'popup-arrive'),
      'Dialog entrance motion remains compatible with the native modal',
    );
    await p.waitForFunction(() => {
      const dialog = document.querySelector('dialog[open]');
      if (!dialog) return false;
      const r = dialog.getBoundingClientRect();
      return (
        Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2 &&
        Math.abs(r.top + r.height / 2 - innerHeight / 2) < 2
      );
    });
    check(true, 'Data-entry dialog is centered horizontally and vertically');
    await p.getByLabel(/Location name/).fill('Desk');
    await p.getByLabel('Description', { exact: true }).fill('Study room');
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    await p.getByRole('heading', { name: 'Desk', exact: true }).waitFor();
    check(true, 'Create location through React form');
    await nav('Inventory');
    await p.getByRole('button', { name: /Add item/ }).click();
    await p.getByLabel(/Item name/).fill('Demo Laptop 16');
    await p.getByLabel('Brand', { exact: true }).fill('Demo');
    await p.getByLabel('Model', { exact: true }).fill('Original model 16');
    await p
      .getByRole('dialog')
      .getByLabel(/Category/)
      .selectOption({ label: 'Electronics' });
    await p.getByLabel('Location', { exact: true }).selectOption({ label: 'Desk' });
    await p.getByLabel('Purchase price', { exact: true }).fill('20000');
    await p.getByLabel('Current value', { exact: true }).fill('15000');
    const hostileNote = '<img src=x onerror="window.__xss = 1">';
    await p.getByLabel('Notes', { exact: true }).fill(hostileNote);
    let createRequests = 0;
    p.on('request', (request) => {
      if (request.url() === base + '/api/items' && request.method() === 'POST') createRequests++;
    });
    await p
      .getByRole('dialog')
      .locator('form')
      .evaluate((form) => {
        form.requestSubmit();
        form.requestSubmit();
      });
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    await p.getByRole('row').filter({ hasText: 'Demo Laptop 16' }).waitFor();
    check(true, 'Create item through React and Prisma');
    check(
      createRequests === 1 &&
        (await pool.query('SELECT count(*)::int AS n FROM items')).rows[0].n === 1,
      'Duplicate submit produces only one API write',
    );
    await p
      .getByRole('row')
      .filter({ hasText: 'Demo Laptop 16' })
      .getByRole('button', { name: 'Edit', exact: true })
      .click();
    await p.getByLabel('Purchase price', { exact: true }).fill('22000');
    await p.getByRole('button', { name: 'Update item', exact: true }).click();
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    const item = (await pool.query('SELECT * FROM items')).rows[0];
    check(
      item.model === 'Original model 16' && Number(item.current_value) === 15000,
      'Model and depreciated value preserved',
    );
    await p.getByRole('link', { name: 'Demo Laptop 16', exact: true }).click();
    await p.getByRole('heading', { name: 'Demo Laptop 16', exact: true }).waitFor();
    check(
      (await p.locator('main').innerText()).includes('Original model 16'),
      'Item detail uses owned item API',
    );
    check(
      (await p.locator('main').innerText()).includes(hostileNote),
      'User HTML remains literal text',
    );
    check(
      (await p.locator('main img').count()) === 0 &&
        (await p.evaluate(() => window.__xss === undefined)),
      'Stored XSS text cannot create an executable element',
    );
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    await nav('Warranty');
    await p.getByRole('button', { name: /Add record/ }).click();
    await p.getByLabel(/Item \*/).selectOption({ label: 'Demo Laptop 16' });
    await p.getByLabel('Provider', { exact: true }).fill('Demo shop');
    await p.getByLabel('Start date', { exact: true }).fill(day(-10));
    await p.getByLabel(/End date/).fill(day(10));
    await p.getByRole('button', { name: 'Save record', exact: true }).click();
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    await p.getByRole('row').filter({ hasText: 'Demo shop' }).waitFor();
    check(true, 'Warranty form creates record');
    await p
      .getByRole('row')
      .filter({ hasText: 'Demo shop' })
      .getByRole('button', { name: 'Edit', exact: true })
      .click();
    await p.getByLabel('Provider', { exact: true }).fill('Updated shop');
    await p.getByRole('button', { name: 'Save record', exact: true }).click();
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    await p.getByRole('row').filter({ hasText: 'Updated shop' }).waitFor();
    check(true, 'Warranty edit persists');
    await nav('Maintenance');
    await p.getByRole('button', { name: /Add record/ }).click();
    await p.getByLabel(/Item \*/).selectOption({ label: 'Demo Laptop 16' });
    await p.getByLabel(/Service date \*/).fill(day(0));
    await p.getByLabel(/Type/).fill('Cleaning');
    await p.getByLabel('Cost', { exact: true }).fill('250.50');
    await p.getByLabel('Next service date', { exact: true }).fill(day(-1));
    await p.getByRole('button', { name: 'Save record', exact: true }).click();
    await p.getByRole('alert').filter({ hasText: 'Next service date' }).waitFor();
    check(
      await p.getByRole('dialog').isVisible(),
      'Frontend Zod rejects invalid date order and preserves form',
    );
    check(
      (await pool.query('SELECT count(*)::int AS n FROM maintenance')).rows[0].n === 0,
      'Invalid form does not reach persistence',
    );
    await p.getByLabel('Next service date', { exact: true }).fill(day(7));
    await p.getByRole('button', { name: 'Save record', exact: true }).click();
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    await p.getByRole('row').filter({ hasText: 'Cleaning' }).waitFor();
    check(
      Number((await pool.query('SELECT cost FROM maintenance')).rows[0].cost) === 250.5,
      'Decimal maintenance cost preserved',
    );
    await nav('Overview');
    await p.getByRole('heading', { name: 'Care overview', exact: true }).waitFor();
    check(
      await p
        .locator('.category-fill')
        .first()
        .evaluate((e) => getComputedStyle(e).animationName === 'category-grow'),
      'Dashboard category bars animate after data loads',
    );
    await p.emulateMedia({ reducedMotion: 'reduce' });
    check(
      await p
        .locator('.hero')
        .evaluate((e) => getComputedStyle(e).animationName === 'content-arrive'),
      'Explicit Motion on overrides reduced-motion device settings',
    );
    await nav('Settings');
    await p.getByLabel('Animation preference', { exact: true }).selectOption('system');
    await nav('Overview');
    await p.getByRole('heading', { name: 'Care overview', exact: true }).waitFor();
    check(
      await p
        .locator('.hero, .metric, .category-fill')
        .evaluateAll(
          (elements) =>
            elements.length > 0 &&
            elements.every(
              (e) =>
                getComputedStyle(e).animationName === 'none' &&
                getComputedStyle(e).opacity === '1' &&
                e.getBoundingClientRect().width > 0,
            ),
        ),
      'Reduced-motion preference disables movement without hiding dashboard content',
    );
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await nav('Settings');
    await p.getByLabel('Animation preference', { exact: true }).selectOption('off');
    await nav('Overview');
    check(
      await p.locator('.hero').evaluate((e) => getComputedStyle(e).animationName === 'none'),
      'Motion off works without device reduced-motion',
    );
    await p.reload();
    await p.getByRole('heading', { name: 'Care overview', exact: true }).waitFor();
    check(
      (await p.locator('html').getAttribute('data-motion')) === 'off',
      'Motion preference survives reload',
    );
    await nav('Settings');
    await p.getByLabel('Animation preference', { exact: true }).selectOption('full');
    await nav('Overview');
    await p.getByRole('heading', { name: 'Care overview', exact: true }).waitFor();
    await p.getByRole('link', { name: /Demo Laptop 16 · Warranty/ }).waitFor();
    await p.getByRole('link', { name: /Demo Laptop 16 · Maintenance/ }).waitFor();
    check(true, 'Dashboard includes both care reminders');
    await p.getByRole('button', { name: 'Collection reminders', exact: true }).click();
    await p.locator('.notification-panel').getByRole('link').first().waitFor();
    check(
      (await p.locator('.notification-panel').getByRole('link').count()) === 2,
      'Notifications reflect real care data',
    );
    const audioBefore = await p
      .locator('audio')
      .first()
      .evaluate((e) => {
        e.dataset.testIdentity = 'persistent-audio';
        return e.dataset.testIdentity;
      });
    await nav('Settings');
    await p.getByRole('heading', { name: 'Activity history', exact: true }).waitFor();
    await p.getByRole('row').filter({ hasText: 'LOGIN' }).waitFor();
    check(
      (await p.locator('main').innerText()).includes('INSERT'),
      'Audit history visible after Prisma writes',
    );
    check(
      (await p.locator('audio').first().getAttribute('data-test-identity')) === audioBefore,
      'Audio element persists across React navigation',
    );
    await p.getByLabel('Music volume', { exact: true }).fill('37');
    check(
      await p
        .locator('audio')
        .first()
        .evaluate((e) => Math.abs(e.volume - 0.37) < 0.001),
      'Music volume controls real audio element',
    );
    await nav('Assistant');
    await p.getByRole('heading', { name: 'Collection facts', exact: true }).waitFor();
    await p.getByText('Online AI is paused.', { exact: true }).waitFor();
    check(
      await p.getByRole('button', { name: 'AI Analysis', exact: true }).isDisabled(),
      'Online AI remains explicitly paused',
    );
    await p.getByRole('button', { name: 'ไทย', exact: true }).click();
    await p.getByRole('heading', { name: 'ข้อเท็จจริงของรายการ', exact: true }).waitFor();
    check(
      (await p.locator('html').getAttribute('lang')) === 'th',
      'Thai/English state updates React text',
    );
    const dir = process.env.BROWSER_OUTPUT || path.join(os.tmpdir(), 'IntelliAsset-tests', 'react');
    await fs.mkdir(dir, { recursive: true });
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(dir, 'assistant-desktop.png'), fullPage: true });
    for (const width of [390, 360]) {
      await p.setViewportSize({ width, height: 844 });
      await p.waitForTimeout(300);
      check(
        await p.locator('html').evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
        'No horizontal overflow ' + width,
      );
      check(
        await p.locator('.sidebar').evaluate((e) => e.getBoundingClientRect().right <= 1),
        'Mobile sidebar hidden ' + width,
      );
    }
    await p.screenshot({ path: path.join(dir, 'assistant-mobile.png'), fullPage: true });
    await p.getByRole('button', { name: 'เปิดเมนู', exact: true }).click();
    await p
      .getByRole('navigation')
      .getByRole('link', { name: 'รายการของใช้', exact: true })
      .click();
    await p.getByRole('heading', { name: 'รายการของใช้', exact: true }).waitFor();
    await p.waitForTimeout(300);
    check(
      await p.locator('.sidebar').evaluate((e) => e.getBoundingClientRect().right <= 1),
      'Mobile navigation closes drawer',
    );
    await p.setViewportSize({ width: 1440, height: 1100 });
    await p.getByRole('button', { name: 'EN', exact: true }).click();
    await nav('Overview');
    await p.getByRole('heading', { name: 'Care overview', exact: true }).waitFor();
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(dir, 'dashboard-desktop.png'), fullPage: true });
    check(errors.length === 0, 'No browser page errors: ' + errors.join(';'));
    await p.getByLabel('Account menu', { exact: true }).click();
    await p.getByRole('button', { name: 'Sign out', exact: true }).click();
    await p.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
    check(
      !(await p.evaluate(() => sessionStorage.getItem('intelliasset.accessToken'))),
      'Logout clears session after server revocation',
    );
    console.log(
      `PASS: ${checks} React/TypeScript/Axios/Zod browser assertions with real PostgreSQL/Prisma. No AI provider requests.`,
    );
  } finally {
    await browser?.close();
    if (server) await new Promise((r) => server.close(r));
    await db?.$disconnect();
    if (pool) await pool.end();
    if (/^intelliasset_react_test_\d+$/.test(schema))
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
