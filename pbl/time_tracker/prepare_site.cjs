// Created: 2026-12-02 20:19:19
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const project = path.resolve(__dirname, '../../sites/daily-webapp');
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
for (const name of ['index.html', 'style.css', 'script.js', 'sync.js', 'pwa.js', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(path.join(__dirname, name), path.join(publicPath, name));
fs.writeFileSync(path.join(publicPath, 'config.js'), '// Hosted mode never includes a local API key.\nwindow.APP_CONFIG = {cloudSync: true};\n');
if (process.argv.includes('--presentation')) {
  const presentation = path.join(__dirname, 'presentation');
  execFileSync(process.execPath, [path.join(presentation, 'build_pack.cjs')], {stdio:'inherit'});
  const files = JSON.parse(fs.readFileSync(path.join(presentation, 'package-files.json'), 'utf8'));
  for (const name of files) {
    if (path.isAbsolute(name) || name.split(/[\\/]/).includes('..')) throw new Error('Invalid presentation package path');
    const target = path.join(publicPath, 'presentation', name);
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.copyFileSync(path.join(presentation, 'dist', name), target);
  }
  fs.copyFileSync(path.join(presentation, 'DAILY_PRESENTATION.zip'), path.join(publicPath, 'presentation/DAILY_PRESENTATION.zip'));
}
fs.copyFileSync(path.join(__dirname, 'worker.mjs'), path.join(project, 'worker.mjs'));
fs.copyFileSync(path.join(__dirname, 'build_site.cjs'), path.join(project, 'build.cjs'));
const migrations = path.join(project, 'drizzle');
fs.mkdirSync(path.join(migrations, 'meta'), { recursive: true });
const sql = fs.readFileSync(path.join(__dirname, '0000_daily_records.sql'), 'utf8');
const migrationPath = path.join(migrations, '0000_daily_records.sql');
if (fs.existsSync(migrationPath) && fs.readFileSync(migrationPath, 'utf8') !== sql) throw new Error('Existing migration must not be modified.');
if (!fs.existsSync(migrationPath)) fs.writeFileSync(migrationPath, sql);
const journalPath = path.join(migrations, 'meta/_journal.json');
if (!fs.existsSync(journalPath)) fs.writeFileSync(journalPath, JSON.stringify({ version: '7', dialect: 'sqlite', entries: [
  { idx: 0, version: '6', when: Date.now(), tag: '0000_daily_records', breakpoints: true }
] }, null, 2) + '\n');
fs.writeFileSync(path.join(project, 'prepare.cjs'), "// Created: 2026-12-02 20:19:19\nrequire('../../pbl/time_tracker/prepare_site.cjs');\n");
execFileSync(process.execPath, [path.join(project, 'build.cjs')], { stdio: 'inherit' });
