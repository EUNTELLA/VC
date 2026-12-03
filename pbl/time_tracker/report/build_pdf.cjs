// Created: 2026-12-03 11:24:30
// Python-free alternative to build_documents.py + export_pdf.cjs: converts the
// submission Markdown to printable HTML and prints it to PDF with Edge/Chrome.
// Usage: node pbl/time_tracker/report/build_pdf.cjs [PRD|PROMPTS|FINAL_REPORT|WEEKLY_PLAN ...]
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');

const ROOT = __dirname;
const SOURCES = {
  PRD: path.join(ROOT, '..', 'PRD.md'),
  PROMPTS: path.join(ROOT, '..', 'prompts.md'),
  FINAL_REPORT: path.join(ROOT, 'FINAL_REPORT.md'),
  WEEKLY_PLAN: path.join(ROOT, 'WEEKLY_PLAN.md')
};
const BROWSERS = [
  process.env.DAILY_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'
].filter(Boolean);
const CSS = `@page{size:A4;margin:18mm 17mm 19mm}*{box-sizing:border-box}
body{font-family:'Malgun Gothic','맑은 고딕',sans-serif;color:#222a36;font-size:13px;line-height:1.8;margin:0}
h1{font-size:26px;color:#20295f;margin:0 0 14px;letter-spacing:-.7px}
h2{font-size:19px;color:#20295f;margin:27px 0 12px;break-after:avoid}
h3{font-size:15px;color:#303c64;margin:21px 0 9px;break-after:avoid}
p{margin:0 0 12px;orphans:3;widows:3}
table{border-collapse:collapse;width:100%;margin:15px 0 20px;font-size:11px;line-height:1.7}
th,td{border:1px solid #adb8cb;padding:8px 10px;overflow-wrap:anywhere;vertical-align:top;text-align:left}
th{background:#20295f;color:#fff}tr:nth-child(even) td{background:#eef3fa}tr{break-inside:avoid}
pre{white-space:pre-wrap;background:#f4f6fa;border:1px solid #d5dbe6;border-radius:6px;padding:12px 14px;font-size:11.5px;line-height:1.7;break-inside:avoid}
code{font-family:Consolas,'Malgun Gothic',monospace;font-size:.95em}p code,li code,td code{background:#f1f3f7;padding:0 3px}
img{display:block;max-width:100%;height:auto;margin:12px auto 18px}a{color:#254e83;text-decoration:none}
ul,ol{padding-left:24px}li{margin:4px 0}blockquote{margin:0 0 12px;padding:6px 14px;border-left:3px solid #adb8cb;color:#4a5568}`;

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(text) {
  const codes = [];
  let out = text.replace(/`([^`]+)`/g, (_, code) => `\u0000${codes.push(code) - 1}\u0000`);
  out = escapeHtml(out)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img alt="$1" src="$2">')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${escapeHtml(codes[Number(i)])}</code>`);
}

function tableHtml(rows) {
  const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => inline(cell.trim()));
  const [head, , ...body] = rows;
  return `<table><thead><tr>${cells(head).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${
    body.map((row) => `<tr>${cells(row).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function listHtml(items) {
  // items: [{indent, ordered, text}] -> nested lists by indentation
  let html = '';
  const stack = [];
  for (const item of items) {
    while (stack.length && item.indent < stack[stack.length - 1].indent) html += `</li></${stack.pop().tag}>`;
    const top = stack[stack.length - 1];
    if (!top || item.indent > top.indent) {
      const tag = item.ordered ? 'ol' : 'ul';
      stack.push({ indent: item.indent, tag });
      html += `<${tag}><li>${inline(item.text)}`;
    } else {
      html += `</li><li>${inline(item.text)}`;
    }
  }
  while (stack.length) html += `</li></${stack.pop().tag}>`;
  return html;
}

function markdownToHtml(source) {
  const lines = source.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const code = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) code.push(lines[i]);
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      i++;
    } else if (/^#{1,6} /.test(line)) {
      const level = line.match(/^#+/)[0].length;
      out.push(`<h${level}>${inline(line.slice(level + 1).trim())}</h${level}>`);
      i++;
    } else if (/^\|/.test(line) && /^\|[\s:|-]+\|?$/.test(lines[i + 1] || '')) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      out.push(tableHtml(rows));
    } else if (/^\s*([-*]|\d+\.) /.test(line)) {
      const items = [];
      while (i < lines.length && (/^\s*([-*]|\d+\.) /.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const match = lines[i].match(/^(\s*)([-*]|\d+\.) (.*)$/);
        if (match) items.push({ indent: match[1].length, ordered: /\d/.test(match[2]), text: match[3] });
        else items[items.length - 1].text += ' ' + lines[i].trim();
        i++;
      }
      out.push(listHtml(items));
    } else if (/^> ?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^> ?/.test(lines[i])) quote.push(lines[i++].replace(/^> ?/, ''));
      out.push(`<blockquote>${inline(quote.join(' '))}</blockquote>`);
    } else if (/^---+\s*$/.test(line)) {
      out.push('<hr>');
      i++;
    } else if (line.trim() === '') {
      i++;
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() !== '' && !/^(#{1,6} |```|\||\s*([-*]|\d+\.) |> ?)/.test(lines[i])) para.push(lines[i++].trim());
      out.push(`<p>${inline(para.join(' '))}</p>`);
    }
  }
  return out.join('\n');
}

function build(name) {
  const source = SOURCES[name];
  if (!source) throw new Error(`Unknown document: ${name}`);
  const text = fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, '');
  const title = (text.match(/^# (.+)$/m) || [, name])[1];
  // Images are referenced relative to the Markdown file, so the HTML sits beside a <base> pointing there.
  const base = pathToFileURL(path.dirname(source) + path.sep).href;
  const htmlPath = path.join(ROOT, `${name}.html`);
  fs.writeFileSync(htmlPath, `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><base href="${base}"><title>${escapeHtml(title)}</title><style>${CSS}</style></head><body>${markdownToHtml(text)}</body></html>`, 'utf8');
  const browser = BROWSERS.find((candidate) => fs.existsSync(candidate));
  if (!browser) throw new Error('No Edge/Chrome found; set DAILY_BROWSER.');
  const pdfPath = path.join(ROOT, `${name}.pdf`);
  const profile = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'daily-pdf-'));
  execFileSync(browser, ['--headless', '--disable-gpu', '--no-first-run', '--allow-file-access-from-files', `--user-data-dir=${profile}`,
    '--no-pdf-header-footer', `--print-to-pdf=${pdfPath}`, pathToFileURL(htmlPath).href], { stdio: 'ignore', timeout: 60000 });
  fs.rmSync(profile, { recursive: true, force: true });
  console.log(`Built ${name}: ${path.relative(process.cwd(), htmlPath)}, ${path.relative(process.cwd(), pdfPath)}`);
}

const names = process.argv.slice(2);
for (const name of names.length ? names : ['PROMPTS']) build(name);
