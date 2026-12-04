// Created: 2026-12-02 22:11:09
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const frontend = path.join(__dirname, '..', 'frontend');

function serviceWorker(fetchOverride) {
  const handlers = new Map();
  const stores = new Map();
  const caches = {
    keys: async () => [...stores.keys()], delete: async key => stores.delete(key),
    open: async key => {
      if (!stores.has(key)) stores.set(key, new Map());
      const store = stores.get(key);
      return { put: async (key, response) => store.set(key, response.clone()), match: async key => store.get(key)?.clone() };
    }
  };
  const fetch = fetchOverride || (async request => {
    const name = new URL(request.url || request).pathname;
    const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : name.endsWith('.png') ? 'image/png' : name.endsWith('.svg') ? 'image/svg+xml' : name.endsWith('.html') ? 'text/html' : 'application/manifest+json';
    return new Response(name.endsWith('.html') ? '<meta name="daily-app" content="shell-v1">' : name, { headers: { 'Content-Type': type } });
  });
  const context = vm.createContext({ self: { location: { origin: 'https://daily.test' },
    addEventListener: (name, handler) => handlers.set(name, handler), clients: { claim: async () => {} }, skipWaiting: () => {} },
    caches, fetch, URL, Request, Response });
  vm.runInContext(fs.readFileSync(path.join(frontend, 'sw.js'), 'utf8').replace('__BUILD_VERSION__', 'test'), context);
  const lifecycle = name => { let promise; handlers.get(name)({ waitUntil: value => { promise = value; } }); return promise; };
  const request = (url, method = 'GET') => {
    let promise;
    handlers.get('fetch')({ request: new Request(url, { method }), respondWith: value => { promise = value; } });
    return promise;
  };
  return { context, stores, lifecycle, request };
}

test('offline shell works and API, sign-in and external requests are never cached', async () => {
  const worker = serviceWorker();
  await worker.lifecycle('install');
  worker.context.fetch = async () => { throw new Error('Offline'); };
  assert.match(await (await worker.request('https://daily.test/')).text(), /daily-app/);
  assert.equal(worker.request('https://daily.test/api/sync'), undefined);
  assert.equal(worker.request('https://daily.test/api/sync', 'PUT'), undefined);
  assert.equal(worker.request('https://daily.test/signin-with-chatgpt'), undefined);
  assert.equal(worker.request('https://openrouter.ai/api/v1/chat/completions'), undefined);
  assert.equal([...worker.stores.values()][0].has('/api/sync'), false);
});

test('authentication HTML cannot replace the offline app shell', async () => {
  const worker = serviceWorker(async () => new Response('<h1>Sign in</h1>', { headers: { 'Content-Type': 'text/html' } }));
  await assert.rejects(worker.lifecycle('install'));
  assert.equal([...worker.stores.values()][0].has('/index.html'), false);
});

test('activation deletes only obsolete DAILY caches', async () => {
  const worker = serviceWorker();
  worker.stores.set('daily-shell-old', new Map()); worker.stores.set('other-app', new Map());
  await worker.lifecycle('install'); await worker.lifecycle('activate');
  assert.equal(worker.stores.has('daily-shell-old'), false);
  assert.equal(worker.stores.has('other-app'), true);
  assert.equal(worker.stores.has('daily-shell-test'), true);
});

test('manifest icons exist at their declared PNG dimensions', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(frontend, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.scope, '/');
  for (const icon of manifest.icons) {
    const data = fs.readFileSync(path.join(frontend, icon.src));
    const size = Number(icon.sizes.split('x')[0]);
    assert.equal(data.readUInt32BE(16), size); assert.equal(data.readUInt32BE(20), size);
  }
});
