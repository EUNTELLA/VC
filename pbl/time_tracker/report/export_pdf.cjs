// Created: 2026-12-02 22:24:33
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const executable = process.env.DAILY_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const previewRoot = path.resolve(__dirname, '../../../sites/.daily-preview'); fs.mkdirSync(previewRoot, { recursive: true });
  const profile = fs.mkdtempSync(path.join(previewRoot, 'report-'));
  const browser = spawn(executable, ['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'], { windowsHide:true,stdio:'ignore' });
  let socket;
  try {
    const portFile=path.join(profile,'DevToolsActivePort');
    let port;
    for(let i=0;i<80;i++){try{port=fs.readFileSync(portFile,'utf8').split('\n')[0];if(port)break;}catch(error){}await pause(100);}
    if(!port) throw Error('Chrome did not start');
    const pages=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(pages.find(page=>page.type==='page').webSocketDebuggerUrl);
    await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
    let id=0;const pending=new Map();
    socket.addEventListener('message',event=>{const message=JSON.parse(event.data);if(pending.has(message.id)){const entry=pending.get(message.id);pending.delete(message.id);clearTimeout(entry.timer);message.error?entry.reject(Error(JSON.stringify(message.error))):entry.resolve(message.result);}});
    const send=(method,params={})=>new Promise((resolve,reject)=>{const index=++id;const timer=setTimeout(()=>{pending.delete(index);reject(Error('PDF export timeout'))},20000);pending.set(index,{resolve,reject,timer});socket.send(JSON.stringify({id:index,method,params}));});
    await send('Page.enable');
    for(const name of ['WEEKLY_PLAN','FINAL_REPORT']) {
      await send('Page.navigate',{url:pathToFileURL(path.join(__dirname,`${name}.html`)).href});
      for(let i=0;i<40;i++){await pause(100);const state=await send('Runtime.evaluate',{expression:'document.readyState',returnByValue:true});if(state.result.value==='complete')break;}
      await send('Runtime.evaluate',{expression:'document.fonts.ready.then(()=>true)',awaitPromise:true});
      const result=await send('Page.printToPDF',{printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:'<div style="font-size:8px;color:#657184;width:100%;text-align:center">DAILY PBL &nbsp;·&nbsp; <span class="pageNumber"></span> / <span class="totalPages"></span></div>',generateDocumentOutline:true});
      const filename=path.join(__dirname,`${name}.pdf`);fs.writeFileSync(filename,Buffer.from(result.data,'base64'));console.log(filename);
    }
    await send('Browser.close').catch(()=>{});
  } finally { if(socket)socket.close();browser.kill(); }
})().catch(error=>{console.error(error.message);process.exitCode=1});
