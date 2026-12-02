// Created: 2026-12-02 22:47:19
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = __dirname;
const app = path.resolve(root, '..');
const source = path.join(root, 'src');
const output = path.join(root, 'dist');
const inventory = [];
function put(name, body) {
  const target = path.resolve(output, name);
  if (!target.startsWith(path.resolve(output) + path.sep)) throw new Error('Invalid package path');
  fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, body); inventory.push(name);
}
function copy(from, name) { put(name, fs.readFileSync(from)); }
for (const name of ['slides.css','slides.js']) copy(path.join(source,name),name);
const rehearsal = fs.readFileSync(path.join(root,'REHEARSAL.md'),'utf8');
const speeches = new Map();
for (const block of rehearsal.split(/^## /m).slice(1)) {
  const number = /^([0-9]{2})\s/.exec(block);
  const speech = /발표 원고:\s*([\s\S]*?)(?=\n\n조작:|$)/.exec(block);
  if (number && speech) speeches.set(Number(number[1]),speech[1].trim());
}
let slideIndex = 0;
const slideSource = fs.readFileSync(path.join(source,'index.html'),'utf8').replace(/data-title="([^"]+)" data-note="([^"]*)"/g,(match,title,note) => {
  const text = speeches.get(++slideIndex) || note;
  return `data-title="${title}" data-note="${text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')}"`;
});
if (speeches.size !== 12 || slideIndex !== 12) throw new Error('All 12 slides need rehearsal notes.');
put('index.html',slideSource);
for (const name of ['REHEARSAL','Q_AND_A','PRESENTATION_CHECKLIST']) {
  const text = fs.readFileSync(path.join(root,name+'.md'),'utf8').replace(/^<!--.*?-->\s*/,'').replace(/^#{1,3}\s+/gm,'');
  put(name+'.txt',text);
}
const notes = [...slideSource.matchAll(/data-title="([^"]+)" data-note="([^"]+)"/g)].map((match,index) => `${index+1}. ${match[1]}\n${match[2]}\n`).join('\n');
put('PRESENTER_NOTES.txt','DAILY 발표 메모\n\n'+notes);
for (const name of ['home.png','daily.png','stats.png']) {
  const preferred = path.join(source,'assets',name);
  copy(fs.existsSync(preferred) ? preferred : path.join(app,'evidence','mobile-stats.png'),`assets/${name}`);
}
for (const name of ['FINAL_REPORT.pdf','WEEKLY_PLAN.pdf','FINAL_REPORT.docx','WEEKLY_PLAN.docx']) copy(path.join(app,'report',name),`docs/${name}`);
let html = fs.readFileSync(path.join(app,'index.html'),'utf8');
html = html.replace(/<link\s+rel="(?:manifest|apple-touch-icon)"[^>]*>/g,'');
html = html.replace('<script src="config.js"></script>', '<script src="config.js"></script>\n<script src="demo-data.js"></script>');
html = html.replace('<script src="script.js"></script>', '<script src="script.js"></script>\n<script src="demo-controller.js"></script>');
html = html.replace('</head>', `<style>
body{padding-top:100px}.demo-banner{position:fixed;z-index:100;top:0;left:0;right:0;padding:9px 12px;background:#263d30;color:#fff;font-size:11px;line-height:1.5}.demo-banner strong,.demo-banner span{display:block}.demo-banner span{color:#d2dfbf}.demo-banner div{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.demo-banner button{border:1px solid #779169;border-radius:10px;background:transparent;color:white;font-size:10px;padding:5px 7px;cursor:pointer}.app{margin-top:0}.demo-banner~.modal-overlay{padding-top:108px}.demo-banner~.ai-panel{max-height:calc(100dvh - 225px)}.app-status{font-size:10px}
</style></head>`);
put('demo/index.html',html);
put('demo/script.js',fs.readFileSync(path.join(app,'script.js'),'utf8').replaceAll('pbl_timetracker_','daily_presentation_demo_'));
copy(path.join(app,'style.css'),'demo/style.css'); copy(path.join(app,'sync.js'),'demo/sync.js'); copy(path.join(app,'icon.svg'),'demo/icon.svg');
put('demo/config.js','// Created: 2026-12-02 22:47:19\nwindow.APP_CONFIG = {cloudSync:false};\n');
put('demo/pwa.js',"// Created: 2026-12-02 22:47:19\nwindow.DailyPWA = {initialize: ({status}) => {status.textContent='발표용 예시에서는 설치·서버 동기화를 실행하지 않습니다.';}};\n");
for (const name of ['demo-data.js','demo-controller.js']) copy(path.join(source,name),`demo/${name}`);
put('START_PRESENTATION.bat',':: Created: 2026-12-02 22:47:19\r\n@echo off\r\nstart "" "%~dp0index.html"\r\n');
put('README.txt',`DAILY HTML 발표 패키지

1. ZIP 전체를 폴더에 압축 해제합니다. ZIP 안에서 바로 실행하지 마세요.
2. index.html을 Chrome 또는 Edge에서 엽니다. Windows에서는 START_PRESENTATION.bat도 사용할 수 있습니다.
3. PowerPoint, Node.js, Python, API 키, 인터넷 연결 없이 슬라이드와 예시 시연이 동작합니다.

조작: ← → / Space / PageUp / PageDown, Home / End
O 목차 · N 발표 메모 · T 타이머 · F 전체 화면 (또는 브라우저 F11)
슬라이드 6의 시연 화면을 누른 뒤에는 화면 밖의 이전·다음 버튼으로 이동하세요.
글자 입력 중에는 슬라이드 키보드 이동을 중단합니다.

시연: 슬라이드 6 또는 demo/index.html
- 발표용 예시 데이터를 별도 저장소에 구성했습니다.
- 직접 추가·수정·삭제 취소·통계 계산은 앱 코드를 사용합니다.
- AI는 ‘예시 문장 넣기’의 고정된 모의 응답입니다. 실제 AI 추론이 아닙니다.
- 실제 계정·DB·외부 API에 연결하지 않습니다. 예시 초기화는 예시 저장소만 지웁니다.
- 브라우저가 로컬 저장을 막는 경우 예시 기록은 메모리에서 동작합니다.

실제 웹앱: https://daily-time-tracker-vc.wry-note-9469.chatgpt.site
인터넷과 본인 ChatGPT 로그인이 필요합니다. 실제 AI는 기기별 OpenRouter 키가 필요합니다.

백업: DAILY_SLIDES.pdf(발표용), docs/FINAL_REPORT.pdf(결과보고서), docs/WEEKLY_PLAN.pdf(운영계획서)
편집용 Word 파일도 docs 폴더에 포함했습니다.
발표 준비: REHEARSAL.txt(약 6분 원고), Q_AND_A.txt(예상 질문), PRESENTATION_CHECKLIST.txt(당일 점검표)
발표 자료를 옮길 때는 폴더 전체를 함께 옮겨야 합니다.
`);
const backup = path.join(root,'DAILY_SLIDES.pdf');
if (fs.existsSync(backup)) copy(backup,'DAILY_SLIDES.pdf');
fs.writeFileSync(path.join(root,'package-files.json'),JSON.stringify(inventory,null,2)+'\n');
const archive = path.join(root,'DAILY_PRESENTATION.zip');
const python = `import json,sys,zipfile,pathlib\nroot=pathlib.Path(sys.argv[1])\nwith zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as z:\n for name in json.loads(sys.argv[3]):\n  z.write(root/name,'DAILY_PRESENTATION/'+name)\n`;
const result = spawnSync('python',['-c',python,output,archive,JSON.stringify(inventory)],{encoding:'utf8'});
if (result.status !== 0) throw new Error(result.stderr || 'ZIP creation failed');
console.log(JSON.stringify({entry:path.join(output,'index.html'),archive,files:inventory.length}));
