// Created: 2026-12-02 20:19:19
const fs = require('node:fs');
const path = require('node:path');
const project = __dirname;
const manifest = JSON.parse(fs.readFileSync(path.join(project, '.openai/hosting.json'), 'utf8'));
if (!manifest.project_id || manifest.static || manifest.d1 !== 'DB') throw new Error('Worker hosting with a DB binding is required.');
const assets = {};
for (const [name, type] of [['index.html', 'text/html'], ['style.css', 'text/css'], ['script.js', 'text/javascript'], ['sync.js', 'text/javascript'], ['config.js', 'text/javascript']]) {
  assets[`/${name}`] = { type: `${type}; charset=utf-8`, body: fs.readFileSync(path.join(project, 'public', name), 'utf8') };
}
const source = fs.readFileSync(path.join(project, 'worker.mjs'), 'utf8');
const output = path.join(project, 'dist/server');
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'index.js'), `${source}\nexport default createWorker(${JSON.stringify(assets)});\n`);
fs.mkdirSync(path.join(project, 'dist/.openai'), { recursive: true });
fs.writeFileSync(path.join(project, 'dist/.openai/hosting.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Built authenticated DAILY Worker with public assets and D1 binding.');
