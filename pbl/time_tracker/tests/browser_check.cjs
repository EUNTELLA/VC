// Created: 2026-12-02 22:11:09
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { startPreview } = require('./preview_server.cjs');
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const sockets = [];

async function connect(url) {
  const socket = new WebSocket(url); sockets.push(socket);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  let nextId = 0; const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data); const waiter = pending.get(message.id);
    if (waiter) { clearTimeout(waiter.timer); pending.delete(message.id); message.error ? waiter.reject(new Error(JSON.stringify(message.error))) : waiter.resolve(message.result); }
  });
  socket.addEventListener('close', () => { for (const waiter of pending.values()) { clearTimeout(waiter.timer); waiter.reject(new Error('Browser closed')); } pending.clear(); });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Browser command timed out: ${method}`)); }, 20000);
    pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
  });
}

async function until(device, expression) {
  for (let attempt = 0; attempt < 150; attempt++) {
    try { if (await device.evaluate(expression)) return; } catch (error) {}
    await pause(100);
  }
  throw new Error(`Browser assertion timed out: ${expression}`);
}

async function input(device, id, value) {
  await device.evaluate(`(() => { const element = document.getElementById(${JSON.stringify(id)}); element.value = ${JSON.stringify(value)}; element.dispatchEvent(new Event('input', {bubbles:true})); })()`);
}

async function run() {
  const executable = [process.env.DAILY_BROWSER, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome']
    .find(candidate => candidate && fs.existsSync(candidate));
  if (!executable) throw new Error('Set DAILY_BROWSER to a Chromium browser executable.');
  const root = path.resolve(__dirname, '../../../sites/.daily-preview'); fs.mkdirSync(root, { recursive: true });
  const artifacts = fs.mkdtempSync(path.join(root, 'stability-'));
  const profile = path.join(artifacts, 'profile');
  const preview = await startPreview();
  const processHandle = spawn(executable, ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let browser;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let attempt = 0; attempt < 80 && !fs.existsSync(portFile); attempt++) await pause(100);
    if (!fs.existsSync(portFile)) throw new Error('Headless browser did not start.');
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    browser = await connect(version.webSocketDebuggerUrl);
    async function device(width) {
      const context = await browser('Target.createBrowserContext');
      const target = await browser('Target.createTarget', { url: 'about:blank', browserContextId: context.browserContextId });
      const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const send = await connect(pages.find(page => page.id === target.targetId).webSocketDebuggerUrl);
      await send('Emulation.setDeviceMetricsOverride', { width, height: 940, deviceScaleFactor: 1, mobile: true });
      await send('Network.enable');
      const evaluate = async expression => {
        const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
      };
      await send('Page.navigate', { url: preview.origin });
      return { send, evaluate };
    }
    const a = await device(430);
    await until(a, 'typeof syncClient !== "undefined" && syncClient && syncClient.state.owner && !syncClient.running');
    await a.evaluate('setAppView("daily"); selectDate("2026-11-25"); document.getElementById("ai-fab").click(); document.getElementById("timer-entry-btn").click()');
    assert.equal(await a.evaluate('document.getElementById("timer-date-input").value'), '2026-11-25');
    await a.evaluate('document.querySelector("input[name=timer-mode][value=pomodoro]").click()');
    for (const [index, focus, rest] of [[0, 10, 2], [1, 15, 3], [2, 20, 5], [3, 25, 5], [4, 45, 10], [5, 50, 10]]) {
      await a.evaluate(`document.querySelectorAll(".timer-preset")[${index}].click()`);
      assert.deepEqual(await a.evaluate('[Number(els.timerFocusInput.value), Number(els.timerBreakInput.value)]'), [focus, rest]);
      assert.equal(await a.evaluate('document.querySelectorAll(".timer-preset[aria-pressed=true]").length'), 1);
    }
    await input(a, 'timer-focus-input', '18');
    assert.equal(await a.evaluate('document.querySelectorAll(".timer-preset[aria-pressed=true]").length'), 0);
    await a.evaluate('document.querySelectorAll(".timer-preset")[3].click()');
    const timerShot = await a.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifacts, 'timer-templates.png'), Buffer.from(timerShot.data, 'base64'));
    await input(a, 'timer-date-input', '');
    await a.evaluate('document.getElementById("timer-setup").requestSubmit()');
    assert.equal(await a.evaluate('readTimer()'), null);
    assert.match(await a.evaluate('els.timerError.textContent'), /날짜/);
    await input(a, 'timer-date-input', '2026-11-25');
    await a.evaluate('document.getElementById("timer-setup").requestSubmit()');
    assert.equal(await a.evaluate('readTimer().recordDate'), '2026-11-25');
    assert.match(await a.evaluate('els.timerRunDate.textContent'), /2026-11-25/);
    const readDial = (phase, seconds, paused = false) => a.evaluate(`(() => {
      const state = readTimer();
      state.phase = ${JSON.stringify(phase)};
      state.phaseStartedAt = state.startedAt;
      state.pausedAt = ${paused ? `state.startedAt + ${seconds * 1000}` : 'null'};
      renderTimer(state, state.startedAt + ${(seconds + (paused ? 90 : 0)) * 1000});
      return [els.timerClock.textContent, els.timerDial.style.getPropertyValue('--remaining'), els.timerDial.dataset.phase, els.timerDial.dataset.paused];
    })()`);
    assert.deepEqual(await readDial('focus', 0), ['25:00', '100%', 'focus', 'false']);
    assert.deepEqual(await readDial('focus', 750), ['12:30', '50%', 'focus', 'false']);
    assert.deepEqual(await readDial('focus', 750, true), ['12:30', '50%', 'focus', 'true']);
    assert.deepEqual(await readDial('break', 60), ['04:00', '80%', 'break', 'false']);
    await a.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 740, deviceScaleFactor: 1, mobile: true });
    assert.equal(await a.evaluate('document.documentElement.scrollWidth <= innerWidth && els.timerDial.clientWidth === els.timerDial.clientHeight'), true);
    await a.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 940, deviceScaleFactor: 1, mobile: true });
    await readDial('focus', 420);
    assert.match(await a.evaluate('els.timerRunDate.textContent'), /2026-11-25/);
    const dialShot = await a.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifacts, 'pomodoro-dial.png'), Buffer.from(dialShot.data, 'base64'));
    await a.evaluate('window.__beforeTimerReload = true');
    await a.send('Page.reload');
    await until(a, '!window.__beforeTimerReload && typeof syncClient !== "undefined" && syncClient && !syncClient.running');
    assert.equal(await a.evaluate('els.appRoot.dataset.view'), 'home');
    assert.equal(await a.evaluate('els.timerBar.getClientRects().length'), 0);
    assert.match(await a.evaluate('els.homeTimerClock.textContent'), /^\d{2}:\d{2}$/);
    assert.equal(await a.evaluate('els.homeTimerClock.getClientRects().length > 0'), true);
    await a.evaluate('setAppStatus("동기화 완료", "ready")');
    assert.equal(await a.evaluate('els.appStatus.getClientRects().length'), 0);
    await a.evaluate('setAppStatus("동기화 충돌", "conflict")');
    assert.equal(await a.evaluate('els.appStatus.getClientRects().length > 0'), true);
    await a.evaluate('setAppStatus("동기화 완료", "ready")');
    assert.equal(await a.evaluate('document.querySelector(".home-focus").open'), false);
    await a.evaluate('document.getElementById("home-timer-btn").click()');
    assert.equal(await a.evaluate('readTimer().recordDate'), '2026-11-25');
    await a.evaluate('document.getElementById("timer-cancel-btn").click(); closeTimerModal(); selectDate(todayDateStr()); setAppView("home")');
    assert.equal(await a.evaluate('document.querySelectorAll(".focus-art, .focus-mark").length'), 0);
    const homeShot = await a.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifacts, 'compact-home-cards.png'), Buffer.from(homeShot.data, 'base64'));
    await a.evaluate('document.getElementById("ai-fab").click(); document.getElementById("manual-entry-btn").click()');
    await input(a, 'entry-title-input', '새로고침 뒤에도 이어 쓰는 초안');
    await a.evaluate('document.getElementById("entry-close-btn").click()');
    await a.send('Page.reload');
    await until(a, 'typeof syncClient !== "undefined" && syncClient && !syncClient.running');
    await a.evaluate('document.getElementById("ai-fab").click(); document.getElementById("manual-entry-btn").click()');
    assert.equal(await a.evaluate('document.getElementById("entry-title-input").value'), '새로고침 뒤에도 이어 쓰는 초안');
    await input(a, 'entry-title-input', '자정 경유 기록');
    await input(a, 'entry-start-input', '23:00'); await input(a, 'entry-end-input', '07:00');
    await a.evaluate('document.getElementById("entry-form").requestSubmit()');
    await until(a, 'document.querySelectorAll(".activity-card").length === 1');
    assert.match(await a.evaluate('document.querySelector(".activity-detail").textContent'), /8시간/);
    assert.match(await a.evaluate('document.querySelector(".activity-clock").textContent'), /다음 날/);
    await a.evaluate('syncClient.sync()'); await until(a, '!syncClient.running && syncClient.pending.size === 0');
    await until(a, 'navigator.serviceWorker.controller !== null');

    const b = await device(360);
    await until(b, 'typeof syncClient !== "undefined" && syncClient && !syncClient.running && document.querySelectorAll(".activity-card").length === 1');
    await a.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await a.send('Page.reload');
    await until(a, 'typeof syncClient !== "undefined" && syncClient && document.querySelectorAll(".activity-card").length === 1');
    await a.evaluate('document.getElementById("nav-daily").click(); document.querySelector(".activity-edit").click()');
    await input(a, 'entry-title-input', '기기 A 오프라인 수정');
    await a.evaluate('document.getElementById("entry-form").requestSubmit()');
    await b.evaluate('document.getElementById("nav-daily").click(); document.querySelector(".activity-edit").click()');
    await input(b, 'entry-title-input', '기기 B 수정');
    await b.evaluate('document.getElementById("entry-form").requestSubmit(); syncClient.sync()');
    await until(b, '!syncClient.running && syncClient.pending.size === 0');
    await a.send('Page.reload');
    await until(a, 'typeof syncClient !== "undefined" && syncClient && document.querySelector(".activity-title")?.textContent === "기기 A 오프라인 수정"');
    await a.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await a.evaluate('syncClient.sync()'); await until(a, '!syncClient.running && syncClient.conflicts.size > 0');
    await a.evaluate('document.getElementById("nav-menu").click()');
    let shot = await a.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(artifacts, 'sync-conflict.png'), Buffer.from(shot.data, 'base64'));
    await a.evaluate('window.confirm = () => true; document.getElementById("nav-menu").click(); document.getElementById("sync-use-local-btn").click()');
    await until(a, '!syncClient.running && syncClient.pending.size === 0 && syncClient.conflicts.size === 0');
    await b.evaluate('syncClient.sync()'); await until(b, '!syncClient.running');
    assert.equal(await b.evaluate('document.querySelector(".activity-title").textContent'), '기기 A 오프라인 수정');
    assert.equal(await a.evaluate('Boolean(localStorage.getItem("pbl_timetracker_sync_recovery"))'), true);

    await a.evaluate('document.getElementById("nav-daily").click(); document.querySelector(".activity-delete").click(); document.getElementById("undo-btn").click()');
    assert.equal(await a.evaluate('document.querySelectorAll(".activity-card").length'), 1);
    await a.evaluate('document.querySelector(".activity-edit").click()');
    await input(a, 'entry-title-input', '업데이트에도 보관되는 작성 초안');
    shot = await a.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(artifacts, 'mobile-editor.png'), Buffer.from(shot.data, 'base64'));
    await a.evaluate('document.getElementById("entry-close-btn").click(); document.getElementById("nav-menu").click()');
    preview.bumpWorker();
    await a.evaluate('navigator.serviceWorker.getRegistration().then(registration => registration.update())');
    await until(a, '!document.getElementById("update-app-btn").classList.contains("hidden")');
    assert.equal(await a.evaluate('els.updateAppBtn.closest("details").open'), true);
    shot = await a.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(artifacts, 'pwa-update.png'), Buffer.from(shot.data, 'base64'));
    await a.evaluate('window.__beforeUpdateMarker = true; document.getElementById("update-app-btn").click()');
    await until(a, 'typeof window.__beforeUpdateMarker === "undefined" && typeof syncClient !== "undefined" && syncClient && document.getElementById("entry-overlay").classList.contains("hidden")');
    await a.evaluate('document.getElementById("nav-daily").click(); document.querySelector(".activity-edit").click()');
    assert.equal(await a.evaluate('document.getElementById("entry-title-input").value'), '업데이트에도 보관되는 작성 초안');
    await a.evaluate('document.getElementById("entry-close-btn").click(); document.getElementById("search-open-btn").click()');
    await input(a, 'search-query', '오프라인'); await a.evaluate('document.getElementById("search-form").requestSubmit()');
    assert.equal(await a.evaluate('document.querySelectorAll(".search-result").length'), 1);
    await a.evaluate('document.getElementById("search-close-btn").click(); document.getElementById("nav-stats").click()');
    assert.equal(await a.evaluate('document.querySelectorAll(".stat-card").length'), 4);
    await a.evaluate(`(() => {
      const fixtures = [
        ['2026-11-09', [['study', '전공 복습', '09:00', '11:00'], ['work', '팀 회의', '13:00', '14:30']]],
        ['2026-11-11', [['study', '과제 정리', '09:00', '12:00'], ['exercise', '러닝', '18:00', '19:00']]],
        ['2026-11-12', [['work', '발표 준비', '10:00', '13:30'], ['rest', '독서', '15:00', '16:30'], ['exercise', '산책', '17:00', '17:30']]],
        ['2026-11-13', [['study', '주간 복습', '10:00', '11:30'], ['work', '문서 정리', '12:00', '13:30']]],
        ['2026-11-14', [['rest', '영화 보기', '19:00', '21:00']]]
      ];
      fixtures.forEach(([date, entries]) => localStorage.setItem(entriesStorageKey(date), JSON.stringify(entries.map(([category, title, startTime, endTime], i) => ({
        id: date + '-chart-' + i, title, category, startTime, endTime, status: 'done', createdAt: new Date().toISOString()
      })))));
      selectDate('2026-11-12');
    })()`);
    assert.equal(await a.evaluate('els.weekChartLegend.children.length'), 4);
    assert.equal(await a.evaluate('els.weekChart.querySelectorAll(".chart-col").length'), 7);
    assert.equal(await a.evaluate('els.weekChart.querySelectorAll(".chart-col.is-selected .chart-segment").length'), 3);
    await a.evaluate('els.showMonthCalendar.click()');
    assert.equal(await a.evaluate('els.statsWeekPanel.hidden && !els.statsMonthPanel.hidden'), true);
    assert.match(await a.evaluate('els.monthPreviewList.textContent'), /발표 준비/);
    await a.evaluate('els.monthGrid.querySelector(\'[title^="2026-11-09 "]\').click()');
    assert.equal(await a.evaluate('els.appRoot.dataset.view'), 'stats');
    assert.match(await a.evaluate('els.monthPreviewList.textContent'), /전공 복습/);
    await a.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true });
    assert.equal(await a.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    await a.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 940, deviceScaleFactor: 1, mobile: true });
    const calendarShot = await a.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifacts, 'mobile-calendar.png'), Buffer.from(calendarShot.data, 'base64'));
    await a.evaluate('els.monthOpenDay.click()');
    assert.deepEqual(await a.evaluate('[els.appRoot.dataset.view, selectedDate]'), ['daily', '2026-11-09']);
    await a.evaluate('els.navStats.click(); els.showWeekStats.click()');
    const manifest = await a.send('Page.getAppManifest'); assert.equal(manifest.errors.length, 0);
    const cached = await a.evaluate('caches.keys().then(async names => (await Promise.all(names.map(async name => (await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname)))).flat())');
    assert.equal(cached.some(key => key.startsWith('/api/')), false);

    await b.evaluate(`writeRecord(entriesStorageKey(selectedDate), Array.from({length:120}, (_,index) => ({id:'stress-'+index,title:'긴 활동 제목과 모바일 줄바꿈 검증 '.repeat(4),category:'study',startTime:null,endTime:null,status:null,createdAt:new Date().toISOString()}))); render()`);
    assert.equal(await b.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    assert.equal(await b.evaluate('document.querySelectorAll(".todo-item").length'), 50);
    await b.evaluate('document.querySelector(".load-more-item button").click()');
    assert.equal(await b.evaluate('document.querySelectorAll(".todo-item").length'), 100);
    await b.evaluate('document.querySelector(".load-more-item button").click()');
    assert.equal(await b.evaluate('document.querySelectorAll(".todo-item").length'), 120);
    for (const [name, page] of [['mobile-stats', a], ['mobile-many-records', b]]) {
      const shot = await page.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(artifacts, `${name}.png`), Buffer.from(shot.data, 'base64'));
    }
    for (const width of [320, 768, 1280]) {
      await b.send('Emulation.setDeviceMetricsOverride', { width, height: 940, deviceScaleFactor: 1, mobile: true });
      assert.equal(await b.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    }
    await a.evaluate(`document.getElementById('ai-fab').click(); document.getElementById('ai-entry-btn').click();
      saveSettings({ apiKey: 'browser-test', model: DEFAULT_MODEL }); updateAiConnection();
      selectDate('2026-11-25'); callOpenRouter = () => new Promise(resolve => { window.finishAi = resolve; });`);
    await input(a, 'day-input', '9시부터 10시까지 공부했어');
    await a.evaluate('els.chatForm.requestSubmit()');
    assert.match(await a.evaluate('els.chatLog.textContent'), /정리하고 있어요/);
    await input(a, 'chat-date-input', '2026-11-26');
    await a.evaluate('els.chatDateInput.dispatchEvent(new Event("change"))');
    await input(a, 'day-input', '다음 날 초안');
    await a.evaluate(`window.finishAi({ entries: [{ title: '<공부>', category: 'study', startTime: '09:00', endTime: '10:00', status: 'done' }], reflection: { notes: '집중이 잘 됐다' } })`);
    await until(a, '!isSubmitting');
    assert.equal(await a.evaluate('els.dayInput.value'), '다음 날 초안');
    assert.equal(await a.evaluate('els.chatLog.textContent'), '');
    await a.evaluate('selectDate("2026-11-25")');
    assert.equal(await a.evaluate('els.dayInput.value'), '');
    assert.match(await a.evaluate('els.chatLog.textContent'), /<공부>.*집중이 잘 됐다/s);
    assert.equal(await a.evaluate('els.chatLog.querySelectorAll("li").length'), 1);
    await a.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 740, deviceScaleFactor: 1, mobile: true });
    assert.equal(await a.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    await a.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 940, deviceScaleFactor: 1, mobile: true });
    const chatShot = await a.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifacts, 'ai-chat.png'), Buffer.from(chatShot.data, 'base64'));
    await a.evaluate('els.chatLog.querySelector("button").click()');
    assert.equal(await a.evaluate('els.appRoot.dataset.view'), 'daily');
    assert.equal(await a.evaluate('selectedDate'), '2026-11-25');
    assert.equal(await a.evaluate('loadEntries(selectedDate).filter(entry => entry.title === "<공부>").length'), 1);
    await a.evaluate('els.navChat.click(); selectDate("2026-11-26")');
    assert.equal(await a.evaluate('els.dayInput.value'), '다음 날 초안');
    await a.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 740, deviceScaleFactor: 1, mobile: true });
    const actionLayout = `(() => {
      const button = els.aiFab.getBoundingClientRect();
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      return { button: [button.x, button.y, button.width, button.height], navWidth: nav.width, gap: nav.top - button.bottom };
    })()`;
    const chatAction = await a.evaluate(actionLayout);
    assert.deepEqual(chatAction.button.slice(2), [58, 58]);
    assert.equal(chatAction.navWidth, 290);
    assert.ok(chatAction.gap >= 8);
    await a.evaluate('els.navJournal.click(); els.aiFab.click()');
    const notesAction = await a.evaluate(actionLayout);
    assert.deepEqual(notesAction.button, chatAction.button);
    assert.equal(notesAction.navWidth, 212);
    assert.ok(notesAction.gap >= 8);
    assert.equal(await a.evaluate('els.aiFab.getAttribute("aria-expanded")'), 'true');
    assert.ok(await a.evaluate('els.aiFab.getBoundingClientRect().top - els.recordActions.getBoundingClientRect().bottom >= 8'));
    await a.evaluate('els.navChat.click()');
    assert.equal(await a.evaluate('els.aiFab.getAttribute("aria-expanded")'), 'false');
    await a.evaluate('els.aiFab.click(); els.manualEntryBtn.click()');
    assert.equal(await a.evaluate('els.entryOverlay.classList.contains("hidden")'), false);
    await a.evaluate('els.entryCloseBtn.click()');
    assert.equal(await a.evaluate('els.dayInput.value'), '다음 날 초안');
    await a.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 940, deviceScaleFactor: 1, mobile: true });
    await a.evaluate('els.navMenu.click(); syncClient.user.authProvider = "google"; renderAccountActions()');
    assert.equal(await a.evaluate('els.accountAccess.open || els.exportBtn.closest("details").open'), false, 'Account and backup settings start collapsed');
    assert.equal(await a.evaluate('els.accountAccess.classList.contains("hidden")'), false);
    assert.equal(await a.evaluate('els.exportBtn.getClientRects().length'), 0, 'Backup is hidden until the user opens Data management');
    await a.evaluate('els.exportBtn.closest("details").querySelector("summary").click()');
    assert.equal(await a.evaluate('els.exportBtn.getClientRects().length > 0'), true);
    await a.evaluate('els.exportBtn.closest("details").querySelector("summary").click()');
    await a.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 740, deviceScaleFactor: 1, mobile: true });
    assert.equal(await a.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    await a.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 940, deviceScaleFactor: 1, mobile: true });
    const menuShot = await a.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifacts, 'compact-menu.png'), Buffer.from(menuShot.data, 'base64'));
    await a.evaluate('localStorage.setItem(dayMetaStorageKey(todayDateStr()), JSON.stringify({motto:"normal mode sentinel",notes:""}))');
    await a.send('Page.navigate', { url: `${preview.origin}/?demo=1&view=stats` });
    await until(a, 'typeof DEMO_MODE !== "undefined" && DEMO_MODE && els.appRoot.dataset.view === "stats"');
    assert.equal(await a.evaluate('syncClient === null && !loadSettings().apiKey && !CLOUD_SYNC_ENABLED'), true);
    assert.equal(await a.evaluate('els.demoBanner.classList.contains("hidden")'), false);
    assert.equal(await a.evaluate('summarizeWeek().recordedDays === 7 && loadGoals().study > 0'), true);
    assert.equal(await a.evaluate('(() => { const stats = summarizeWeek(); return stats.totalMinutes > stats.uniqueMinutes && stats.uniqueMinutes > stats.completedMinutes; })()'), true);
    assert.ok(await a.evaluate('els.weekChart.querySelectorAll(".chart-segment").length > 7'));
    assert.notEqual(await a.evaluate('loadDayMeta(todayDateStr()).motto'), 'normal mode sentinel');
    await a.evaluate('els.navDaily.click()');
    assert.equal(await a.evaluate('els.dailyPlanner.hidden'), false);
    assert.equal(await a.evaluate('els.plannerTaskCount.textContent'), '1/3 완료');
    assert.ok(await a.evaluate('els.plannerGrid.querySelectorAll(".planner-block").length >= 5'));
    await a.evaluate('els.navJournal.click()');
    assert.match(await a.evaluate('els.notesInput.value'), /SQL JOIN/);
    await a.evaluate('els.navHome.click()');
    assert.equal(await a.evaluate('els.homeTravel.classList.contains("hidden")'), true);
    assert.deepEqual(await a.evaluate(`Array.from(els.homeTasks.querySelectorAll('strong')).slice(0, 3).map(el => el.textContent)`),
      ['전공 수업', '팀플 리허설', '조별 과제']);
    assert.match(await a.evaluate('els.homeTasks.textContent'), /13:00–14:00.*14:40–15:10/);
    await a.evaluate('els.navDaily.click(); els.showScheduleList.click()');
    const gapLabels = await a.evaluate('Array.from(document.querySelectorAll(".gap-slot"), slot => slot.textContent)');
    assert.ok(gapLabels.some(label => label.includes('14:00–14:40 · 40분')));
    const tomorrow = await a.evaluate(`(() => {
      const date = dateFromKey(todayDateStr());
      date.setDate(date.getDate() + 1);
      return keyFromDate(date);
    })()`);
    await a.evaluate(`els.navStats.click(); els.showMonthCalendar.click();
      if (activeMonthKey() !== '${tomorrow.slice(0, 7)}') els.nextMonthBtn.click();
      els.monthGrid.querySelector('[title^="${tomorrow} "]').click();
      els.monthOpenDay.click(); els.aiFab.click(); els.manualEntryBtn.click();`);
    assert.equal(await a.evaluate('els.entryDateInput.value'), tomorrow);
    await input(a, 'entry-title-input', '교수님 상담');
    await input(a, 'entry-start-input', '14:00');
    await input(a, 'entry-end-input', '14:30');
    await a.evaluate('els.entryForm.requestSubmit()');
    assert.deepEqual(await a.evaluate(`(() => {
      const entry = loadEntries('${tomorrow}').find(record => record.title === '교수님 상담');
      return [entry.startTime, entry.endTime, entry.status];
    })()`), ['14:00', '14:30', null]);
    await a.evaluate('commitEntry({title:"샘플 기록 수정", date: todayDateStr(), category:"study", status:"done"})');
    assert.equal(await a.evaluate('loadEntries(todayDateStr()).some(entry => entry.title === "샘플 기록 수정")'), true);
    assert.equal(await a.evaluate('JSON.parse(localStorage.getItem(dayMetaStorageKey(todayDateStr()))).motto'), 'normal mode sentinel');
    assert.equal(await a.evaluate('localStorage.getItem(entriesStorageKey(todayDateStr()))?.includes("샘플 기록 수정") || false'), false);
    await a.evaluate('els.navChat.click(); els.dayInput.value = "시연 테스트"; updateSubmitEnabled()');
    assert.equal(await a.evaluate('els.submitBtn.disabled'), true);
    await a.send('Page.reload');
    await until(a, 'typeof DEMO_MODE !== "undefined" && DEMO_MODE && els.appRoot.dataset.view === "stats"');
    assert.equal(await a.evaluate('loadEntries(todayDateStr()).some(entry => entry.title === "샘플 기록 수정")'), false);
    const demoShot = await a.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifacts, 'demo-data.png'), Buffer.from(demoShot.data, 'base64'));
    await a.evaluate(`window.travelTestClock = new Date(2026, 11, 1, 14).getTime();
      Date.now = () => window.travelTestClock;
      selectDate('2026-12-01'); openEntryEditor();
      els.entryTravelDetails.querySelector('summary').click();`);
    await input(a, 'entry-title-input', '교수님 상담');
    await input(a, 'entry-start-input', '15:00');
    await input(a, 'entry-place-input', '학교');
    await input(a, 'entry-prepare-input', '15');
    await input(a, 'entry-travel-input', '30');
    assert.equal(await a.evaluate('els.entryTravelPreview.textContent'), '준비 14:15 · 출발 14:30 · 약속 15:00');
    await a.evaluate('els.entryForm.requestSubmit()');
    assert.match(await a.evaluate('document.querySelector(".travel-slot").textContent'), /14:15–15:00.*교수님 상담/);
    await a.evaluate('els.navHome.click()');
    assert.equal(await a.evaluate('els.homeTravelStatus.textContent'), '준비까지 15분');
    await a.evaluate('window.travelTestClock += 35 * 60000; document.dispatchEvent(new Event("visibilitychange"));');
    assert.equal(await a.evaluate('els.homeTravelStatus.textContent'), '지금 출발하면 15:05 도착 · 5분 늦어요');
    await a.evaluate('els.homeTravel.click(); document.querySelector(".travel-slot").click()');
    assert.equal(await a.evaluate('els.entryPlaceInput.value'), '학교');
    await a.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 740, deviceScaleFactor: 1, mobile: true });
    assert.equal(await a.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    await b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
    await b.evaluate(`kakaoTravelAvailable = true;
      window.kakaoChecks = { location: 0, denied: false };
      navigator.geolocation.getCurrentPosition = (success, failure) => {
        window.kakaoChecks.location++;
        if (window.kakaoChecks.denied) failure();
        else success({coords: {latitude: 37.55, longitude: 126.94}});
      };
      const originalFetchForRoutes = fetch;
      window.fetch = (url, options) => {
        if (url === '/api/travel/places') {
          const {query} = JSON.parse(options.body);
          const places = query === '서울역' ? [
            {name:'서울역 KTX', address:'봉래동', latitude:37.55, longitude:126.97},
            {name:'서울역 지하철', address:'동자동', latitude:37.56, longitude:126.98}
          ] : [{name:query, address:'마포구', latitude:37.55, longitude:126.94}];
          return Promise.resolve(Response.json({places}));
        }
        if (url === '/api/travel/estimate') {
          window.kakaoChecks.last = JSON.parse(options.body);
          return Promise.resolve(Response.json({minutes:35}));
        }
        return originalFetchForRoutes(url, options);
      };
      selectDate('2026-12-07'); openEntryEditor(); els.entryTravelDetails.open = true;`);
    await input(b, 'entry-title-input', '서울역 도착');
    await input(b, 'entry-start-input', '12:00');
    await input(b, 'entry-place-input', '서울역');
    await input(b, 'entry-prepare-input', '15');
    assert.equal(await b.evaluate('window.kakaoChecks.location'), 0);
    await b.evaluate('els.entryRouteCurrent.click()');
    await until(b, 'els.entryRouteChoices.children.length === 2');
    await b.evaluate('els.entryRouteChoices.firstElementChild.click()');
    await until(b, 'els.entryTravelInput.value === "35"');
    assert.equal(await b.evaluate('window.kakaoChecks.location'), 1);
    assert.equal(await b.evaluate('window.kakaoChecks.last.destination.longitude'), 126.97);
    assert.equal(await b.evaluate('els.entryTravelPreview.textContent'), '준비 11:00 · 출발 11:15 · 도착 목표 11:50 · 약속 12:00');
    await b.evaluate('window.kakaoChecks.denied = true; els.entryRouteCurrent.click()');
    await until(b, 'els.entryRouteOrigin.open && !els.entryRouteSearch.disabled');
    await input(b, 'entry-route-origin-input', '신촌역');
    await b.evaluate('els.entryRouteSearch.click()');
    await until(b, 'els.entryRouteStatus.textContent.includes("35분")');
    assert.equal(await b.evaluate('window.kakaoChecks.location'), 2);
    await b.evaluate('els.entryForm.requestSubmit()');
    const savedPlan = await b.evaluate('loadEntries("2026-12-07").find(entry => entry.title === "서울역 도착").travelPlan');
    assert.deepEqual(savedPlan, { place: '서울역 KTX', prepareMinutes: 15, travelMinutes: 35, bufferMinutes: 10 });
    await b.evaluate(`commitEntry({title:'전공 과제 제출', date:selectedDate, category:'study'});
      commitEntry({title:'발표 자료 검토', date:selectedDate, category:'work'});
      commitEntry({title:'전공 수업', date:selectedDate, category:'study', startTime:'09:10', endTime:'10:40'});
      commitEntry({title:'팀 회의', date:selectedDate, category:'work', startTime:'10:20', endTime:'11:20'});
      els.showPlanner.click();`);
    assert.equal(await b.evaluate('els.showPlanner.getAttribute("aria-pressed")'), 'true');
    assert.equal(await b.evaluate('els.scheduleList.hidden && els.plannerGrid.children.length === 24'), true);
    assert.equal(await b.evaluate('els.plannerTaskCount.textContent'), '0/2 완료');
    await b.evaluate('els.plannerTaskList.querySelector("input").click()');
    assert.equal(await b.evaluate('els.plannerTaskCount.textContent'), '1/2 완료');
    assert.equal(await b.evaluate('loadEntries(selectedDate).find(entry => entry.title === "전공 과제 제출").status'), 'done');
    const blockLabel = '.planner-block[aria-label^="전공 수업"]';
    assert.match(await b.evaluate(`document.querySelector(${JSON.stringify(blockLabel)}).style.left`), /^16\.666/);
    await b.evaluate(`document.querySelector(${JSON.stringify(blockLabel)}).click()`);
    assert.equal(await b.evaluate('els.entryStartInput.value'), '09:10');
    await b.evaluate('els.entryCloseBtn.click(); els.plannerAddTask.click()');
    assert.equal(await b.evaluate('els.entryStartInput.value'), '');
    await input(b, 'entry-title-input', '읽을 자료 확인');
    await b.evaluate('els.entryForm.requestSubmit()');
    assert.equal(await b.evaluate('els.plannerTaskCount.textContent'), '1/3 완료');
    await b.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 820, deviceScaleFactor: 1, mobile: true });
    assert.equal(await b.evaluate('document.documentElement.scrollWidth <= innerWidth && els.plannerGrid.clientWidth === els.plannerGrid.scrollWidth'), true);
    const plannerShot = await b.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifacts, 'mobile-planner.png'), Buffer.from(plannerShot.data, 'base64'));
    await b.evaluate('els.showScheduleList.click()');
    assert.equal(await b.evaluate('els.dailyPlanner.hidden && !els.scheduleList.hidden'), true);
    const report = { passed: true, browser: version.Browser, identity: 'synthetic local account', physicalDevicesTested: false,
      scenarios: ['isolated sample data and reset on reload', 'presentation demo gap and future appointment entry from the calendar', 'weekly stacked chart and calendar preview navigation', 'compact menu, backup disclosure and Google account actions', 'AI chat date isolation, result link and draft preservation', 'shared add button across notes and AI at 320px', 'timer selected date and reload', 'six pomodoro presets and custom duration', 'circular countdown, pause and break at mobile width', 'home timer shown once and routine sync notices hidden while conflicts remain visible', 'draft after reload', 'midnight full duration', 'two device sync', 'offline reload and edit', 'simultaneous conflict choice and recovery', 'delete undo', 'update preserves draft', 'search', 'manifest and API cache exclusion', '120 long-title records with pagination at 320/360/430/768/1280px', 'travel plan form, timeline, current time, and mobile layout', 'mock Kakao destination choice, location fallback, and arrival buffer', 'planner at 320px, task creation and completion, and exact-hour block editing'], artifacts };
    fs.writeFileSync(path.join(artifacts, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } finally {
    if (browser) await browser('Browser.close').catch(() => {});
    sockets.forEach(socket => socket.close()); processHandle.kill(); await preview.close();
  }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
