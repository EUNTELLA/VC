// Created: 2026-12-02 20:19:19
const CATEGORIES = ['sleep', 'exercise', 'meal', 'work', 'study', 'commute', 'rest', 'other'];
const CUSTOM_CATEGORY = /^c_[a-z0-9]{4,24}$/;
const validCategory = category => CATEGORIES.includes(category) || (typeof category === 'string' && CUSTOM_CATEGORY.test(category));
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateValid = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01'
  && !Number.isNaN(Date.parse(value)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

export function validRecord(key, value) {
  if (typeof key !== 'string') return false;
  const match = /^pbl_timetracker_(entries|day|goals)_(\d{4}-\d{2}-\d{2})$/.exec(key);
  if (key !== 'pbl_timetracker_templates' && key !== 'pbl_timetracker_categories' && (!match || !dateValid(match[2]))) return false;
  if (value === null) return true;
  const validEntries = entries => Array.isArray(entries) && entries.length <= 5000 && entries.every(entry =>
    entry && typeof entry.title === 'string' && entry.title.trim() && entry.title.length <= 2000
    && validCategory(entry.category) && (entry.startTime === null || TIME.test(entry.startTime))
    && (entry.endTime === null || TIME.test(entry.endTime)));
  if (key === 'pbl_timetracker_categories') return Array.isArray(value) && value.length <= 50 && value.every((item, index) => item
    && typeof item.id === 'string' && CUSTOM_CATEGORY.test(item.id) && typeof item.name === 'string' && item.name.trim() && item.name.length <= 30
    && (item.archived === undefined || typeof item.archived === 'boolean') && value.findIndex(other => other.id === item.id) === index);
  if (key === 'pbl_timetracker_templates') return Array.isArray(value) && value.length <= 500 && value.every(template =>
    template && typeof template.id === 'string' && typeof template.name === 'string' && template.name.length <= 100 && validEntries(template.entries));
  if (match[1] === 'entries') return validEntries(value) && value.every(entry => typeof entry.id === 'string'
    && entry.id.length <= 150 && (entry.status === null || ['done', 'missed'].includes(entry.status)));
  if (match[1] === 'goals') return value && typeof value === 'object' && !Array.isArray(value)
    && new Date(`${match[2]}T00:00:00Z`).getUTCDay() === 0
    && Object.entries(value).every(([category, minutes]) => validCategory(category) && Number.isInteger(minutes) && minutes > 0 && minutes <= 10080);
  return value && typeof value.motto === 'string' && typeof value.notes === 'string' && value.motto.length <= 10000 && value.notes.length <= 200000;
}

const UPSERT = `INSERT INTO daily_records (owner_id, record_key, payload, revision, updated_at)
  SELECT ?, ?, ?, 1, ? WHERE ? = 0 OR EXISTS (SELECT 1 FROM daily_records WHERE owner_id = ? AND record_key = ?)
  ON CONFLICT(owner_id, record_key) DO UPDATE SET payload = excluded.payload,
  revision = daily_records.revision + 1, updated_at = excluded.updated_at
  WHERE daily_records.revision = ? RETURNING revision`;

function json(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

function record(row) {
  return { key: row.record_key, value: row.payload === null ? null : JSON.parse(row.payload), revision: row.revision };
}

export function createWorker(assets = {}) {
  return { async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
      const isDir = url.pathname.endsWith('/');
      if (!isDir && assets[url.pathname + '/index.html']) return Response.redirect(new URL(url.pathname + '/', url.origin), 302);
      const asset = assets[isDir ? url.pathname + 'index.html' : url.pathname];
      if (!asset) return new Response('Not found', { status: 404 });
      const body = request.method === 'HEAD' ? null : asset.encoding === 'base64' ? Uint8Array.from(atob(asset.body), character => character.charCodeAt(0)) : asset.body;
      const headers = { 'Content-Type': asset.type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
      if (url.pathname === '/sw.js') headers['Service-Worker-Allowed'] = '/';
      if (url.pathname.endsWith('.zip')) headers['Content-Disposition'] = 'attachment; filename="DAILY_PRESENTATION.zip"';
      return new Response(body, { headers });
    }
    const owner = request.headers.get('oai-authenticated-user-id');
    if (!owner) return json({ error: 'Sign in required' }, 401);
    if (url.pathname === '/api/me' && request.method === 'GET') return json({ userId: owner,
      displayName: request.headers.get('oai-authenticated-user-email') || '로그인 계정' });
    if (url.pathname !== '/api/sync') return json({ error: 'Not found' }, 404);
    if (!env.DB) return json({ error: 'Database unavailable' }, 503);
    try {
      if (request.method === 'GET') {
        const result = await env.DB.prepare('SELECT record_key, payload, revision FROM daily_records WHERE owner_id = ?').bind(owner).all();
        return json({ records: result.results.map(record) });
      }
      if (request.method !== 'PUT') return json({ error: 'Method not allowed' }, 405);
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return json({ error: 'Cross-origin writes are not allowed' }, 403);
      if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON required' }, 415);
      if (Number(request.headers.get('content-length') || 0) > 2 * 1024 * 1024) return json({ error: 'Request too large' }, 413);
      const text = await request.text();
      if (new TextEncoder().encode(text).length > 2 * 1024 * 1024) return json({ error: 'Request too large' }, 413);
      let body;
      try { body = JSON.parse(text); } catch (error) { return json({ error: 'Invalid JSON' }, 400); }
      if (!Array.isArray(body?.changes) || body.changes.length > 50 || body.changes.length < 1
        || new Set(body.changes.map(change => change?.key)).size !== body.changes.length
        || !body.changes.every(change => change && validRecord(change.key, change.value)
          && Number.isSafeInteger(change.baseRevision) && change.baseRevision >= 0)) return json({ error: 'Invalid records' }, 400);
      const updatedAt = new Date().toISOString();
      const statements = body.changes.map(change => env.DB.prepare(UPSERT).bind(owner, change.key,
        change.value === null ? null : JSON.stringify(change.value), updatedAt, change.baseRevision, owner, change.key, change.baseRevision));
      const results = await env.DB.batch(statements);
      const applied = [];
      const missing = [];
      results.forEach((result, index) => {
        const revision = result.results?.[0]?.revision;
        if (revision) applied.push({ key: body.changes[index].key, revision });
        else missing.push(body.changes[index]);
      });
      const conflicts = missing.length === 0 ? [] : (await env.DB.batch(missing.map(change =>
        env.DB.prepare('SELECT record_key, payload, revision FROM daily_records WHERE owner_id = ? AND record_key = ?').bind(owner, change.key))))
        .map((result, index) => {
          const current = result.results?.[0];
          return current ? record(current) : { key: missing[index].key, value: null, revision: 0 };
        });
      return json({ applied, conflicts });
    } catch (error) {
      return json({ error: 'Records could not be synchronized. Local changes remain on your device.' }, 500);
    }
  } };
}
