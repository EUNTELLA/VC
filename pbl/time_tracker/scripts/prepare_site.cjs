// Created: 2026-12-02 20:19:19
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const app = path.resolve(__dirname, '..');
const frontend = path.join(app, 'frontend');
const backend = path.join(app, 'backend');
const project = path.resolve(app, '../../sites/daily-webapp');
const manifestPath = path.join(project, '.openai/hosting.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!manifest.project_id) throw new Error('Open the existing Site before preparing it.');
delete manifest.static;
manifest.d1 = 'DB';
manifest.r2 = null;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
const publicPath = path.join(project, 'public');
fs.mkdirSync(publicPath, { recursive: true });
execFileSync(process.execPath, [path.join(__dirname, 'generate_icons.cjs')]);
for (const name of ['style.css', 'script.js', 'sync.js', 'pwa.js', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(path.join(frontend, name), path.join(publicPath, name));
const localHtml = fs.readFileSync(path.join(frontend, 'index.html'), 'utf8');
const hostedHtml = localHtml.replace('  <script src="sync.js"></script>', '  <script src="config.js"></script>\n$&');
if (hostedHtml === localHtml) throw new Error('Cannot insert hosted configuration before sync.js.');
fs.writeFileSync(path.join(publicPath, 'index.html'), hostedHtml);
fs.writeFileSync(path.join(publicPath, 'config.js'), '// Hosted mode never includes a local API key.\nwindow.APP_CONFIG = {cloudSync: true};\n');
fs.copyFileSync(path.join(backend, 'worker.mjs'), path.join(project, 'worker.mjs'));
fs.copyFileSync(path.join(__dirname, 'build_site.cjs'), path.join(project, 'build.cjs'));
const migrations = path.join(project, 'drizzle');
fs.mkdirSync(path.join(migrations, 'meta'), { recursive: true });
const journalPath = path.join(migrations, 'meta/_journal.json');
const journal = fs.existsSync(journalPath) ? JSON.parse(fs.readFileSync(journalPath, 'utf8'))
  : { version: '7', dialect: 'sqlite', entries: [] };
for (const [idx, tag] of ['0000_daily_records', '0001_ai_daily_usage', '0002_google_auth'].entries()) {
  const filename = `${tag}.sql`;
  const sql = fs.readFileSync(path.join(backend, 'migrations', filename), 'utf8');
  const target = path.join(migrations, filename);
  if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') !== sql) throw new Error(`Existing migration ${filename} must not be modified.`);
  if (!fs.existsSync(target)) fs.writeFileSync(target, sql);
  if (!journal.entries.some(entry => entry.tag === tag)) journal.entries.push({ idx, version: '6', when: Date.now(), tag, breakpoints: true });
}
fs.writeFileSync(journalPath, JSON.stringify(journal, null, 2) + '\n');
fs.writeFileSync(path.join(project, 'prepare.cjs'), "// Created: 2026-12-02 20:19:19\nrequire('../../pbl/time_tracker/scripts/prepare_site.cjs');\n");
execFileSync(process.execPath, [path.join(project, 'build.cjs')], { stdio: 'inherit' });
