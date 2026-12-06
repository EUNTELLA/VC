// Created: 2026-12-02 20:19:19
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createWorker, validRecord } from '../backend/worker.mjs';
const require = createRequire(import.meta.url);
const DailySync = require('../frontend/sync.js');
const KEY = 'pbl_timetracker_day_2026-12-02';
const value = notes => ({ motto: '', notes });

function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../backend/migrations/0000_daily_records.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../backend/migrations/0002_google_auth.sql', import.meta.url), 'utf8'));
  const prepare = sql => {
    const statement = db.prepare(sql);
    return { bind: (...args) => ({ all: async () => ({ results: statement.all(...args) }), first: async () => statement.get(...args) || null }) };
  };
  return { prepare, batch: async statements => {
    db.exec('BEGIN');
    try { const results = []; for (const statement of statements) results.push(await statement.all()); db.exec('COMMIT'); return results; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  } };
}

function storage() {
  const data = new Map();
  return { get length() { return data.size; }, key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

test('direct Google sign-in creates an isolated session and revokes it on logout', async () => {
  const DB = database();
  const env = { DB, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-client-secret' };
  let providerCalls = 0;
  const worker = createWorker({}, async (url, options) => {
    providerCalls++;
    if (url === 'https://oauth2.googleapis.com/token') {
      assert.equal(options.body.get('client_secret'), env.GOOGLE_CLIENT_SECRET);
      assert.equal(options.body.get('redirect_uri'), 'https://daily.test/auth/google/callback');
      assert.match(options.body.get('code_verifier'), /^[a-f0-9]{64}$/);
      return Response.json({ access_token: 'test-google-token' });
    }
    assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo');
    assert.equal(options.headers.Authorization, 'Bearer test-google-token');
    return Response.json({ sub: 'google-user', email: 'user@example.test', email_verified: true });
  });
  const request = (path, init) => worker.fetch(new Request(`https://daily.test${path}`, init), env);
  assert.deepEqual(await (await request('/api/auth/options')).json(), { googleSignIn: true, kakaoTravel: false });
  const start = await request('/auth/google/start?view=chat');
  assert.equal(start.status, 303);
  const destination = new URL(start.headers.get('location'));
  assert.equal(destination.origin, 'https://accounts.google.com');
  assert.equal(destination.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(destination.searchParams.get('scope'), 'openid email');
  assert.equal(destination.searchParams.has('client_secret'), false);
  const flowCookie = start.headers.get('set-cookie');
  assert.match(flowCookie, /HttpOnly; Secure; SameSite=Lax/);
  const state = destination.searchParams.get('state');
  const path = `/auth/google/callback?code=test-code&state=${state}`;
  assert.match((await request(path)).headers.get('location'), /google-expired/);
  assert.equal(providerCalls, 0);
  const finish = await request(path, { headers: { Cookie: flowCookie.split(';')[0] } });
  assert.equal(finish.headers.get('location'), '/?view=chat&auth=google-signed-in');
  const session = finish.headers.getSetCookie().find(value => value.startsWith('__Host-daily-google-session=')).split(';')[0];
  assert.match((await request(path, { headers: { Cookie: flowCookie.split(';')[0] } })).headers.get('location'), /google-expired/);
  assert.equal(providerCalls, 2);
  const me = await request('/api/me', { headers: { Cookie: session, 'oai-authenticated-user-id': 'other' } });
  assert.equal((await me.json()).userId, 'google:google-user');
  assert.equal((await request('/auth/google/logout', { method: 'POST', headers: { Cookie: session, Origin: 'https://daily.test' } })).status, 303);
  assert.equal((await request('/api/me', { headers: { Cookie: session } })).status, 401);
});

test('explicit Google linking keeps the old record owner and rejects taking an assigned Google account', async () => {
  const DB = database();
  const env = { DB, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-client-secret' };
  const worker = createWorker({}, async url => url.endsWith('/token') ? Response.json({ access_token: 'access' })
    : Response.json({ sub: 'linked-google', email: 'same@example.test', email_verified: true }));
  const request = (path, init) => worker.fetch(new Request(`https://daily.test${path}`, init), env);
  async function link(owner, callbackOwner = owner) {
    const start = await request('/auth/google/link', { method: 'POST', headers: { Origin: 'https://daily.test', 'oai-authenticated-user-id': owner } });
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    return request(`/auth/google/callback?code=test&state=${state}`, { headers: {
      Cookie: start.headers.get('set-cookie').split(';')[0], 'oai-authenticated-user-id': callbackOwner
    } });
  }
  assert.equal((await request('/auth/google/link', { method: 'POST', headers: { Origin: 'https://daily.test' } })).status, 403);
  assert.match((await link('alice', 'bob')).headers.get('location'), /google-expired/);
  const finish = await link('alice');
  assert.match(finish.headers.get('location'), /google-linked/);
  const session = finish.headers.getSetCookie().find(value => value.startsWith('__Host-daily-google-session=')).split(';')[0];
  const me = await request('/api/me', { headers: { Cookie: session } });
  assert.deepEqual(await me.json(), { userId: 'alice', displayName: 'same@example.test', authProvider: 'google', siteAiAvailable: false });
  assert.match((await link('bob')).headers.get('location'), /google-link-conflict/);
});

test('site AI accepts signed-in requests beyond the former daily limits', async () => {
  const calls = [];
  const env = { OPENROUTER_API_KEY: 'test-secret' };
  const worker = createWorker({}, async (url, options) => {
    if (options.redirect === 'error') throw new TypeError('Redirect mode unsupported by this Worker');
    calls.push({ url, options });
    return Response.json({ choices: [{ message: { content: '{"entries":[]}' } }], provider: 'mock' });
  });
  const send = (owner, origin = 'https://daily.test') => worker.fetch(new Request('https://daily.test/api/ai', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...(owner ? { 'oai-authenticated-user-id': owner } : {}) },
    body: JSON.stringify({ systemPrompt: 'Extract activities', text: '9시부터 공부', model: 'ignore-this-client-model' })
  }), env);
  assert.equal((await send(null)).status, 401);
  assert.equal((await send('alice', 'https://other.test')).status, 403);
  assert.equal(calls.length, 0);
  const account = await worker.fetch(new Request('https://daily.test/api/me', { headers: { 'oai-authenticated-user-id': 'alice' } }), env);
  assert.deepEqual(await account.json(), { userId: 'alice', displayName: '로그인 계정', siteAiAvailable: true });
  const first = await Promise.all(Array.from({ length: 12 }, () => send('alice')));
  assert.ok(first.every(response => response.ok));
  assert.deepEqual(await first[0].json(), { choices: [{ message: { content: '{"entries":[]}' } }] });
  const second = await Promise.all(Array.from({ length: 95 }, (_, i) => send(`user-${i}`)));
  assert.ok(second.every(response => response.ok));
  assert.equal(calls.length, 107);
  assert.ok(calls.every(call => call.url === 'https://openrouter.ai/api/v1/chat/completions'
    && call.options.redirect === 'manual'
    && call.options.headers.Authorization === 'Bearer test-secret'
    && JSON.parse(call.options.body).model === 'openai/gpt-4o-mini'));
});

test('site AI distinguishes upstream key and credit errors from a site login failure', async () => {
  for (const [upstream, status, message] of [[401, 502, /API 키를 거부/], [402, 402, /크레딧/], [429, 429, /요청이 몰렸/], [302, 502, /302/]]) {
    const worker = createWorker({}, async () => new Response('upstream-secret-details', { status: upstream }));
    const response = await worker.fetch(new Request('https://daily.test/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://daily.test', 'oai-authenticated-user-id': 'alice' },
      body: JSON.stringify({ systemPrompt: 'Extract activities', text: 'Test entry' })
    }), { OPENROUTER_API_KEY: 'test-secret' });
    assert.equal(response.status, status);
    const { error } = await response.json();
    assert.match(error, message);
    assert.doesNotMatch(error, /upstream-secret-details/);
  }
});

function setup() {
  const DB = database();
  const worker = createWorker({ '/index.html': { body: '<h1>DAILY</h1>', type: 'text/html' } });
  const fetchFor = owner => (path, options = {}) => worker.fetch(new Request(`https://daily.test${path}`, {
    ...options, headers: { ...options.headers, ...(owner ? { 'oai-authenticated-user-id': owner } : {}) }
  }), { DB });
  const makeClient = (store = storage(), fetchImpl = fetchFor('alice')) => {
    const statuses = [];
    const client = new DailySync({ storage: store, isRecordKey: key => /^pbl_timetracker_(day|entries|goals)_\d{4}-\d{2}-\d{2}$/.test(key) || key === 'pbl_timetracker_templates' || key === 'pbl_timetracker_categories',
      fetchImpl, onStatus: status => statuses.push(status), schedule: () => 1 });
    return { client, store, statuses };
  };
  return { worker, DB, fetchFor, makeClient };
}

test('worker rejects unauthenticated, cross-origin and settings writes', async () => {
  const app = setup();
  assert.equal((await app.fetchFor(null)('/api/sync')).status, 401);
  const options = { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes: [{ key: 'pbl_timetracker_settings', value: { apiKey: 'secret' }, baseRevision: 0 }] }) };
  assert.equal((await app.fetchFor('alice')('/api/sync', options)).status, 400);
  options.headers.Origin = 'https://other.test';
  assert.equal((await app.fetchFor('alice')('/api/sync', options)).status, 403);
  assert.equal((await app.fetchFor(null)('/.env')).status, 404);
  assert.equal((await app.fetchFor(null)('/')).status, 200);
});

test('local migration syncs to another device, while other accounts remain isolated', async () => {
  const app = setup();
  const a = app.makeClient();
  a.store.setItem(KEY, JSON.stringify(value('Original')));
  await a.client.sync();
  assert.equal(a.statuses.at(-1).state, 'ready');
  const b = app.makeClient(); await b.client.sync();
  assert.deepEqual(JSON.parse(b.store.getItem(KEY)), value('Original'));
  const other = await (await app.fetchFor('bob')('/api/sync')).json();
  assert.equal(other.records.length, 0);
  a.client.fetch = app.fetchFor('bob'); await a.client.sync();
  assert.equal(a.statuses.at(-1).state, 'error');
  assert.equal(JSON.parse(a.store.getItem(KEY)).notes, 'Original');
});

test('simultaneous edits require a choice and preserve the losing version', async () => {
  const app = setup(); const a = app.makeClient(); const b = app.makeClient();
  a.store.setItem(KEY, JSON.stringify(value('Original'))); await a.client.sync(); await b.client.sync();
  a.store.setItem(KEY, JSON.stringify(value('Device A'))); a.client.track(KEY); await a.client.sync();
  b.store.setItem(KEY, JSON.stringify(value('Device B'))); b.client.track(KEY); await b.client.sync();
  assert.equal(b.statuses.at(-1).state, 'conflict');
  assert.equal(JSON.parse(b.store.getItem(KEY)).notes, 'Device B');
  await b.client.resolve(false);
  await a.client.sync();
  assert.equal(JSON.parse(a.store.getItem(KEY)).notes, 'Device B');
  const backup = JSON.parse(b.store.getItem('pbl_timetracker_sync_recovery'));
  assert.equal(backup.data[KEY].notes, 'Device A');
});

test('deletions propagate as tombstones and offline edits are not silently discarded', async () => {
  const app = setup(); const a = app.makeClient(); const b = app.makeClient();
  a.store.setItem(KEY, JSON.stringify(value('Original'))); await a.client.sync(); await b.client.sync();
  a.store.removeItem(KEY); a.client.track(KEY); await a.client.sync();
  b.store.setItem(KEY, JSON.stringify(value('Offline edit'))); b.client.track(KEY); await b.client.sync();
  assert.equal(b.statuses.at(-1).state, 'conflict');
  await b.client.resolve(true);
  assert.equal(b.store.getItem(KEY), null);
  assert.equal(JSON.parse(b.store.getItem('pbl_timetracker_sync_recovery')).data[KEY].notes, 'Offline edit');
  const cloud = await (await app.fetchFor('alice')('/api/sync')).json();
  assert.equal(cloud.records[0].value, null);
  assert.equal(cloud.records[0].revision, 2);
});

test('typing during an upload stays pending and is sent on the next sync', async () => {
  const app = setup(); const a = app.makeClient();
  a.store.setItem(KEY, JSON.stringify(value('First'))); await a.client.sync();
  a.store.setItem(KEY, JSON.stringify(value('Second'))); a.client.track(KEY);
  let changed = false;
  a.client.fetch = async (path, options) => {
    if (options.method === 'PUT' && !changed) { changed = true; a.store.setItem(KEY, JSON.stringify(value('Third'))); a.client.track(KEY); }
    return app.fetchFor('alice')(path, options);
  };
  await a.client.sync();
  assert.equal(a.client.pending.has(KEY), true);
  await a.client.sync();
  assert.equal(a.client.pending.has(KEY), false);
  const cloud = await (await app.fetchFor('alice')('/api/sync')).json();
  assert.equal(cloud.records[0].value.notes, 'Third');
});

test('offline changes survive reload and retry without storing API settings', async () => {
  const app = setup(); const a = app.makeClient();
  a.store.setItem(KEY, JSON.stringify(value('Offline'))); a.client.track(KEY);
  a.store.setItem('pbl_timetracker_settings', JSON.stringify({ apiKey: 'never-upload' }));
  a.client.fetch = async () => { throw new Error('Offline'); }; await a.client.sync();
  assert.equal(a.statuses.at(-1).state, 'error');
  const restarted = app.makeClient(a.store); await restarted.client.sync();
  const cloud = await (await app.fetchFor('alice')('/api/sync')).json();
  assert.equal(cloud.records.length, 1);
  assert.equal(cloud.records[0].value.notes, 'Offline');
});

test('an expired login page is reported without clearing pending changes', async () => {
  const app = setup(); const a = app.makeClient();
  a.store.setItem(KEY, JSON.stringify(value('Pending'))); a.client.track(KEY);
  a.client.fetch = async () => new Response('<h1>Sign in</h1>', { headers: { 'Content-Type': 'text/html' } });
  await a.client.sync();
  assert.match(a.statuses.at(-1).message, /로그인/);
  assert.equal(a.client.pending.has(KEY), true);
  assert.equal(JSON.parse(a.store.getItem(KEY)).notes, 'Pending');
});

test('app shell and binary icons preserve the API boundary', async () => {
  const icon = Buffer.from([137, 80, 78, 71]);
  const worker = createWorker({
    '/index.html': { type: 'text/html', body: '<h1>DAILY</h1>' },
    '/icon-192.png': { type: 'image/png', encoding: 'base64', body: icon.toString('base64') },
    '/sw.js': { type: 'text/javascript', body: '// app shell' }
  });
  const page = await worker.fetch(new Request('https://daily.test/'), {});
  assert.equal(page.status, 200); assert.match(await page.text(), /DAILY/);
  const image = await worker.fetch(new Request('https://daily.test/icon-192.png'), {});
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), icon);
  const head = await worker.fetch(new Request('https://daily.test/icon-192.png', { method: 'HEAD' }), {});
  assert.equal(head.status, 200); assert.equal((await head.arrayBuffer()).byteLength, 0);
  const sw = await worker.fetch(new Request('https://daily.test/sw.js'), {});
  assert.equal(sw.headers.get('service-worker-allowed'), '/');
  assert.equal((await worker.fetch(new Request('https://daily.test/presentation/'), {})).status, 404);
  assert.equal((await worker.fetch(new Request('https://daily.test/api/sync'), {})).status, 401);
});

test('custom categories sync across devices and the server validates custom category ids', async () => {
  const app = setup(); const a = app.makeClient(); const b = app.makeClient();
  const CATEGORIES = 'pbl_timetracker_categories';
  const ENTRIES = 'pbl_timetracker_entries_2026-12-02';
  a.store.setItem(CATEGORIES, JSON.stringify([{ id: 'c_read1234', name: '독서' }, { id: 'c_old00001', name: '옛날', archived: true }]));
  a.store.setItem(ENTRIES, JSON.stringify([{ id: '1', title: 'Book', category: 'c_read1234', status: null, startTime: '20:00', endTime: '21:00' }]));
  a.store.setItem('pbl_timetracker_goals_2026-11-29', JSON.stringify({ c_read1234: 300 }));
  await a.client.sync();
  assert.equal(a.statuses.at(-1).state, 'ready');
  await b.client.sync();
  assert.equal(JSON.parse(b.store.getItem(CATEGORIES))[0].name, '독서');
  assert.equal(JSON.parse(b.store.getItem(ENTRIES))[0].category, 'c_read1234');
  assert.equal(validRecord(ENTRIES, [{ id: '1', title: 'x', category: 'Bad Id', status: null, startTime: null, endTime: null }]), false);
  assert.equal(validRecord(CATEGORIES, [{ id: 'c_dup00001', name: 'a' }, { id: 'c_dup00001', name: 'b' }]), false);
  assert.equal(validRecord(CATEGORIES, [{ id: 'sleep', name: 'a' }]), false);
  assert.equal(validRecord(CATEGORIES, [{ id: 'c_ok000001', name: '' }]), false);
  assert.equal(validRecord('pbl_timetracker_settings', { apiKey: 'k' }), false);
});

test('appointment travel plans sync with their record and require a start time', async () => {
  const app = setup();
  const a = app.makeClient();
  const b = app.makeClient();
  const key = 'pbl_timetracker_entries_2026-12-02';
  const travelPlan = { place: 'Station', prepareMinutes: 15, travelMinutes: 30, bufferMinutes: 10 };
  const entry = { id: 'train', title: 'Train', category: 'commute', status: null, startTime: '09:00', endTime: '10:00', travelPlan };
  assert.equal(validRecord(key, [{ ...entry, startTime: null }]), false);
  assert.equal(validRecord(key, [{ ...entry, travelPlan: { ...travelPlan, travelMinutes: 1.5 } }]), false);
  a.store.setItem(key, JSON.stringify([entry]));
  await a.client.sync();
  await b.client.sync();
  assert.deepEqual(JSON.parse(b.store.getItem(key)), [entry]);
});

test('Kakao route lookup requires a same-origin session and returns only normalized place and duration data', async () => {
  const env = { KAKAO_REST_API_KEY: 'test-kakao-key' };
  const calls = [];
  const worker = createWorker({}, async (address, options) => {
    assert.equal(options.headers.Authorization, 'KakaoAK test-kakao-key');
    const url = new URL(address);
    calls.push(url);
    if (url.pathname === '/v2/local/search/keyword.json') {
      assert.equal(url.searchParams.get('query'), '서울역');
      return Response.json({ documents: [{ place_name: '서울역', road_address_name: '서울특별시', x: '126.97', y: '37.55' }] });
    }
    assert.equal(url.pathname, '/v2/routing/publictraffic');
    assert.equal(url.searchParams.get('start_x'), '127.05');
    assert.equal(url.searchParams.get('end_y'), '37.55');
    return Response.json({ status: 'OK', routes: [2410, 2060].map(totalTime => ({ properties: { totalTime } })) });
  });
  const send = (action, body, owner = 'alice', origin = 'https://daily.test', config = env) => worker.fetch(new Request(
    `https://daily.test/api/travel/${action}`, { method: 'POST', headers: {
      Origin: origin, 'Content-Type': 'application/json', ...(owner ? { 'oai-authenticated-user-id': owner } : {})
    }, body: JSON.stringify(body) }), config);
  assert.equal((await send('places', { query: '서울역' }, null)).status, 401);
  assert.equal((await send('places', { query: '서울역' }, 'alice', 'https://outside.test')).status, 403);
  assert.equal((await send('places', { query: '서울역' }, 'alice', 'https://daily.test', {})).status, 503);
  assert.equal((await send('estimate', { origin: { latitude: 190, longitude: 127 } })).status, 400);
  assert.equal(calls.length, 0);
  const places = await (await send('places', { query: '서울역' })).json();
  assert.deepEqual(places, { places: [{ name: '서울역', address: '서울특별시', longitude: 126.97, latitude: 37.55 }] });
  const result = await send('estimate', { origin: { longitude: 127.05, latitude: 37.5 }, destination: places.places[0] });
  assert.deepEqual(await result.json(), { minutes: 35 });
  assert.equal(result.headers.get('cache-control'), 'no-store');
});
