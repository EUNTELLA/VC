// Created: 2026-12-02 22:47:19
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {spawn,execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const sockets=[];
async function connect(url){
  const socket=new WebSocket(url);sockets.push(socket);await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));let id=0;const pending=new Map();
  socket.addEventListener('message',event=>{const message=JSON.parse(event.data);const item=pending.get(message.id);if(item){clearTimeout(item.timer);pending.delete(message.id);message.error?item.reject(Error(JSON.stringify(message.error))):item.resolve(message.result)}});
  socket.addEventListener('close',()=>{for(const item of pending.values()){clearTimeout(item.timer);item.reject(Error('Browser closed'));}pending.clear();});
  return(method,params={})=>new Promise((resolve,reject)=>{const next=++id;const timer=setTimeout(()=>{pending.delete(next);reject(Error('Browser timeout: '+method))},20000);pending.set(next,{resolve,reject,timer});socket.send(JSON.stringify({id:next,method,params}));});
}
async function evaluate(send,expression,contextId){const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,...(contextId?{contextId}:{})});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;}
async function until(fn,label){for(let i=0;i<100;i++){try{if(await fn())return;}catch(error){}await wait(100);}throw Error('Timed out: '+label);}

(async()=>{
  const root=__dirname;const previewRoot=path.resolve(root,'../../../sites/.daily-preview');fs.mkdirSync(previewRoot,{recursive:true});
  const artifacts=fs.mkdtempSync(path.join(previewRoot,'presentation-'));
  const extracted=path.join(artifacts,'다른 PC 발표 폴더');
  execFileSync('python',['-c','import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',path.join(root,'DAILY_PRESENTATION.zip'),extracted]);
  const entry=path.join(extracted,'DAILY_PRESENTATION/index.html');
  const executable=process.env.DAILY_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const profile=path.join(artifacts,'profile');
  const processHandle=spawn(executable,['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let browser;
  try{
    let port;for(let i=0;i<100;i++){try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];if(port)break;}catch(error){}await wait(100)}if(!port)throw Error('Browser unavailable');
    const version=await(await fetch(`http://127.0.0.1:${port}/json/version`)).json();browser=await connect(version.webSocketDebuggerUrl);
    async function page(url,width=1440,height=900){const target=await browser('Target.createTarget',{url:'about:blank'});const pages=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();const send=await connect(pages.find(page=>page.id===target.targetId).webSocketDebuggerUrl);await send('Page.enable');await send('Network.enable');await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});await send('Page.navigate',{url});return send;}
    const send=await page(pathToFileURL(entry).href);
    await until(()=>evaluate(send,'document.querySelectorAll(".slide").length === 12 && document.getElementById("overview-list").children.length === 12'),'deck startup');
    const overflow=[];
    for(let index=1;index<=12;index++){
      await evaluate(send,`location.hash='${index}'`);await wait(80);
      const dimensions=await evaluate(send,'(()=>{const slide=document.querySelector(".slide.is-active");return {height:slide.clientHeight,scroll:slide.scrollHeight,width:slide.clientWidth,scrollWidth:slide.scrollWidth}})()');
      if(dimensions.scroll>dimensions.height+3||dimensions.scrollWidth>dimensions.width+3)overflow.push({slide:index,...dimensions});
    }
    assert.deepEqual(overflow,[],'Slides must fit the projector viewport');
    await evaluate(send,'location.hash="1"');await wait(60);
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight'});
    assert.equal(await evaluate(send,'location.hash'),'#2');
    await evaluate(send,'document.getElementById("overview-open").click()');assert.equal(await evaluate(send,'document.getElementById("overview").open'),true);
    await evaluate(send,'document.querySelectorAll("#overview-list button")[5].click()');await wait(80);
    await evaluate(send,'document.getElementById("notes-open").click()');assert.match(await evaluate(send,'document.getElementById("notes-text").textContent'),/모의/);await evaluate(send,'document.getElementById("notes").close()');
    const frameTree=await send('Page.getFrameTree');const frame=frameTree.frameTree.childFrames.find(child=>child.frame.url.includes('/demo/index.html')).frame.id;
    const demo=async expression=>{const world=await send('Page.createIsolatedWorld',{frameId:frame,worldName:'presentation-check'});return evaluate(send,expression,world.executionContextId);};
    await until(()=>demo('Boolean(document.querySelector(".demo-banner"))'),'offline demo startup');
    await demo('document.getElementById("demo-stats").click()');
    assert.equal(await demo('document.querySelector(".stat-value").textContent'),'12시간');
    assert.equal(await demo('document.querySelectorAll(".stat-value")[1].textContent'),'11시간');
    await demo('document.getElementById("demo-example").click();document.getElementById("submit-btn").click()');
    await until(()=>demo('document.querySelectorAll(".activity-card").length === 5'),'mock AI playback');
    await demo('document.getElementById("ai-fab").click();document.getElementById("manual-entry-btn").click();document.getElementById("entry-title-input").value="다른 로컬의 직접 기록";document.getElementById("entry-start-input").value="08:00";document.getElementById("entry-end-input").value="08:30";document.getElementById("entry-form").requestSubmit()');
    await until(()=>demo('document.querySelectorAll(".activity-card").length === 6'),'manual entry');
    await demo('(()=>{const card=[...document.querySelectorAll(".activity-card")].find(card=>card.textContent.includes("다른 로컬의 직접 기록"));card.querySelector(".activity-edit").click();document.getElementById("entry-title-input").value="수정한 로컬 기록";document.getElementById("entry-form").requestSubmit()})()');
    assert.equal(await demo('[...document.querySelectorAll(".activity-card")].some(card=>card.textContent.includes("수정한 로컬 기록"))'),true);
    await demo('(()=>{const card=[...document.querySelectorAll(".activity-card")].find(card=>card.textContent.includes("수정한 로컬 기록"));card.querySelector(".activity-delete").click();document.getElementById("undo-btn").click()})()');
    assert.equal(await demo('document.querySelectorAll(".activity-card").length'),6);
    await demo('localStorage.setItem("pbl_timetracker_sentinel","keep-live");document.getElementById("demo-reset").click()');await wait(400);
    await until(()=>demo('document.querySelectorAll(".activity-card").length === 4'),'demo reset');
    assert.equal(await demo('localStorage.getItem("pbl_timetracker_sentinel")'),'keep-live');
    await evaluate(send,'location.hash="7"');await wait(60);await evaluate(send,'document.getElementById("overlap-toggle").click()');assert.equal(await evaluate(send,'document.getElementById("union-time").textContent'),'3시간');
    await evaluate(send,'location.hash="8"');await wait(60);await evaluate(send,'document.getElementById("network-toggle").click();document.getElementById("edit-a").click();document.getElementById("edit-b").click();document.getElementById("network-toggle").click()');assert.equal(await evaluate(send,'document.getElementById("conflict-actions").hidden'),false);await evaluate(send,'document.getElementById("keep-a").click()');assert.equal(await evaluate(send,'document.getElementById("device-b").textContent'),'A가 바꾼 기록');
    const capture=await page(pathToFileURL(path.join(extracted,'DAILY_PRESENTATION/demo/index.html')).href,430,940);
    await until(()=>evaluate(capture,'Boolean(document.querySelector(".demo-banner"))'),'capture demo');
    fs.mkdirSync(path.join(root,'src/assets'),{recursive:true});
    for(const view of ['home','daily','stats']){
      await evaluate(capture,`document.querySelector('.demo-banner').style.display='none';document.body.style.paddingTop='0';document.getElementById('demo-${view}').click()`);await wait(100);
      const image=await capture('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(root,'src/assets',`${view}.png`),Buffer.from(image.data,'base64'));
    }
    execFileSync(process.execPath,[path.join(root,'build_pack.cjs')],{stdio:'pipe'});
    await send('Page.navigate',{url:pathToFileURL(path.join(root,'dist/index.html')).href});await until(()=>evaluate(send,'document.getElementById("overview-list").children.length === 12'),'final deck');
    for(const [name,index] of [['cover',1],['screens',5],['demo',6],['validation',9]]){
      await evaluate(send,`location.hash='${index}'`);await wait(180);const image=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(artifacts,`${name}.png`),Buffer.from(image.data,'base64'));
    }
    await evaluate(send,'location.hash="1"');
    const pdf=await send('Page.printToPDF',{printBackground:true,preferCSSPageSize:true,displayHeaderFooter:false});fs.writeFileSync(path.join(root,'DAILY_SLIDES.pdf'),Buffer.from(pdf.data,'base64'));
    execFileSync(process.execPath,[path.join(root,'build_pack.cjs')],{stdio:'pipe'});
    console.log(JSON.stringify({passed:true,slides:12,offlineFileURL:true,unicodePath:true,scenarios:['navigation','overview and notes','mock AI playback','manual entry/edit/delete undo','time union','sync explanation model','isolated demo reset'],artifacts,archive:path.join(root,'DAILY_PRESENTATION.zip')}));
  }finally{if(browser)await browser('Browser.close').catch(()=>{});sockets.forEach(socket=>socket.close());processHandle.kill();}
})().catch(error=>{console.error(error.message);process.exitCode=1});
