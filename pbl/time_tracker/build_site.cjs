// Created: 2026-12-02 20:19:19
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const project = __dirname;
const manifest = JSON.parse(fs.readFileSync(path.join(project, '.openai/hosting.json'), 'utf8'));
if (!manifest.project_id || manifest.static || manifest.d1 !== 'DB') throw new Error('Worker hosting with a DB binding is required.');
const assets = {};
for (const [name, type] of [['index.html', 'text/html'], ['style.css', 'text/css'], ['script.js', 'text/javascript'], ['sync.js', 'text/javascript'], ['pwa.js', 'text/javascript'], ['config.js', 'text/javascript'], ['manifest.webmanifest', 'application/manifest+json'], ['icon.svg', 'image/svg+xml']]) {
  assets[`/${name}`] = { type: `${type}; charset=utf-8`, body: fs.readFileSync(path.join(project, 'public', name), 'utf8') };
}
for (const size of [180, 192, 512]) assets[`/icon-${size}.png`] = { type: 'image/png', encoding: 'base64', body: fs.readFileSync(path.join(project, 'public', `icon-${size}.png`)).toString('base64') };
const sw = fs.readFileSync(path.join(project, 'public/sw.js'), 'utf8');
const version = createHash('sha256').update(JSON.stringify(assets)).update(sw).digest('hex').slice(0, 16);
assets['/sw.js'] = { type: 'text/javascript; charset=utf-8', body: sw.replace('__BUILD_VERSION__', version) };
const presentation = path.join(project, 'public/presentation');
function addPresentation(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes:true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) { addPresentation(filename); continue; }
    if (!entry.isFile()) throw new Error('Presentation assets must be regular files.');
    const name = '/' + path.relative(path.join(project, 'public'), filename).split(path.sep).join('/');
    const extension = path.extname(entry.name);
    const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.png':'image/png', '.pdf':'application/pdf', '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.zip':'application/zip', '.txt':'text/plain; charset=utf-8', '.bat':'application/octet-stream', '.svg':'image/svg+xml' };
    if (!types[extension]) throw new Error('Unsupported presentation asset: ' + extension);
    const binary = ['.png','.pdf','.docx','.zip'].includes(extension);
    assets[name] = { type:types[extension], body:fs.readFileSync(filename).toString(binary ? 'base64' : 'utf8'), ...(binary ? {encoding:'base64'} : {}) };
  }
}
if (fs.existsSync(presentation)) addPresentation(presentation);
const source = fs.readFileSync(path.join(project, 'worker.mjs'), 'utf8');
const output = path.join(project, 'dist/server');
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'index.js'), `${source}\nexport default createWorker(${JSON.stringify(assets)});\n`);
fs.mkdirSync(path.join(project, 'dist/.openai'), { recursive: true });
fs.writeFileSync(path.join(project, 'dist/.openai/hosting.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Built authenticated DAILY Worker with public assets and D1 binding.');
