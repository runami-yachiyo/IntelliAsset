const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { once } = require('node:events');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const { gzipSync } = require('node:zlib');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const schema = 'intelliasset_security_' + Date.now();
const admin = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});
let pool,
  db,
  server,
  limiterServer,
  base,
  checks = 0;
const check = (v, message) => {
  assert(v, message);
  checks++;
};
async function request(route, token, method = 'GET', body, headers = {}) {
  const r = await fetch(base + route, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: r.status, headers: r.headers, json: data, text };
}
(async () => {
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    process.env.DB_SCHEMA = schema;
    pool = require('../backend/db');
    await pool.query(await fs.readFile(path.join(__dirname, '../database/schema.sql'), 'utf8'));
    await require('../backend/migrate')();
    await pool.query(
      "INSERT INTO roles(role_name) VALUES('User');INSERT INTO categories(category_name) VALUES('Electronics')",
    );
    require('tsx/cjs');
    const app = require('../backend/src/app.ts').default;
    db = require('../backend/src/db.ts').db;
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
    const accounts = [];
    for (const name of ['alice', 'bob']) {
      const signup = await request('/api/auth/register', null, 'POST', {
        username: name,
        email: name + '@example.test',
        full_name: name,
        password: 'Security123!',
        role_id: 999,
        user_id: 999,
      });
      check(
        signup.status === 201 && signup.json.data.role_id === 1,
        'Mass assignment cannot select admin role/user ID',
      );
      const login = await request('/api/auth/login', null, 'POST', {
        email: name + '@example.test',
        password: 'Security123!',
      });
      check(
        login.status === 200 && !JSON.stringify(login.json).includes('password_hash'),
        'No password hash in login response',
      );
      accounts.push(login.json);
    }
    const [a, b] = accounts,
      uid = a.user.user_id;
    for (const [label, token] of [
      ['missing exp', jwt.sign({ user_id: uid }, process.env.JWT_SECRET)],
      [
        'missing iat',
        jwt.sign(
          { user_id: uid, exp: Math.floor(Date.now() / 1000) + 1000 },
          process.env.JWT_SECRET,
          { noTimestamp: true },
        ),
      ],
      [
        'overlong lifetime',
        jwt.sign({ user_id: uid }, process.env.JWT_SECRET, { expiresIn: '3h' }),
      ],
      [
        'wrong algorithm',
        jwt.sign({ user_id: uid }, process.env.JWT_SECRET, { algorithm: 'HS384', expiresIn: '1h' }),
      ],
      [
        'wrong signature',
        jwt.sign({ user_id: uid }, 'different-test-secret-that-is-not-valid', { expiresIn: '1h' }),
      ],
      ['invalid owner', jwt.sign({ user_id: '1' }, process.env.JWT_SECRET, { expiresIn: '1h' })],
      [
        'future issue date',
        jwt.sign(
          { user_id: uid, iat: Math.floor(Date.now() / 1000) + 120 },
          process.env.JWT_SECRET,
          { expiresIn: '1h' },
        ),
      ],
    ])
      check((await request('/api/items', token)).status === 401, 'Reject ' + label);
    const tokenClaims = jwt.decode(a.token);
    check(
      tokenClaims.exp - tokenClaims.iat === 7200,
      'Issued session has bounded two-hour lifetime',
    );
    const headers = (await request('/app/dashboard')).headers;
    check(headers.get('x-frame-options') === 'DENY', 'Anti-framing header');
    check(
      headers.get('content-security-policy').includes("script-src 'self'") &&
        !headers.get('content-security-policy').includes('unsafe-eval'),
      'CSP restricts executable script',
    );
    check(
      headers.get('content-security-policy').includes("frame-ancestors 'none'") &&
        headers.get('content-security-policy').includes("object-src 'none'"),
      'CSP blocks embedding and object plugins',
    );
    check(
      headers.get('permissions-policy').includes('microphone=()'),
      'Unneeded browser permissions disabled',
    );
    const sameOrigin = await request('/api/items', a.token, 'GET', null, { Origin: base });
    check(
      sameOrigin.status === 200 && sameOrigin.headers.get('access-control-allow-origin') === base,
      'Local same-origin requests allowed without wildcard',
    );
    check(
      sameOrigin.headers.get('cache-control') === 'no-store',
      'Private responses are not cached',
    );
    for (const origin of [
      'https://attacker.example',
      'null',
      'http://localhost.attacker.example:' + server.address().port,
    ])
      check(
        (await request('/api/items', a.token, 'GET', null, { Origin: origin })).status === 403,
        'Untrusted origin rejected',
      );
    const preflight = await request('/api/items', null, 'OPTIONS', null, {
      Origin: base,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    });
    check(
      preflight.status === 204 && preflight.headers.get('access-control-allow-origin') === base,
      'Allowed preflight remains usable',
    );
    const oversized = await request('/api/auth/login', null, 'POST', {
      email: 'x'.repeat(70000),
      password: 'x',
    });
    check(
      oversized.status === 413 && !oversized.text.includes('stack'),
      'Large payload rejected safely',
    );
    const compressed = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
      body: gzipSync(Buffer.from('{}')),
    });
    check(compressed.status === 415, 'Compressed payload rejected before decompression');
    await compressed.arrayBuffer();
    for (const values of [
      { category_id: true, name: 'bad' },
      { category_id: [1], name: 'bad' },
      { category_id: 1, name: 'bad', current_value: true },
      { category_id: 1, name: 'bad', current_value: [] },
      { category_id: 1, name: 'bad', current_value: '1e3' },
      { category_id: 1, name: 'bad', purchase_date: '2026-02-30' },
    ])
      check(
        (await request('/api/items', a.token, 'POST', values)).status === 400,
        'Zod rejects coercion/calendar trap',
      );
    const ownLocation = (
      await request('/api/locations', a.token, 'POST', { location_name: 'Desk' })
    ).json.data;
    const foreignLocation = (
      await request('/api/locations', b.token, 'POST', { location_name: 'Bob desk' })
    ).json.data;
    const item = (
      await request('/api/items', a.token, 'POST', {
        category_id: 1,
        location_id: ownLocation.location_id,
        name: 'Owned asset',
        current_value: '100.25',
        user_id: b.user.user_id,
      })
    ).json.data;
    check(
      item.user_id === uid && Number(item.current_value) === 100.25,
      'Owner assigned by server and decimal money retained',
    );
    check(
      (
        await request('/api/items/' + item.item_id, b.token, 'PUT', {
          category_id: 1,
          name: 'Hijack',
        })
      ).status === 404,
      'Cross-account item update rejected',
    );
    check(
      (await request('/api/items/' + item.item_id, b.token, 'DELETE')).status === 404,
      'Cross-account item delete rejected',
    );
    check(
      (
        await request('/api/items/' + item.item_id, a.token, 'PUT', {
          category_id: 1,
          name: 'Owned',
          location_id: foreignLocation.location_id,
        })
      ).status === 400,
      'Foreign location cannot be attached',
    );
    const foreignItem = (
      await request('/api/items', b.token, 'POST', { category_id: 1, name: 'Bob asset' })
    ).json.data;
    const warranty = (
      await request('/api/warranties', a.token, 'POST', {
        item_id: item.item_id,
        end_date: '2030-01-01',
      })
    ).json.data;
    check(
      (
        await request('/api/warranties/' + warranty.warranty_id, a.token, 'PUT', {
          item_id: foreignItem.item_id,
          end_date: '2030-01-01',
        })
      ).status === 404,
      'Owned warranty cannot be reassigned to a foreign item',
    );
    check(
      (await request('/api/items/1%20OR%201=1', a.token)).status === 400,
      'SQL-like path rejected as ID',
    );
    const injection = "x' OR '1'='1";
    const literal = await request('/api/locations', a.token, 'POST', { location_name: injection });
    check(
      literal.status === 201 && literal.json.data.location_name === injection,
      'SQL-like text is stored as data',
    );
    const malformed = await request('/frontend/workspace.html?page=http%3A%2F%2F%5B');
    check(
      malformed.status === 302 && malformed.headers.get('location') === '/app/dashboard',
      'Malformed legacy URL has safe fallback',
    );
    const redirect = await request(
      '/frontend/workspace.html?page=' + encodeURIComponent('inventory.html?category=Electronics'),
    );
    check(
      redirect.headers.get('location') === '/app/inventory?category=Electronics',
      'Legacy filter retained',
    );
    check(
      (await request('/frontend/workspace.html?page=https://attacker.example')).headers.get(
        'location',
      ) === '/app/dashboard',
      'Legacy redirect cannot leave application',
    );
    check(
      (await request('/api/auth/logout', a.token, 'POST')).status === 200,
      'Server logout succeeds',
    );
    check((await request('/api/items', a.token)).status === 401, 'Revoked token rejected');
    check(
      (await request('/api/items', b.token)).status === 200,
      'Revocation does not affect another user',
    );
    let pairLimited;
    for (let i = 0; i < 21; i++) {
      const r = await request('/api/auth/login', null, 'POST', {
        email: 'pair@example.test',
        password: null,
      });
      if (r.status === 429) {
        pairLimited = r;
        break;
      }
      assert.equal(r.status, 400);
    }
    check(pairLimited?.status === 429, 'Repeated login attempts to one account are throttled');
    // Rotate emails and spoof forwarded IPs; per-IP throttling must still apply before bcrypt.
    let limited;
    for (let i = 0; i < 62; i++) {
      const r = await request(
        '/api/auth/login',
        null,
        'POST',
        { email: 'rotate' + i + '@example.test', password: null },
        { 'X-Forwarded-For': '203.0.113.' + (i + 1) },
      );
      if (r.status === 429) {
        limited = r;
        break;
      }
      assert.equal(r.status, 400);
    }
    check(
      limited?.status === 429 && Number(limited.headers.get('retry-after')) > 0,
      'Changing email/forwarded IP cannot bypass login IP limit',
    );
    let registrationLimited;
    for (let i = 0; i < 12; i++) {
      const r = await request('/api/auth/register', null, 'POST', {});
      if (r.status === 429) {
        registrationLimited = r;
        break;
      }
      assert.equal(r.status, 400);
    }
    check(
      registrationLimited?.status === 429,
      'Registration attempts are bounded before password hashing',
    );
    const express = require('express');
    const mini = express();
    const { createRateLimiter } = require('../backend/src/security.ts');
    const { errorHandler } = require('../backend/src/http.ts');
    mini.use(createRateLimiter({ max: 2, windowMs: 60000 }));
    mini.get('/', (_q, r) => r.json({ success: true }));
    mini.use(errorHandler);
    limiterServer = mini.listen(0, '127.0.0.1');
    await once(limiterServer, 'listening');
    const url = 'http://127.0.0.1:' + limiterServer.address().port;
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      const r = await fetch(url);
      statuses.push(r.status);
      await r.arrayBuffer();
    }
    check(statuses.join(',') === '200,200,429', 'General request limiter enforces cap');
    console.log(
      `PASS: ${checks} security/API assertions in disposable PostgreSQL schema. No provider calls.`,
    );
  } finally {
    if (limiterServer) await new Promise((r) => limiterServer.close(r));
    if (server) await new Promise((r) => server.close(r));
    await db?.$disconnect();
    if (pool) await pool.end();
    if (/^intelliasset_security_\d+$/.test(schema))
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
