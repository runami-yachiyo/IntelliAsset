/* Real PostgreSQL integration checks, isolated from the user's data in a temporary schema. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const schema = 'intelliasset_test_' + Date.now();
const admin = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});
const originalFetch = global.fetch;
let pool,
  server,
  base,
  checks = 0,
  aiPayload;
const check = (value, message) => {
  assert(value, message);
  checks++;
};
async function request(url, token, method = 'GET', body) {
  const r = await originalFetch(base + '/api/' + url, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, ...(await r.json()) };
}
(async () => {
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    process.env.DB_SCHEMA = schema;
    pool = require('../backend/db');
    await pool.query(await fs.readFile(path.join(__dirname, '../database/schema.sql'), 'utf8'));
    await require('../backend/migrate')();
    await require('../backend/migrate')();
    await pool.query(
      "INSERT INTO roles(role_name) VALUES('User');INSERT INTO categories(category_name) VALUES('Electronics'),('Books')",
    );
    require('tsx/cjs');
    const app = require('../backend/src/app.ts').default;
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
    for (const route of [
      'warranties',
      'maintenance',
      'audit',
      'ai/status',
      'dashboard/insights',
      'dashboard/reminders',
    ])
      check((await request(route)).status === 401, 'authentication ' + route);
    for (const name of ['alice', 'bob'])
      check(
        (
          await request('auth/register', null, 'POST', {
            username: name,
            email: name + '@example.test',
            full_name: name,
            password: 'Testing123!',
          })
        ).status === 201,
        'register ' + name,
      );
    check(
      (
        await request('auth/register', null, 'POST', {
          username: 'alice',
          email: 'alice@example.test',
          full_name: 'a',
          password: 'Testing123!',
        })
      ).status === 409,
      'duplicate registration',
    );
    const login = await request('auth/login', null, 'POST', {
      email: 'alice@example.test',
      password: 'Testing123!',
    });
    const a = login.token;
    const b = (
      await request('auth/login', null, 'POST', {
        email: 'bob@example.test',
        password: 'Testing123!',
      })
    ).token;
    check(!!a && !!b, 'real login');
    check(
      (
        await request('auth/login', null, 'POST', {
          email: 'alice@example.test',
          password: 'wrong',
        })
      ).status === 401,
      'bad password',
    );
    const expired = jwt.sign({ user_id: login.user.user_id }, process.env.JWT_SECRET, {
      expiresIn: -1,
    });
    check((await request('items', expired)).status === 401, 'expired token');
    const location = (await request('locations', a, 'POST', { location_name: 'Desk' })).data;
    const item = (
      await request('items', a, 'POST', {
        category_id: 1,
        location_id: location.location_id,
        name: 'Owned laptop',
        current_value: 1000,
        purchase_price: 2000,
        status: 'Attention',
      })
    ).data;
    check(!!item?.item_id, 'item create');
    check((await request('items/' + item.item_id, b)).status === 404, 'foreign item read');
    const d = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    const warranty = {
      item_id: item.item_id,
      provider: 'Test shop',
      start_date: d(-20),
      end_date: d(10),
    };
    check(
      (await request('warranties', b, 'POST', warranty)).status === 404,
      'foreign warranty create',
    );
    const w = (await request('warranties', a, 'POST', warranty)).data;
    check(!!w?.warranty_id, 'warranty create');
    check((await request('warranties', b)).data.length === 0, 'warranty list isolation');
    check(
      (await request('warranties/' + w.warranty_id, b, 'PUT', warranty)).status === 404,
      'foreign warranty update',
    );
    check(
      (await request('warranties/' + w.warranty_id, b, 'DELETE')).status === 404,
      'foreign warranty delete',
    );
    check(
      (await request('warranties', a, 'POST', { ...warranty, end_date: '2026-02-30' })).status ===
        400,
      'invalid calendar date',
    );
    check(
      (await request('warranties', a, 'POST', { ...warranty, end_date: d(-30) })).status === 400,
      'warranty date order',
    );
    const maintenance = {
      item_id: item.item_id,
      maintenance_date: d(-20),
      type: 'Cleaning',
      cost: 125,
      next_service_date: d(-5),
    };
    const m = (await request('maintenance', a, 'POST', maintenance)).data;
    check(!!m?.maintenance_id, 'maintenance create');
    check(
      (await request('maintenance', a, 'POST', { ...maintenance, cost: -1 })).status === 400,
      'negative cost',
    );
    check(
      (await request('maintenance', a, 'POST', { ...maintenance, next_service_date: d(-30) }))
        .status === 400,
      'service date order',
    );
    check(
      (await request('maintenance', b, 'POST', maintenance)).status === 404,
      'foreign service create',
    );
    for (const method of ['PUT', 'DELETE'])
      check(
        (
          await request(
            'maintenance/' + m.maintenance_id,
            b,
            method,
            method === 'PUT' ? maintenance : undefined,
          )
        ).status === 404,
        'foreign service ' + method,
      );
    const facts = (await request('dashboard/insights', a)).data;
    check(
      facts.total_items === 1 &&
        facts.total_value === 1000 &&
        facts.maintenance.overdue === 1 &&
        facts.warranty.expiring === 1 &&
        facts.maintenance.total_cost === 125,
      'dashboard actual totals',
    );
    check((await request('dashboard/reminders', a)).data.length === 2, 'care reminders');
    const newer = (
      await request('maintenance', a, 'POST', {
        ...maintenance,
        maintenance_date: d(-1),
        next_service_date: d(50),
        cost: 25,
      })
    ).data;
    check(
      (await request('dashboard/insights', a)).data.maintenance.overdue === 0,
      'old service reminder superseded',
    );
    check(
      (await request('dashboard/insights', b)).data.total_items === 0,
      'dashboard owner isolation',
    );
    check((await request('ai/status', a)).data.paused === true, 'online AI explicitly paused');
    check(
      (await request('ai', a, 'POST', { message: 'test', consent: true })).status === 503,
      'AI paused without provider request',
    );
    check(
      (await request('ai/insights', a)).data.total_items === 1,
      'local AI facts remain available',
    );
    check(
      (await request('items', a, 'POST', { name: 'No category' })).status === 400,
      'Zod rejects missing category',
    );
    check(
      (await request('items', a, 'POST', { category_id: 1, name: 'Bad price', current_value: -1 }))
        .status === 400,
      'Zod rejects negative value',
    );
    check(
      (
        await request('items', a, 'POST', {
          category_id: 1,
          name: 'Foreign location',
          location_id: location.location_id,
        })
      ).status === 201,
      'owned location reference accepted',
    );
    check(
      (
        await request('items', b, 'POST', {
          category_id: 1,
          name: 'Foreign location',
          location_id: location.location_id,
        })
      ).status === 400,
      'foreign location reference rejected',
    );
    check(
      (await request('locations/' + location.location_id, b, 'PUT', { location_name: 'Stolen' }))
        .status === 404,
      'foreign location update rejected',
    );
    check(
      (await request('locations/' + location.location_id, b, 'DELETE')).status === 404,
      'foreign location delete rejected',
    );
    check(
      (await request('locations', a, 'POST', { location_name: 'Desk' })).status === 409,
      'duplicate location rejected',
    );
    check(
      (
        await request('warranties/' + w.warranty_id, a, 'PUT', {
          ...warranty,
          provider: 'Updated shop',
        })
      ).status === 200,
      'warranty edit',
    );
    check(
      (await request('maintenance/' + newer.maintenance_id, a, 'DELETE')).status === 200,
      'maintenance delete',
    );
    check((await request('items/' + item.item_id, a, 'DELETE')).status === 200, 'item delete');
    check(
      (await request('warranties', a)).data.length === 0 &&
        (await request('maintenance', a)).data.length === 0,
      'cascade care removal',
    );
    const audit = (await request('audit', a)).data;
    check(
      audit.some(
        (r) =>
          r.action === 'DELETE' && r.entity_type === 'ITEMS' && r.record_name === 'Owned laptop',
      ),
      'audit survives deleted item',
    );
    check(
      audit.some((r) => r.action === 'LOGIN' && r.result === 'FAILED'),
      'failed login audit',
    );
    check(
      !(await request('audit', b)).data.some((r) => r.record_name === 'Owned laptop'),
      'audit owner isolation',
    );
    check((await request('auth/logout', a, 'POST')).status === 200, 'logout');
    check((await request('items', a)).status === 401, 'revoked token rejected');
    check((await request('items', b)).status === 200, 'other session remains valid');
    console.log(
      `PASS: ${checks} real PostgreSQL/API integration assertions. TypeScript/Zod/Prisma backend; online AI is paused, no provider requests made.`,
    );
  } finally {
    global.fetch = originalFetch;
    if (server) await new Promise((r) => server.close(r));
    if (server) await require('../backend/src/db.ts').db.$disconnect();
    if (pool) await pool.end();
    if (/^intelliasset_test_\d+$/.test(schema))
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
