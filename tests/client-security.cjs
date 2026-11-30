const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { AxiosError } = require('axios');
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:3000' });
const original = {
  window: global.window,
  document: global.document,
  Event: global.Event,
  FormData: global.FormData,
  sessionStorage: global.sessionStorage,
};
Object.assign(global, {
  window: dom.window,
  document: dom.window.document,
  Event: dom.window.Event,
  FormData: dom.window.FormData,
  sessionStorage: dom.window.sessionStorage,
  IS_REACT_ACT_ENVIRONMENT: true,
});
require('tsx/cjs');
const { api, tokenKey } = require('../web/src/api.ts');
const React = require('react');
const { createRoot } = require('react-dom/client');
const { useSubmit } = require('../web/src/ui.tsx');
let root,
  checks = 0;
const check = (v, message) => {
  assert(v, message);
  checks++;
};
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
(async () => {
  try {
    let expired = 0;
    window.addEventListener('sessionexpired', () => expired++);
    let entered = deferred(),
      fail;
    api.defaults.adapter = (config) =>
      new Promise((_resolve, reject) => {
        fail = () =>
          reject(
            new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
              status: 401,
              statusText: 'Unauthorized',
              data: { message: 'expired' },
              headers: {},
              config,
            }),
          );
        entered.resolve(config);
      });
    sessionStorage.setItem(tokenKey, 'old-session');
    sessionStorage.setItem('intelliasset.user', '{"full_name":"New user"}');
    const oldRequest = api.get('/items').catch((e) => e);
    const sent = await entered.promise;
    check(sent.headers.Authorization === 'Bearer old-session', 'Request captures its own token');
    sessionStorage.setItem(tokenKey, 'new-session');
    fail();
    await oldRequest;
    check(
      sessionStorage.getItem(tokenKey) === 'new-session' && expired === 0,
      'Late 401 from old session cannot log out a newer session',
    );
    check(
      !!sessionStorage.getItem('intelliasset.user'),
      'Late old response does not erase current account',
    );
    entered = deferred();
    const currentRequest = api.get('/items').catch((e) => e);
    await entered.promise;
    fail();
    await currentRequest;
    check(
      sessionStorage.getItem(tokenKey) === null &&
        sessionStorage.getItem('intelliasset.user') === null,
      'Current-session 401 clears token and cached account',
    );
    check(expired === 1, 'Expiration is announced exactly once');
    sessionStorage.setItem(tokenKey, 'current-session');
    entered = deferred();
    const badLogin = api.post('/auth/login', { email: 'x', password: 'x' }).catch((e) => e);
    await entered.promise;
    fail();
    await badLogin;
    check(
      sessionStorage.getItem(tokenKey) === 'current-session' && expired === 1,
      'Bad login response does not erase an existing session',
    );
    let gate = deferred(),
      calls = 0,
      submitted;
    function Form() {
      const f = useSubmit();
      return React.createElement(
        'form',
        {
          onSubmit: (event) =>
            void f.submit(event, async (values) => {
              calls++;
              submitted = values;
              await gate.promise;
            }),
        },
        React.createElement('input', { name: 'name', defaultValue: 'Keep this value' }),
        React.createElement('button', { type: 'submit', disabled: f.busy }, 'Save'),
        React.createElement('p', { role: 'alert' }, f.error),
      );
    }
    root = createRoot(document.getElementById('root'));
    await React.act(async () => root.render(React.createElement(Form)));
    const form = document.querySelector('form');
    await React.act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    check(calls === 1, 'Same-tick duplicate submissions execute only once');
    check(submitted.name === 'Keep this value', 'Form values captured before controls disable');
    await React.act(async () => {
      gate.reject(Error('Simulated network failure'));
      await Promise.resolve();
    });
    check(
      document.querySelector('input').value === 'Keep this value',
      'Failed request preserves input',
    );
    check(
      document.querySelector('[role="alert"]').textContent.includes('Simulated network failure'),
      'Failure is visible',
    );
    check(document.querySelector('button').disabled === false, 'Failure unlocks form for retry');
    gate = deferred();
    await React.act(async () =>
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })),
    );
    check(calls === 2, 'Retry is allowed after failure');
    await React.act(async () => {
      gate.resolve();
      await Promise.resolve();
    });
    console.log(
      `PASS: ${checks} client/session/submission regression assertions. No network or provider requests.`,
    );
  } finally {
    if (root) await React.act(async () => root.unmount());
    dom.window.close();
    Object.assign(global, original);
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
