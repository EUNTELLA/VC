// Created: 2026-12-02 20:19:19
const CATEGORIES = ['sleep', 'exercise', 'meal', 'work', 'study', 'commute', 'rest', 'other'];
const CUSTOM_CATEGORY = /^c_[a-z0-9]{4,24}$/;
const validCategory = category => CATEGORIES.includes(category) || (typeof category === 'string' && CUSTOM_CATEGORY.test(category));
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateValid = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01'
  && !Number.isNaN(Date.parse(value)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const validTravelPlan = plan => plan && typeof plan.place === 'string' && plan.place.length <= 80
  && [plan.prepareMinutes, plan.travelMinutes].every(value => Number.isInteger(value) && value >= 0 && value <= 720)
  && (plan.bufferMinutes === undefined || (Number.isInteger(plan.bufferMinutes) && plan.bufferMinutes >= 0 && plan.bufferMinutes <= 120))
  && plan.prepareMinutes + plan.travelMinutes + (plan.bufferMinutes || 0) > 0
  && plan.prepareMinutes + plan.travelMinutes + (plan.bufferMinutes || 0) <= 1440;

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
    && entry.id.length <= 150 && (entry.status === null || ['done', 'missed'].includes(entry.status))
    && (entry.travelPlan === undefined || (TIME.test(entry.startTime) && validTravelPlan(entry.travelPlan))));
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

const AI_BODY_LIMIT = 65536;

function json(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

function record(row) {
  return { key: row.record_key, value: row.payload === null ? null : JSON.parse(row.payload), revision: row.revision };
}

async function readJsonBody(request, byteLimit) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing request body');
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > byteLimit) {
      await reader.cancel();
      throw new RangeError('Request too large');
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

async function handleSiteAi(request, env, fetchImpl) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Forbidden origin' }, 403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return json({ error: 'JSON required' }, 415);
  const key = env.OPENROUTER_API_KEY?.trim();
  if (!key) return json({ error: '사이트 AI를 지금 사용할 수 없어요.' }, 503);
  let body;
  try { body = await readJsonBody(request, AI_BODY_LIMIT); }
  catch (error) { return json({ error: '요청 형식이나 입력 길이를 확인하세요.' }, error instanceof RangeError ? 413 : 400); }
  if (typeof body?.systemPrompt !== 'string' || !body.systemPrompt.trim() || body.systemPrompt.length > 14000 ||
      typeof body.text !== 'string' || !body.text.trim() || body.text.length > 6000) {
    return json({ error: '한 번에 정리할 내용을 줄인 뒤 다시 보내 주세요.' }, 400);
  }
  try {
    const response = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      // Older Workers reject redirect: 'error' before sending the request.
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: 'openai/gpt-4o-mini', max_tokens: 2400, messages: [
        { role: 'system', content: body.systemPrompt }, { role: 'user', content: body.text }
      ] })
    });
    if (!response.ok) {
      const status = response.status;
      console.warn('DAILY OpenRouter response', status);
      if (status === 401 || status === 403) return json({ error: 'OpenRouter에서 사이트 API 키를 거부했어요. 사이트 관리자에게 알려 주세요.' }, 502);
      if (status === 402) return json({ error: 'OpenRouter에서 크레딧 또는 API 키의 비용 설정 확인을 요청했어요. 사이트 관리자에게 알려 주세요.' }, 402);
      if (status === 429) return json({ error: 'OpenRouter에 요청이 몰렸어요. 잠시 뒤 다시 시도하세요.' }, 429);
      return json({ error: `사이트 AI에서 응답을 받지 못했어요 (OpenRouter ${status}). 잠시 뒤 다시 시도하세요.` }, 502);
    }
    const result = await response.json();
    const content = result?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) return json({ error: 'AI 응답이 비어 있어요.' }, 502);
    return json({ choices: [{ message: { content } }] });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      console.warn('DAILY OpenRouter timeout');
      return json({ error: 'AI 응답 시간이 초과됐어요. 잠시 뒤 다시 시도하세요.' }, 504);
    }
    console.warn('DAILY OpenRouter request failed');
    return json({ error: '사이트 AI 연결에 실패했어요. 잠시 뒤 다시 시도하세요.' }, 502);
  }
}

function validRoutePoint(point) {
  return Number.isFinite(point?.longitude) && Math.abs(point.longitude) <= 180
    && Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90;
}

async function handleKakaoRoute(request, env, url, fetchImpl) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (request.headers.get('origin') !== url.origin) return json({ error: 'Forbidden origin' }, 403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return json({ error: 'JSON required' }, 415);
  const key = env.KAKAO_REST_API_KEY?.trim();
  if (!key) return json({ error: '카카오맵 키가 등록되면 자동 경로를 조회할 수 있어요. 이동 시간은 직접 입력할 수 있습니다.' }, 503);
  let body;
  try { body = await readJsonBody(request, 2048); }
  catch (error) { return json({ error: '경로 요청 형식을 확인하세요.' }, error instanceof RangeError ? 413 : 400); }

  const searching = url.pathname === '/api/travel/places';
  const upstream = new URL(searching ? '/v2/local/search/keyword.json' : '/v2/routing/publictraffic', 'https://dapi.kakao.com');
  if (searching) {
    const query = typeof body?.query === 'string' ? body.query.trim() : '';
    if (!query || query.length > 80) return json({ error: '장소 이름이나 주소를 1~80자로 입력하세요.' }, 400);
    upstream.search = new URLSearchParams({ query, size: '5' });
  } else {
    if (!validRoutePoint(body?.origin) || !validRoutePoint(body?.destination)) return json({ error: '출발지와 도착지를 확인하세요.' }, 400);
    upstream.search = new URLSearchParams({
      start_x: body.origin.longitude, start_y: body.origin.latitude,
      end_x: body.destination.longitude, end_y: body.destination.latitude
    });
  }

  try {
    const response = await fetchImpl(upstream.href, {
      headers: { Authorization: `KakaoAK ${key}`, Accept: 'application/json' },
      redirect: 'manual', signal: AbortSignal.timeout(10000)
    });
    const data = await response.json().catch(() => null);
    if (response.status === 429 || data?.code === -10) return json({ error: '카카오맵 조회 한도에 도달했어요. 잠시 뒤 다시 시도하거나 이동 시간을 입력하세요.' }, 429);
    if (response.status === 401 || response.status === 403) return json({ error: '카카오맵 API 키와 사용 권한을 확인해 주세요.' }, 503);
    if (!response.ok) return json({ error: '카카오맵에 연결하지 못했어요. 이동 시간을 직접 입력할 수 있습니다.' }, 502);
    if (searching) {
      if (!Array.isArray(data?.documents)) return json({ error: '카카오맵 장소 응답을 읽지 못했어요.' }, 502);
      const places = data.documents.slice(0, 5).flatMap(place => {
        const name = typeof place?.place_name === 'string' ? place.place_name.trim().slice(0, 80) : '';
        const address = place?.road_address_name || place?.address_name;
        const point = { longitude: Number(place?.x || NaN), latitude: Number(place?.y || NaN) };
        return name && validRoutePoint(point) ? [{ name, address: typeof address === 'string' ? address.slice(0, 120) : '', ...point }] : [];
      });
      return json({ places });
    }
    if (data?.status === 'EQUAL_POINTS') return json({ minutes: 0 });
    const durations = Array.isArray(data?.routes) ? data.routes
      .map(route => route?.properties?.totalTime)
      .filter(seconds => Number.isInteger(seconds) && seconds > 0 && seconds <= 720 * 60) : [];
    if (data?.status !== 'OK' || !durations.length) return json({ error: '대중교통 경로를 찾지 못했어요. 장소를 다시 선택하거나 이동 시간을 입력하세요.' }, 404);
    return json({ minutes: Math.ceil(Math.min(...durations) / 60) });
  } catch (error) {
    return json({ error: '카카오맵 응답을 받지 못했어요. 나중에 다시 시도해 주세요.' },
      error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 504 : 502);
  }
}

const GOOGLE_FLOW_COOKIE = '__Host-daily-google-flow';
const GOOGLE_SESSION_COOKIE = '__Host-daily-google-session';
const GOOGLE_FLOW_SECONDS = 600;
const GOOGLE_SESSION_SECONDS = 14 * 24 * 60 * 60;
const googleConfigured = env => Boolean(env.DB && env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());
const googleCallback = url => new URL('/auth/google/callback', url.origin).href;

function googleCookie(request, name) {
  const match = request.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]{64})(?:;|$)`));
  return match ? match[1] : null;
}

function setGoogleCookie(name, token, seconds) {
  return `${name}=${token}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
}

function oauthRedirect(destination, cookies = []) {
  const headers = new Headers({ Location: destination, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}

const asHex = bytes => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
const randomToken = () => asHex(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const sha256Hex = async text => asHex(await sha256(text));

function authReturn(view, status, cookies = []) {
  return oauthRedirect(`/?view=${view === 'chat' ? 'chat' : 'menu'}&auth=${status}`, cookies);
}

async function googleIdentity(request, env) {
  const token = googleCookie(request, GOOGLE_SESSION_COOKIE);
  if (!token || !googleConfigured(env)) return null;
  return env.DB.prepare(`SELECT COALESCE(links.owner_id, 'google:' || sessions.google_sub) AS owner,
    sessions.email AS email FROM google_sessions sessions
    LEFT JOIN google_account_links links ON links.google_sub = sessions.google_sub
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?`)
    .bind(await sha256Hex(token), Date.now()).first();
}

async function startGoogle(request, env, url, platformOwner, linking) {
  const view = url.searchParams.get('view') === 'chat' ? 'chat' : 'menu';
  if (linking && (!platformOwner || request.headers.get('origin') !== url.origin)) return json({ error: 'Sign in required' }, 403);
  const state = randomToken();
  const verifier = randomToken();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM google_auth_flows WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM google_sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO google_auth_flows VALUES (?, ?, ?, ?, ?)')
      .bind(state, verifier, linking ? platformOwner : null, view, now + GOOGLE_FLOW_SECONDS * 1000)
  ]);
  const challenge = btoa(String.fromCharCode(...await sha256(verifier))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const destination = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  destination.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID.trim(), redirect_uri: googleCallback(url),
    response_type: 'code', scope: 'openid email', state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
  return oauthRedirect(destination.href, [setGoogleCookie(GOOGLE_FLOW_COOKIE, state, GOOGLE_FLOW_SECONDS)]);
}

async function finishGoogle(request, env, url, platformOwner, fetchImpl) {
  const clearFlow = [setGoogleCookie(GOOGLE_FLOW_COOKIE, '', 0)];
  const state = googleCookie(request, GOOGLE_FLOW_COOKIE);
  if (!state || url.searchParams.get('state') !== state) return authReturn('menu', 'google-expired');
  const flow = await env.DB.prepare('DELETE FROM google_auth_flows WHERE state = ? RETURNING verifier, owner_id, destination, expires_at').bind(state).first();
  if (!flow || flow.expires_at <= Date.now() || (flow.owner_id && flow.owner_id !== platformOwner)) {
    return authReturn(flow?.destination, 'google-expired', clearFlow);
  }
  const code = url.searchParams.get('code');
  if (!code) return authReturn(flow.destination, 'google-cancelled', clearFlow);
  const token = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID.trim(), client_secret: env.GOOGLE_CLIENT_SECRET.trim(),
      redirect_uri: googleCallback(url), grant_type: 'authorization_code', code_verifier: flow.verifier })
  });
  if (!token.ok) return authReturn(flow.destination, 'google-failed', clearFlow);
  const { access_token: accessToken } = await token.json();
  if (typeof accessToken !== 'string' || !accessToken) return authReturn(flow.destination, 'google-failed', clearFlow);
  const profile = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', { redirect: 'manual', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${accessToken}` } });
  if (!profile.ok) return authReturn(flow.destination, 'google-failed', clearFlow);
  const google = await profile.json();
  if (typeof google.sub !== 'string' || !/^[A-Za-z0-9_-]{1,255}$/.test(google.sub) || google.email_verified !== true ||
      typeof google.email !== 'string' || !google.email || google.email.length > 320) return authReturn(flow.destination, 'google-failed', clearFlow);
  if (flow.owner_id) {
    await env.DB.prepare(`INSERT INTO google_account_links (google_sub, owner_id)
      SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM daily_records WHERE owner_id = ?)
      AND NOT EXISTS (SELECT 1 FROM google_sessions WHERE google_sub = ? AND expires_at > ?)
      ON CONFLICT DO NOTHING`).bind(google.sub, flow.owner_id, `google:${google.sub}`, google.sub, Date.now()).all();
    const link = await env.DB.prepare('SELECT owner_id FROM google_account_links WHERE google_sub = ?').bind(google.sub).first();
    if (link?.owner_id !== flow.owner_id) return authReturn(flow.destination, 'google-link-conflict', clearFlow);
  }
  const session = randomToken();
  await env.DB.prepare('INSERT INTO google_sessions VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(session), google.sub, google.email, Date.now() + GOOGLE_SESSION_SECONDS * 1000).all();
  return authReturn(flow.destination, flow.owner_id ? 'google-linked' : 'google-signed-in',
    [...clearFlow, setGoogleCookie(GOOGLE_SESSION_COOKIE, session, GOOGLE_SESSION_SECONDS)]);
}

async function handleGoogle(request, env, url, platformOwner, fetchImpl) {
  if (!googleConfigured(env)) return authReturn('menu', 'google-unavailable');
  try {
    if (url.pathname === '/auth/google/start' && request.method === 'GET') return await startGoogle(request, env, url, platformOwner, false);
    if (url.pathname === '/auth/google/link' && request.method === 'POST') return await startGoogle(request, env, url, platformOwner, true);
    if (url.pathname === '/auth/google/callback' && request.method === 'GET') return await finishGoogle(request, env, url, platformOwner, fetchImpl);
    if (url.pathname === '/auth/google/logout' && request.method === 'POST' && request.headers.get('origin') === url.origin) {
      const token = googleCookie(request, GOOGLE_SESSION_COOKIE);
      if (token) await env.DB.prepare('DELETE FROM google_sessions WHERE token_hash = ?').bind(await sha256Hex(token)).all();
      return authReturn('menu', 'google-signed-out', [setGoogleCookie(GOOGLE_SESSION_COOKIE, '', 0)]);
    }
    return json({ error: 'Not found' }, 404);
  } catch (error) {
    console.warn('DAILY Google sign-in failed');
    return authReturn('menu', 'google-failed', [setGoogleCookie(GOOGLE_FLOW_COOKIE, '', 0)]);
  }
}

export function createWorker(assets = {}, fetchImpl = (...args) => fetch(...args)) {
  return { async fetch(request, env) {
    const url = new URL(request.url);
    const platformOwner = request.headers.get('oai-authenticated-user-id');
    if (url.pathname.startsWith('/auth/google/')) return handleGoogle(request, env, url, platformOwner, fetchImpl);
    if (url.pathname === '/api/auth/options' && request.method === 'GET') return json({
      googleSignIn: googleConfigured(env), kakaoTravel: Boolean(env.KAKAO_REST_API_KEY?.trim())
    });
    if (!url.pathname.startsWith('/api/')) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
      const isDir = url.pathname.endsWith('/');
      if (!isDir && assets[url.pathname + '/index.html']) return Response.redirect(new URL(url.pathname + '/', url.origin), 302);
      const asset = assets[isDir ? url.pathname + 'index.html' : url.pathname];
      if (!asset) return new Response('Not found', { status: 404 });
      const body = request.method === 'HEAD' ? null : asset.encoding === 'base64' ? Uint8Array.from(atob(asset.body), character => character.charCodeAt(0)) : asset.body;
      const headers = { 'Content-Type': asset.type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
      if (url.pathname === '/sw.js') headers['Service-Worker-Allowed'] = '/';
      return new Response(body, { headers });
    }
    let google;
    try { google = await googleIdentity(request, env); }
    catch (error) { return json({ error: '계정 연결을 확인하지 못했어요.' }, 503); }
    const owner = google?.owner || platformOwner;
    if (!owner) return json({ error: 'Sign in required' }, 401);
    if (url.pathname === '/api/me' && request.method === 'GET') return json({ userId: owner,
      displayName: google?.email || request.headers.get('oai-authenticated-user-email') || '로그인 계정',
      ...(google ? { authProvider: 'google' } : {}),
      siteAiAvailable: Boolean(env.OPENROUTER_API_KEY?.trim()) });
    if (url.pathname === '/api/ai') return handleSiteAi(request, env, fetchImpl);
    if (url.pathname === '/api/travel/places' || url.pathname === '/api/travel/estimate') return handleKakaoRoute(request, env, url, fetchImpl);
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
