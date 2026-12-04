// Created: 2026-12-02 22:11:09
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

async function startPreview() {
  const bundle = path.resolve(__dirname, '../../../sites/daily-webapp/dist/server/index.js');
  if (!fs.existsSync(bundle)) throw new Error('Run scripts/prepare_site.cjs before the browser check.');
  const { default: worker } = await import(`data:text/javascript;base64,${fs.readFileSync(bundle).toString('base64')}`);
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(__dirname, '..', 'backend', 'migrations', '0000_daily_records.sql'), 'utf8'));
  const prepare = sql => { const statement = db.prepare(sql); return { bind: (...values) => ({
    all: async () => ({ results: statement.all(...values) }), first: async () => statement.get(...values) || null
  }) }; };
  const DB = { prepare, batch: async statements => {
    db.exec('BEGIN');
    try { const result = []; for (const statement of statements) result.push(await statement.all()); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  } };
  let update = false;
  const server = http.createServer(async (request, response) => {
    try {
      const chunks = []; for await (const chunk of request) chunks.push(chunk);
      const origin = `http://127.0.0.1:${server.address().port}`;
      const headers = new Headers(request.headers);
      // This loopback-only preview uses a synthetic identity and an in-memory DB.
      headers.set('oai-authenticated-user-id', 'preview-user');
      headers.set('oai-authenticated-user-email', 'preview@example.test');
      const input = new Request(origin + request.url, { method: request.method, headers,
        ...(['GET', 'HEAD'].includes(request.method) ? {} : { body: Buffer.concat(chunks) }) });
      let output = await worker.fetch(input, { DB });
      if (update && new URL(input.url).pathname === '/sw.js') {
        const body = (await output.text()).replace(/daily-shell-([a-f0-9]+)/, 'daily-shell-$1-review');
        output = new Response(body, { headers: output.headers });
      }
      response.writeHead(output.status, Object.fromEntries(output.headers));
      response.end(Buffer.from(await output.arrayBuffer()));
    } catch (error) { response.writeHead(500); response.end('Local preview failure'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { origin: `http://127.0.0.1:${server.address().port}`, bumpWorker: () => { update = true; },
    close: () => new Promise(resolve => server.close(() => { db.close(); resolve(); })) };
}
module.exports = { startPreview };
