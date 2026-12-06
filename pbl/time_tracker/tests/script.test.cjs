// Created: 2026-12-02 01:09:11
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const frontend = path.join(__dirname, '..', 'frontend');

function createApp(initial = []) {
  const storage = new Map(initial);
  const context = vm.createContext({
    window: {},
    localStorage: {
      get length() { return storage.size; },
      key: (index) => [...storage.keys()][index] ?? null,
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    },
    setTimeout: () => 1,
    clearTimeout: () => {}
  });
  const source = fs.readFileSync(path.join(frontend, 'script.js'), 'utf8');
  vm.runInContext(source.replace(/init\(\);\s*$/, ''), context);
  vm.runInContext(`
    const fakeElement = () => {
      const classes = new Set(['hidden']);
      return {value: '', focus(){}, setAttribute(){}, classList: {
        add: (...values) => values.forEach(value => classes.add(value)),
        remove: (...values) => values.forEach(value => classes.delete(value)),
        contains: value => classes.has(value), toggle: (value, enabled) => enabled ? classes.add(value) : classes.delete(value)
      }};
    };
    ['dayInput', 'submitBtn', 'statusMessage', 'toast', 'aiFab', 'dateText',
     'entryEditorTitle', 'entryTitleInput', 'entryDateInput', 'entryCategoryInput', 'entryStartInput', 'entryEndInput',
     'entryStatusInput', 'entryError', 'entryDraftStatus', 'entryOverlay', 'recordActions',
     'entryPlaceInput', 'entryPrepareInput', 'entryTravelInput', 'entryBufferInput', 'entryTravelDetails', 'entryTravelPreview',
     'entryRouteCurrent', 'entryRouteOrigin', 'entryRouteOriginInput', 'entryRouteSearch', 'entryRouteStatus', 'entryRouteChoices'].forEach(key => els[key] = fakeElement());
    els.entryRouteChoices.replaceChildren = () => {};
    render = () => {};
    renderDayMeta = () => {};
    renderTemplates = () => {};
    selectedDate = '2026-12-01';
    els.dayInput.value = 'original input';
  `, context);
  return { context, storage, run: (code) => vm.runInContext(code, context) };
}

test('travel plan counts down against the current local clock', () => {
  const app = createApp();
  app.run(`const plan = { place: 'Campus', prepareMinutes: 15, travelMinutes: 30 };
    const timing = travelTiming('2026-12-01', { startTime: '15:00', travelPlan: plan });
    const at = (h, m) => new Date(2026, 11, 1, h, m).getTime();`);
  assert.equal(app.run("travelTimesText('2026-12-01', timing, plan)"), '준비 14:15 · 출발 14:30 · 약속 15:00');
  assert.equal(app.run('travelStatus(timing, plan, at(14, 0))'), '준비까지 15분');
  assert.equal(app.run('travelStatus(timing, plan, at(14, 20))'), '준비할 시간 · 출발까지 10분');
  assert.equal(app.run('travelStatus(timing, plan, at(14, 30))'), '지금 출발할 시간이에요.');
  assert.equal(app.run('travelStatus(timing, plan, at(14, 35))'), '지금 출발하면 15:05 도착 · 5분 늦어요');
});

test('a midnight travel plan reserves the prior day without increasing recorded time', () => {
  const app = createApp();
  app.run(`commitEntry({ title: 'Early train', date: '2026-12-02', category: 'commute',
    startTime: '00:15', endTime: '00:45', place: 'Station', prepareMinutes: '15', travelMinutes: '30' });`);
  const earlier = app.run("dayTravelWindows('2026-12-01', [])[0]");
  assert.equal(earlier.start, 23 * 60 + 30);
  assert.equal(earlier.end, 24 * 60);
  assert.equal(app.run("summarizeDay(loadEntries('2026-12-02')).totalMinutes"), 30);
  assert.equal(app.run("nextTravelPlan(new Date(2026, 11, 1, 23).getTime()).entry.title"), 'Early train');
  assert.equal(app.run("nextTravelPlan(new Date(2026, 11, 2, 1).getTime())"), null);
});

test('arrival buffer advances the departure, but lateness still uses the appointment deadline', () => {
  const app = createApp();
  app.run(`const plan = { place: '서울역', prepareMinutes: 15, travelMinutes: 35, bufferMinutes: 10 };
    const timing = travelTiming('2026-12-01', { startTime: '12:00', travelPlan: plan });
    const at = (h, m) => new Date(2026, 11, 1, h, m).getTime();`);
  assert.equal(app.run("travelTimesText('2026-12-01', timing, plan)"), '준비 11:00 · 출발 11:15 · 도착 목표 11:50 · 약속 12:00');
  assert.equal(app.run('travelStatus(timing, plan, at(11, 20))'), '지금 출발하면 11:55 도착 · 여유 5분');
  assert.equal(app.run('travelStatus(timing, plan, at(11, 30))'), '지금 출발하면 12:05 도착 · 5분 늦어요');
});

test('planner keeps precise minutes, overnight continuity, and untimed tasks out of the time grid', () => {
  const app = createApp();
  app.run(`commitEntry({ title: '야간 집중', date: '2026-12-01', category: 'study', startTime: '23:45', endTime: '00:20' });
    commitEntry({ title: '복습', date: '2026-12-02', category: 'study' });
    commitEntry({ title: '수업', date: '2026-12-02', category: 'study', startTime: '09:13', endTime: '09:48' });
    commitEntry({ title: '미팅', date: '2026-12-02', category: 'work', startTime: '11:30' });`);
  const blocks = app.run(`JSON.stringify(plannerBlocks('2026-12-02', loadEntries('2026-12-02'))
    .map(({ entry, start, end, date }) => [entry.title, start, end, date]))`);
  assert.deepEqual(JSON.parse(blocks), [
    ['야간 집중', 0, 20, '2026-12-01'],
    ['수업', 553, 588, '2026-12-02'],
    ['미팅', 690, 690, '2026-12-02']
  ]);
});

test('travel settings survive a saved draft and follow the edited appointment date', () => {
  const app = createApp();
  app.run(`openEntryEditor();
    els.entryTitleInput.value = 'Workshop'; els.entryStartInput.value = '13:00';
    els.entryPlaceInput.value = 'Library'; els.entryPrepareInput.value = '10'; els.entryTravelInput.value = '20';
    manualDraftDirty = true; closeEntryEditor(); openEntryEditor();`);
  assert.equal(app.run('els.entryTravelInput.value'), '20');
  assert.equal(app.run('els.entryTravelPreview.textContent'), '준비 12:30 · 출발 12:40 · 약속 13:00');
  app.run("const saved = commitEntry(manualValues()); commitEntry({ ...manualValues(), date: '2026-12-02' }, {id: saved.id, date: '2026-12-01'});");
  assert.equal(app.run("dayTravelWindows('2026-12-01', []).length"), 0);
  assert.equal(app.run("loadEntries('2026-12-02')[0].travelPlan.place"), 'Library');
  assert.throws(() => app.run("commitEntry({ ...manualValues(), startTime: '' })"), /약속 시작 시각/);
});

test('AI results stay on the submitted date after navigation', async () => {
  const app = createApp();
  app.run("saveSettings({ apiKey: 'test-key' })");
  let resolve;
  app.context.pending = new Promise((done) => { resolve = done; });
  app.run('callOpenRouter = () => pending');
  const submission = app.run('handleSubmit()');
  app.run("selectedDate = '2026-12-02'; els.dayInput.value = 'new draft'");
  resolve({ entries: [{ title: 'Study', startTime: '09:00', endTime: '10:00' }], reflection: { notes: 'Learned something' } });
  await submission;
  assert.equal(JSON.parse(app.storage.get('pbl_timetracker_entries_2026-12-01'))[0].title, 'Study');
  assert.equal(JSON.parse(app.storage.get('pbl_timetracker_day_2026-12-01')).notes, 'Learned something');
  assert.equal(app.storage.has('pbl_timetracker_entries_2026-12-02'), false);
  assert.equal(app.storage.has('pbl_timetracker_day_2026-12-02'), false);
  assert.equal(app.run('els.dayInput.value'), 'new draft');
});

test('typing during a pending request cannot enable duplicate submission', async () => {
  const app = createApp();
  app.run("saveSettings({ apiKey: 'test-key' })");
  let resolve;
  app.context.pending = new Promise((done) => { resolve = done; });
  app.run('callOpenRouter = () => pending');
  const submission = app.run('handleSubmit()');
  app.run('updateSubmitEnabled()');
  assert.equal(app.run('els.submitBtn.disabled'), true);
  resolve({ entries: [] });
  await submission;
  assert.equal(app.run('els.submitBtn.disabled'), false);
});

test('site AI sends no client key and a configured personal key still takes priority', async () => {
  const app = createApp();
  const requests = [];
  app.context.fetch = async (url, options) => {
    requests.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"entries":[]}' } }] }) };
  };
  await app.run("callOpenRouter('', 'unused', 'instructions', 'record this')");
  await app.run("callOpenRouter('personal-key', 'personal-model', 'instructions', 'record this')");
  assert.equal(requests[0].url, '/api/ai');
  assert.equal(requests[0].headers.Authorization, undefined);
  assert.deepEqual(requests[0].body, { systemPrompt: 'instructions', text: 'record this' });
  assert.equal(requests[1].url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(requests[1].headers.Authorization, 'Bearer personal-key');
  assert.equal(requests[1].body.model, 'personal-model');
});

test('failed requests preserve the draft and stored records', async () => {
  const app = createApp();
  app.run("saveSettings({ apiKey: 'test-key' })");
  const before = [...app.storage];
  app.run("callOpenRouter = async () => { throw new Error('Test failure'); }");
  await app.run('handleSubmit()');
  assert.deepEqual([...app.storage], before);
  assert.equal(app.run('els.dayInput.value'), 'original input');
  assert.equal(app.run('aiTurns[0].error'), 'Test failure');
  assert.equal(app.run('isSubmitting'), false);
});

test('week navigation spans year boundaries and rejects invalid dates', () => {
  const app = createApp();
  app.run("selectedDate = '2026-12-31'; els.dateText = {}; moveWeek(1)");
  assert.equal(app.run('selectedDate'), '2027-01-07');
  assert.equal(app.run('currentWeekKeys()[0]'), '2027-01-03');
  app.run("selectDate('2027-02-30')");
  assert.equal(app.run('selectedDate'), '2027-01-07');
});

test('backup validation excludes settings and malformed records', () => {
  const app = createApp();
  assert.equal(app.run("isBackupKey('pbl_timetracker_settings')"), false);
  assert.equal(app.run("isBackupKey('pbl_timetracker_entries_2026-02-30')"), false);
  assert.throws(() => app.run("validateBackup({version: 1, data: {pbl_timetracker_settings: {apiKey: 'secret'}}})"));
  assert.throws(() => app.run("validateBackup({version: 1, data: {'pbl_timetracker_entries_2026-12-01': [{title: 'bad'}]}})"));
  assert.equal(app.run("validateBackup({version: 1, data: {'pbl_timetracker_day_2026-12-01': {motto: 'Focus', notes: 'Good day'}}}).length"), 1);
});

test('backup restore rolls back earlier writes if storage fills up', async () => {
  const app = createApp();
  const first = 'pbl_timetracker_day_2026-12-01';
  const second = 'pbl_timetracker_day_2026-12-02';
  const original = JSON.stringify({ motto: 'Original', notes: '' });
  app.storage.set(first, original);
  app.context.confirm = () => true;
  const write = app.context.localStorage.setItem;
  app.context.localStorage.setItem = (key, value) => {
    if (key === second) throw new Error('Storage full');
    write(key, value);
  };
  app.context.localStorage.removeItem = key => app.storage.delete(key);
  app.run('els.importFile = {value: "backup.json"}');
  app.context.file = { size: 100, text: async () => JSON.stringify({ version: 1, data: {
    [first]: { motto: 'Changed', notes: '' }, [second]: { motto: 'New', notes: '' }
  } }) };
  await app.run('importBackup(file)');
  assert.equal(app.storage.get(first), original);
  assert.equal(app.storage.has(second), false);
  assert.equal(app.run('els.importFile.value'), '');
});

test('page initializes with its real HTML element IDs', () => {
  const html = fs.readFileSync(path.join(frontend, 'index.html'), 'utf8');
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]));
  const makeElement = () => ({
    value: '', style: {}, classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {}, setAttribute() {}, appendChild() {}, focus() {}
  });
  const elements = new Map([...ids].map(id => [id, makeElement()]));
  const context = vm.createContext({
    window: {}, localStorage: { getItem: () => null },
    document: {
      getElementById: id => elements.get(id) || null,
      createElement: makeElement, addEventListener() {}
    },
    setInterval() {}
  });
  vm.runInContext(fs.readFileSync(path.join(frontend, 'script.js'), 'utf8'), context);
  assert.match(elements.get('date-text').textContent, /\d{4}/);
  assert.equal(elements.get('submit-btn').disabled, true);
});

test('weekly stats include only the selected week and known durations', () => {
  const app = createApp();
  app.run(`
    saveEntries('2026-12-01', normalizeEntries([
      {title: 'Study', category: 'study', startTime: '09:00', endTime: '11:00'},
      {title: 'Sleep', category: 'sleep', startTime: '23:00', endTime: '03:00'},
      {title: 'Unknown duration', category: 'work', startTime: '12:00'},
      {title: 'Finished', status: 'done'}, {title: 'Missed', status: 'missed'}
    ]));
    saveEntries('2026-12-02', normalizeEntries([{title: 'Run', category: 'exercise', startTime: '07:00', endTime: '07:30'}]));
    saveEntries('2026-12-06', normalizeEntries([{title: 'Next week', category: 'study', startTime: '09:00', endTime: '18:00'}]));
  `);
  const stats = JSON.parse(app.run('JSON.stringify(summarizeWeek())'));
  assert.equal(stats.totalMinutes, 390);
  assert.equal(stats.recordedDays, 2);
  assert.equal(stats.todoTotal, 2);
  assert.equal(stats.todoDone, 1);
  assert.equal(stats.minutesByCategory.study, 120);
  assert.equal(stats.minutesByCategory.sleep, 240);
  assert.equal(stats.minutesByCategory.work, 0);
});

test('goals persist per week with quarter-hour validation and removal', () => {
  const app = createApp();
  app.run("saveGoal('study', 10.25)");
  assert.equal(app.run('loadGoals().study'), 615);
  app.run("selectedDate = '2026-12-06'");
  assert.equal(app.run('loadGoals().study'), undefined);
  app.run("saveGoal('study', 5); selectedDate = '2026-12-01'");
  assert.equal(app.run('loadGoals().study'), 615);
  for (const value of ['-1', '169', '0.1', 'NaN', 'Infinity']) {
    assert.throws(() => app.run(`saveGoal('study', ${value})`));
  }
  app.run("saveGoal('study', 0)");
  assert.equal(app.run('loadGoals().study'), undefined);
});

test('backups accept week goals and reject malformed goal values', () => {
  const app = createApp();
  assert.equal(app.run("validateBackup({version: 1, data: {'pbl_timetracker_goals_2026-11-29': {study: 600}}}).length"), 1);
  assert.throws(() => app.run("validateBackup({version: 1, data: {'pbl_timetracker_goals_2026-11-30': {study: 600}}})"));
  assert.throws(() => app.run("validateBackup({version: 1, data: {'pbl_timetracker_goals_2026-11-29': {study: -10}}})"));
  assert.equal(app.run("validateBackup({version: 1, data: {'pbl_timetracker_day_2026-12-01': {motto: '', notes: ''}}}).length"), 1);
});

test('home progress uses recorded days when no goals exist', () => {
  const app = createApp();
  const progress = JSON.parse(app.run('JSON.stringify(homeProgress({recordedDays: 3, minutesByCategory: {}}, {}))'));
  assert.equal(progress.value, '3 / 7');
  assert.equal(progress.label, '기록한 날');
  assert.equal(Math.round(progress.percent), 43);
});

test('home goal progress caps overachievement per category', () => {
  const app = createApp();
  const progress = JSON.parse(app.run("JSON.stringify(homeProgress({recordedDays: 2, minutesByCategory: {study: 1200, exercise: 30}}, {study: 600, exercise: 60}))"));
  assert.equal(progress.value, '1 / 2');
  assert.equal(progress.label, '달성한 주간 목표');
  assert.equal(progress.percent, 75);
});

test('manual records can be added, edited and moved without changing their identity', () => {
  const app = createApp();
  const id = app.run("commitEntry({title: 'Study', date: '2026-12-01', category: 'study', startTime: '23:00', endTime: '01:00', status: 'done'}).id");
  app.context.entryId = id;
  app.run("commitEntry({title: 'Updated', date: '2026-12-02', category: 'work', startTime: '', endTime: '', status: ''}, {id: entryId, date: '2026-12-01'})");
  assert.equal(app.run("loadEntries('2026-12-01').length"), 0);
  assert.equal(app.run("loadEntries('2026-12-02')[0].id"), id);
  assert.equal(app.run("loadEntries('2026-12-02')[0].startTime"), null);
  assert.equal(app.run("loadEntries('2026-12-02')[0].title"), 'Updated');
});

test('invalid manual times and stale edits cannot overwrite records', () => {
  const app = createApp();
  assert.throws(() => app.run("commitEntry({title: 'Invalid', date: '2026-12-01', category: 'work', endTime: '10:00'})"));
  assert.throws(() => app.run("commitEntry({title: 'Invalid', date: '2026-12-01', category: 'work', startTime: '10:00', endTime: '10:00'})"));
  app.run("const original = commitEntry({title: 'Original', date: '2026-12-01', category: 'work'}); const stale = {id: original.id, date: '2026-12-01', snapshot: JSON.stringify(original)}; saveEntries('2026-12-01', [{...original, title: 'Newer version'}])");
  assert.throws(() => app.run("commitEntry({title: 'Overwrite', date: '2026-12-01', category: 'work'}, stale)"));
  assert.equal(app.run("loadEntries('2026-12-01')[0].title"), 'Newer version');
});

test('moving a record rolls back both dates if storage fails', () => {
  const app = createApp();
  app.run("const original = commitEntry({title: 'Original', date: '2026-12-01', category: 'study'})");
  const before = new Map(app.storage);
  const write = app.context.localStorage.setItem;
  app.context.localStorage.setItem = (key, value) => {
    if (key.endsWith('2026-12-01') && value === '[]') throw new Error('Storage full');
    write(key, value);
  };
  assert.throws(() => app.run("commitEntry({title: 'Move', date: '2026-12-02', category: 'work'}, {id: original.id, date: '2026-12-01'})"));
  assert.deepEqual(app.storage, before);
});

test('undo restores only the deleted record while preserving newer additions', () => {
  const app = createApp();
  app.run("els.undoBanner = {classList: {add(){},remove(){}}}; els.undoMessage = {}; const removed = commitEntry({title: 'Removed', date: '2026-12-01', category: 'work'}); deleteEntry(removed.id); commitEntry({title: 'New', date: '2026-12-01', category: 'study'}); undoDelete()");
  assert.equal(app.run("loadEntries('2026-12-01').length"), 2);
  assert.equal(app.run("loadEntries('2026-12-01').filter(e => e.title === 'Removed').length"), 1);
});

test('search combines keyword, category and inclusive date boundaries', () => {
  const app = createApp();
  app.run("commitEntry({title: 'PBL Planning', date: '2026-12-01', category: 'study'}); commitEntry({title: 'PBL meeting', date: '2026-12-02', category: 'work'}); commitEntry({title: 'Other study', date: '2026-12-03', category: 'study'})");
  assert.equal(app.run("searchEntries({query: 'pbl'}).length"), 2);
  assert.equal(app.run("searchEntries({query: 'PBL', category: 'study', from: '2026-12-01', to: '2026-12-01'}).length"), 1);
  assert.equal(app.run("searchEntries({from: '2026-12-03'}).length"), 1);
  assert.throws(() => app.run("searchEntries({from: '2026-12-03', to: '2026-12-01'})"));
});

test('weekly review compares the preceding week and each weeks own goals', () => {
  const app = createApp();
  app.run("commitEntry({title: 'Last week', date: '2026-11-24', category: 'study', startTime: '09:00', endTime: '10:00'}); commitEntry({title: 'This week', date: '2026-12-01', category: 'study', startTime: '09:00', endTime: '11:00'}); saveGoal('study', 2); writeRecord('pbl_timetracker_goals_2026-11-22', {study: 120})");
  assert.equal(app.run('weeklyReview().delta'), 60);
  assert.equal(app.run('weeklyReview().goals.currentDone'), 1);
  assert.equal(app.run('weeklyReview().goals.previousDone'), 0);
});

test('midnight durations are complete and equal times remain unknown', () => {
  const app = createApp();
  assert.equal(app.run("entryDurationMinutes({startTime:'00:30',endTime:'07:00'})"), 390);
  assert.equal(app.run("entryDurationMinutes({startTime:'23:00',endTime:'07:00'})"), 480);
  assert.equal(app.run("entryDurationMinutes({startTime:'01:00',endTime:'03:00'})"), 120);
  assert.equal(app.run("entryDurationMinutes({startTime:'09:00',endTime:'09:00'})"), null);
  assert.equal(app.run("entryDurationMinutes({startTime:'09:00',endTime:null})"), null);
});

test('statistics separate registered, overlapping and completed time', () => {
  const app = createApp();
  app.run(`saveEntries('2026-12-01', normalizeEntries([
    {title:'A',category:'study',startTime:'09:00',endTime:'11:00',status:'done'},
    {title:'B',category:'work',startTime:'10:00',endTime:'12:00'},
    {title:'C',category:'exercise',startTime:'10:30',endTime:'11:30',status:'done'},
    {title:'Missed',category:'work',startTime:'13:00',endTime:'14:00',status:'missed'}
  ]))`);
  assert.equal(app.run('summarizeWeek().registeredMinutes'), 360);
  assert.equal(app.run('summarizeWeek().totalMinutes'), 300);
  assert.equal(app.run('summarizeWeek().uniqueMinutes'), 180);
  assert.equal(app.run('summarizeWeek().completedMinutes'), 150);
});

test('overlaps include neighboring dates and exclude touching endpoints', () => {
  const app = createApp();
  app.run(`saveEntries('2026-11-30', normalizeEntries([{title:'Night',startTime:'23:00',endTime:'01:00'}]));
    const early = normalizeEntries([{title:'Early',startTime:'00:30',endTime:'02:00'}, {title:'Next',startTime:'02:00',endTime:'03:00'}]);`);
  assert.equal(app.run("overlapInfo('2026-12-01',early).get(early[0].id)[0].title"), 'Night');
  assert.equal(app.run("overlapInfo('2026-12-01',early).has(early[1].id)"), false);
});

test('manual drafts survive reopening and a fresh application instance', () => {
  const app = createApp();
  app.run("openEntryEditor(); els.entryTitleInput.value='Unfinished draft'; manualDraftDirty=true; saveManualDraft(); closeEntryEditor()");
  const fresh = createApp(app.storage);
  fresh.run('openEntryEditor()');
  assert.equal(fresh.run('els.entryTitleInput.value'), 'Unfinished draft');
  assert.equal(fresh.run('isBackupKey(DRAFTS_KEY)'), false);
  fresh.run('clearManualDraft(); closeEntryEditor(); openEntryEditor()');
  assert.equal(fresh.run('els.entryTitleInput.value'), '');
});

test('AI drafts stay with their date when changing days', () => {
  const app = createApp();
  app.run("els.appRoot = { dataset: { view: 'chat' } }; els.chatDateInput = {}; renderAiChat = () => {}; loadAiChatDate(selectedDate); els.dayInput.value='Day one'; selectDate('2026-12-02')");
  assert.equal(app.run('els.dayInput.value'), '');
  app.run("els.dayInput.value='Day two'; selectDate('2026-12-01')");
  assert.equal(app.run('els.dayInput.value'), 'Day one');
  assert.equal(app.run("readDrafts().ai['2026-12-02']"), 'Day two');
});

test('custom categories: add, validate names, rename and delete policy', () => {
  const app = createApp();
  const added = JSON.parse(app.run("JSON.stringify(addCustomCategory('  독 서  '))"));
  assert.match(added.id, /^c_[a-z0-9]{4,24}$/);
  assert.equal(added.name, '독 서');
  assert.deepEqual(JSON.parse(app.storage.get('pbl_timetracker_categories')).map(item => item.name), ['독 서']);
  assert.throws(() => app.run("addCustomCategory('독서')"), /이미 있는/);
  assert.throws(() => app.run("addCustomCategory('공 부')"), /기본 카테고리/);
  assert.throws(() => app.run("addCustomCategory('   ')"), /입력하세요/);
  assert.throws(() => app.run("addCustomCategory('가'.repeat(13))"), /12자/);
  app.run(`renameCustomCategory('${added.id}', '책읽기')`);
  assert.equal(app.run(`categoryLabel('${added.id}')`), '책읽기');
  assert.equal(app.run("categoryLabel('c_missing1')"), '기타');
  assert.throws(() => app.run(`renameCustomCategory('${added.id}', '운동')`), /기본/);
  const second = JSON.parse(app.run("JSON.stringify(addCustomCategory('게임'))"));
  assert.throws(() => app.run(`renameCustomCategory('${second.id}', '책 읽기')`), /이미 있는/);
  app.run(`saveEntries('2026-12-01', [{id: 'e1', title: 'Book', category: '${added.id}', status: null, startTime: '20:00', endTime: '21:00'}])`);
  const hidden = JSON.parse(app.run(`JSON.stringify(removeCustomCategory('${added.id}'))`));
  assert.equal(hidden.removed, false);
  assert.equal(hidden.usage.entries, 1);
  assert.equal(JSON.parse(app.storage.get('pbl_timetracker_categories')).find(item => item.id === added.id).archived, true);
  assert.equal(JSON.parse(app.storage.get('pbl_timetracker_entries_2026-12-01'))[0].category, added.id);
  assert.equal(app.run(`categoryLabel('${added.id}')`), '책읽기');
  assert.equal(app.run(`activeCategoryKeys().includes('${added.id}')`), false);
  assert.equal(app.run(`allCategoryKeys().includes('${added.id}')`), true);
  assert.throws(() => app.run("addCustomCategory('책읽기')"), /숨긴 카테고리/);
  app.run(`setCustomCategoryHidden('${added.id}', false)`);
  assert.equal(app.run(`activeCategoryKeys().includes('${added.id}')`), true);
  assert.equal(JSON.parse(app.run(`JSON.stringify(removeCustomCategory('${second.id}'))`)).removed, true);
  assert.equal(JSON.parse(app.storage.get('pbl_timetracker_categories')).length, 1);
  app.run("saveEntries('2026-12-01', [])");
  assert.equal(app.run(`removeCustomCategory('${added.id}').removed`), true);
  assert.equal(app.storage.has('pbl_timetracker_categories'), false);
});

test('custom category limit is enforced', () => {
  const app = createApp();
  for (let index = 0; index < 20; index++) app.run(`addCustomCategory('분류${index}')`);
  assert.throws(() => app.run("addCustomCategory('초과')"), /최대 20개/);
});

test('AI prompt lists custom categories and normalization accepts them', () => {
  const app = createApp();
  const book = JSON.parse(app.run("JSON.stringify(addCustomCategory('독서'))"));
  const game = JSON.parse(app.run("JSON.stringify(addCustomCategory('게임'))"));
  app.run(`setCustomCategoryHidden('${game.id}', true)`);
  const prompt = app.run("buildSystemPrompt('2026-12-01')");
  assert.ok(prompt.includes(`${book.id}(독서)`));
  assert.ok(!prompt.includes(game.id));
  const entries = JSON.parse(app.run(`JSON.stringify(normalizeEntries([
    {title: 'a', category: '${book.id}'}, {title: 'b', category: '독 서'}, {title: 'c', category: '공부'},
    {title: 'd', category: '게임'}, {title: 'e', category: 'c_nothere1'}, {title: 'f', category: 'study'}, {title: 'g'}
  ]))`));
  assert.deepEqual(entries.map(entry => entry.category), [book.id, book.id, 'study', 'other', 'other', 'study', 'other']);
  const template = JSON.parse(app.run(`JSON.stringify(instantiateTemplate({name: 't', entries: [{title: 'h', category: '${game.id}', startTime: null, endTime: null}]}))`));
  assert.equal(template[0].category, game.id);
});

test('custom categories work in manual entry, goals, weekly stats and search', () => {
  const app = createApp();
  const book = JSON.parse(app.run("JSON.stringify(addCustomCategory('독서'))"));
  app.run(`commitEntry({title: 'Novel', date: '2026-12-01', category: '${book.id}', startTime: '20:00', endTime: '21:30', status: ''})`);
  assert.throws(() => app.run("commitEntry({title: 'x', date: '2026-12-01', category: 'c_nothere1', startTime: '', endTime: '', status: ''})"), /분류/);
  app.run(`saveGoal('${book.id}', 2)`);
  assert.deepEqual(JSON.parse(app.storage.get('pbl_timetracker_goals_2026-11-29')), { [book.id]: 120 });
  assert.throws(() => app.run("saveGoal('c_nothere1', 2)"));
  const stats = JSON.parse(app.run('JSON.stringify(summarizeWeek())'));
  assert.equal(stats.minutesByCategory[book.id], 90);
  assert.deepEqual(JSON.parse(app.run(`JSON.stringify(searchEntries({category: '${book.id}'}).map(r => r.entry.title))`)), ['Novel']);
  app.run(`setCustomCategoryHidden('${book.id}', true)`);
  assert.equal(app.run(`listedCategoryKeys(key => key === '${book.id}').includes('${book.id}')`), true);
  assert.equal(app.run(`listedCategoryKeys().includes('${book.id}')`), false);
  assert.equal(JSON.parse(app.run('JSON.stringify(summarizeWeek())')).minutesByCategory[book.id], 90);
});

test('backup includes custom categories, rejects bad data and restore merges the list', async () => {
  const app = createApp();
  const book = JSON.parse(app.run("JSON.stringify(addCustomCategory('독서'))"));
  app.run(`commitEntry({title: 'Novel', date: '2026-12-01', category: '${book.id}', startTime: '20:00', endTime: '21:00', status: ''})`);
  assert.equal(app.run("isBackupKey('pbl_timetracker_categories')"), true);
  assert.equal(app.run("isBackupKey('pbl_timetracker_settings')"), false);
  const downloads = [];
  app.context.Blob = class { constructor(parts) { downloads.push(parts[0]); } };
  app.context.URL = { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} };
  app.context.document = { createElement: () => ({ click() {} }) };
  app.run('showToast = () => {}');
  app.run('exportBackup()');
  const backup = JSON.parse(downloads[0]);
  assert.equal(backup.data['pbl_timetracker_categories'][0].name, '독서');
  assert.equal(backup.data['pbl_timetracker_entries_2026-12-01'][0].category, book.id);
  assert.equal(app.run('validateBackup(' + JSON.stringify(backup) + ').length'), 2);
  assert.throws(() => app.run("validateBackup({version: 1, data: {pbl_timetracker_categories: [{id: 'sleep', name: 'x'}]}})"));
  assert.throws(() => app.run("validateBackup({version: 1, data: {pbl_timetracker_categories: [{id: 'c_abcd1234', name: ''}]}})"));
  const local = JSON.parse(app.run("JSON.stringify(addCustomCategory('게임'))"));
  app.storage.delete('pbl_timetracker_entries_2026-12-01');
  app.context.confirm = () => true;
  app.run('els.importFile = {value: "backup.json"}');
  app.context.file = { size: 100, text: async () => JSON.stringify(backup) };
  await app.run('importBackup(file)');
  const restored = JSON.parse(app.storage.get('pbl_timetracker_categories'));
  assert.deepEqual(restored.map(item => item.name).sort(), ['독서', '게임'].sort());
  assert.ok(restored.some(item => item.id === local.id));
  assert.equal(JSON.parse(app.storage.get('pbl_timetracker_entries_2026-12-01'))[0].category, book.id);
});

const at = (day, hour, minute, second = 0) => new Date(2026, 11, day, hour, minute, second).getTime();
const timerEntries = (app, date) => JSON.parse(app.storage.get(`pbl_timetracker_entries_${date}`) || '[]');

test('timer: the chosen record date survives reload and midnight without changing measured time', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'stopwatch', title: '복습', category: 'study', date: '2026-11-25' }, ${at(1, 23, 40)})`);
  const restored = createApp([...app.storage]);
  restored.run(`stopTimer(${at(2, 0, 20)})`);
  const [entry] = timerEntries(restored, '2026-11-25');
  assert.deepEqual([entry.startTime, entry.endTime], ['23:40', '00:20']);
  assert.equal(restored.run('entryDurationMinutes(loadEntries("2026-11-25")[0])'), 40);
  assert.equal(timerEntries(restored, '2026-12-01').length, 0);
});

test('pomodoro: the chosen calendar date advances across midnight and the year boundary', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'pomodoro', title: '집중', category: 'study', date: '2025-12-31', focusMin: 10, breakMin: 5 }, ${at(1, 23, 50)})`);
  app.run(`stopTimer(${at(2, 0, 30)})`);
  assert.deepEqual(timerEntries(app, '2025-12-31').map(e => e.startTime), ['23:50']);
  assert.deepEqual(timerEntries(app, '2026-01-01').map(e => e.startTime), ['00:05', '00:20']);
});

test('timer: invalid chosen dates are rejected and legacy running timers keep their original date', () => {
  for (const date of ['', '2026-02-30', 'invalid']) {
    const app = createApp();
    assert.throws(() => app.run(`startTimer({ mode: 'stopwatch', category: 'study', date: ${JSON.stringify(date)} }, ${at(1, 9, 0)})`), /날짜/);
    assert.equal(app.storage.has('pbl_timetracker_timer'), false);
  }
  const app = createApp([['pbl_timetracker_timer', JSON.stringify({ mode: 'stopwatch', title: '기존', category: 'study', startedAt: at(1, 9, 0) })]]);
  app.run(`stopTimer(${at(1, 9, 20)})`);
  assert.equal(timerEntries(app, '2026-12-01').length, 1);
});

test('timer: stopwatch stop records a done entry on the start date and clears the timer', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'stopwatch', title: '  보고서  ', category: 'work' }, ${at(1, 9, 0)})`);
  assert.equal(app.run('readTimer().title'), '보고서');
  const result = app.run(`stopTimer(${at(1, 10, 25, 30)})`);
  assert.equal(result.recorded.length, 1);
  const [entry] = timerEntries(app, '2026-12-01');
  assert.deepEqual([entry.title, entry.category, entry.startTime, entry.endTime, entry.status], ['보고서', 'work', '09:00', '10:25', 'done']);
  assert.equal(app.run('entryDurationMinutes(loadEntries("2026-12-01")[0])'), 85);
  assert.equal(app.storage.has('pbl_timetracker_timer'), false);
});

test('timer: only one timer runs at a time and inputs are validated', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'stopwatch', title: 'A', category: 'study' }, ${at(1, 9, 0)})`);
  assert.throws(() => app.run("startTimer({ mode: 'stopwatch', title: 'B', category: 'study' })"), /이미 실행 중/);
  app.run('cancelTimer()');
  assert.throws(() => app.run("startTimer({ mode: 'stopwatch', title: 'x', category: 'nope' })"), /분류/);
  assert.throws(() => app.run(`startTimer({ mode: 'stopwatch', title: '${'가'.repeat(81)}', category: 'study' })`), /80자/);
  assert.throws(() => app.run("startTimer({ mode: 'pomodoro', title: 'x', category: 'study', focusMin: 0, breakMin: 5 })"), /집중 시간/);
  assert.throws(() => app.run("startTimer({ mode: 'pomodoro', title: 'x', category: 'study', focusMin: 25, breakMin: 61 })"), /휴식 시간/);
  assert.throws(() => app.run("startTimer({ mode: 'pomodoro', title: 'x', category: 'study', focusMin: 2.5, breakMin: 5 })"), /집중 시간/);
  assert.equal(app.storage.has('pbl_timetracker_timer'), false);
});

test('timer: a session crossing midnight stays on the start date with the full duration', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'stopwatch', title: '야간 공부', category: 'study' }, ${at(1, 23, 40)})`);
  app.run(`stopTimer(${at(2, 0, 20)})`);
  assert.equal(timerEntries(app, '2026-12-02').length, 0);
  const [entry] = timerEntries(app, '2026-12-01');
  assert.deepEqual([entry.startTime, entry.endTime], ['23:40', '00:20']);
  assert.equal(app.run('entryDurationMinutes(loadEntries("2026-12-01")[0])'), 40);
});

test('timer: sessions of 24 hours or more are clamped below a full day', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'stopwatch', title: '켜둔 채', category: 'other' }, ${at(1, 9, 0)})`);
  app.run(`stopTimer(${at(3, 9, 0)})`);
  assert.equal(app.run('entryDurationMinutes(loadEntries("2026-12-01")[0])'), 24 * 60 - 1);
});

test('timer: a running timer survives a fresh app instance and keeps counting from its timestamp', () => {
  const first = createApp();
  first.run(`startTimer({ mode: 'stopwatch', title: '독서', category: 'rest' }, ${at(1, 20, 0)})`);
  const second = createApp([...first.storage]);
  assert.equal(second.run('readTimer().title'), '독서');
  assert.equal(second.run(`timerView(readTimer(), ${at(1, 21, 5, 7)}).clock`), '1:05:07');
  second.run(`stopTimer(${at(1, 21, 30)})`);
  assert.equal(timerEntries(second, '2026-12-01')[0].startTime, '20:00');
  assert.equal(second.storage.has('pbl_timetracker_timer'), false);
});

test('timer: cancel discards, under one minute is not recorded, and a corrupt value is ignored', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'stopwatch', title: 'A', category: 'study' }, ${at(1, 9, 0)})`);
  assert.equal(app.run('cancelTimer()'), true);
  assert.equal(app.run('cancelTimer()'), false);
  assert.deepEqual([...app.storage.keys()], ['pbl_timetracker_timer_prefs']);
  app.run(`startTimer({ mode: 'stopwatch', title: 'B', category: 'study' }, ${at(1, 9, 0)})`);
  const quick = app.run(`stopTimer(${at(1, 9, 0, 40)})`);
  assert.equal(quick.tooShort, true);
  assert.equal(app.storage.has('pbl_timetracker_entries_2026-12-01'), false);
  assert.equal(app.run('stopTimer()').none, true);
  app.storage.set('pbl_timetracker_timer', '{"mode":"pomodoro","title":"x"}');
  assert.equal(app.run('readTimer()'), null);
});

test('timer: title and category can change while running and a removed category falls back to other', () => {
  const app = createApp();
  const id = app.run("addCustomCategory('독서').id");
  app.run(`startTimer({ mode: 'stopwatch', title: '', category: 'study' }, ${at(1, 9, 0)})`);
  assert.equal(app.run('timerDefaultTitle(readTimer())'), '타이머 기록');
  app.run(`updateTimerMeta({ title: '소설 읽기', category: '${id}' })`);
  app.run(`updateTimerMeta({ title: '   ', category: 'bogus' })`);
  assert.deepEqual(Array.from(app.run('[readTimer().title, readTimer().category]')), ['소설 읽기', id]);
  app.run(`localStorage.removeItem('pbl_timetracker_categories')`);
  app.run(`stopTimer(${at(1, 9, 30)})`);
  assert.deepEqual([timerEntries(app, '2026-12-01')[0].title, timerEntries(app, '2026-12-01')[0].category], ['소설 읽기', 'other']);
});

test('timer: stopping twice (two tabs) cannot create a duplicate entry', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'stopwatch', title: 'A', category: 'study' }, ${at(1, 9, 0)})`);
  const snapshot = app.storage.get('pbl_timetracker_timer');
  app.run(`stopTimer(${at(1, 9, 30)})`);
  app.storage.set('pbl_timetracker_timer', snapshot);
  app.run(`stopTimer(${at(1, 9, 30)})`);
  assert.equal(timerEntries(app, '2026-12-01').length, 1);
});

test('pomodoro: phases progress from timestamps and only focus sessions become entries', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'pomodoro', title: '집중', category: 'study', focusMin: 25, breakMin: 5 }, ${at(1, 9, 0)})`);
  const view = (h, m, s = 0) => app.run(`timerView(readTimer(), ${at(1, h, m, s)})`);
  assert.deepEqual([view(9, 0).clock, view(9, 0).label], ['25:00', '집중']);
  assert.equal(view(9, 10, 30).clock, '14:30');
  const mid = app.run(`(() => { const s = readTimer(); const r = settleTimer(s, ${at(1, 9, 24, 59)}); return [r.changes, s.phase]; })()`);
  assert.deepEqual(Array.from(mid), [0, 'focus']);
  app.run(`(() => { const s = readTimer(); const r = settleTimer(s, ${at(1, 9, 25)}); applyTimerSettle(s, r, s.title); })()`);
  assert.deepEqual(Array.from(app.run('[readTimer().phase, readTimer().done, readTimer().cycle]')), ['break', 1, 1]);
  assert.equal(view(9, 27).label, '휴식');
  assert.equal(timerEntries(app, '2026-12-01').length, 1);
  app.run(`(() => { const s = readTimer(); const r = settleTimer(s, ${at(1, 9, 30)}); applyTimerSettle(s, r, s.title); })()`);
  assert.deepEqual(Array.from(app.run('[readTimer().phase, readTimer().cycle]')), ['focus', 2]);
  assert.equal(timerEntries(app, '2026-12-01').length, 1);
  const [entry] = timerEntries(app, '2026-12-01');
  assert.deepEqual([entry.startTime, entry.endTime, entry.status, entry.category], ['09:00', '09:25', 'done', 'study']);
});

test('pomodoro: a long sleep catches up every missed session without duplicates, then caps', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'pomodoro', title: '집중', category: 'work', focusMin: 25, breakMin: 5 }, ${at(1, 9, 0)})`);
  const outcome = app.run(`(() => { const s = readTimer(); const r = settleTimer(s, ${at(1, 11, 40)}); applyTimerSettle(s, r, s.title); return [r.records.length, r.changes, s.phase, s.cycle]; })()`);
  assert.deepEqual(Array.from(outcome), [5, 10, 'focus', 6]);
  assert.deepEqual(timerEntries(app, '2026-12-01').map(entry => entry.startTime).sort(), ['09:00', '09:30', '10:00', '10:30', '11:00']);
  app.run(`(() => { const s = readTimer(); const r = settleTimer(s, ${at(1, 11, 40)}); applyTimerSettle(s, r, s.title); })()`);
  assert.equal(timerEntries(app, '2026-12-01').length, 5);
  const lapsed = app.run(`(() => { const s = readTimer(); const r = settleTimer(s, ${at(5, 11, 40)}); return [r.lapsed, r.records.length]; })()`);
  assert.deepEqual(Array.from(lapsed), [true, 8]);
});

test('pomodoro: pause freezes the phase, resume shifts it, skip ends focus early and recording honours the minimum', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'pomodoro', title: '집중', category: 'study', focusMin: 10, breakMin: 5 }, ${at(1, 9, 0)})`);
  app.run(`pauseTimer(${at(1, 9, 4)})`);
  assert.equal(app.run(`timerView(readTimer(), ${at(1, 9, 50)}).clock`), '06:00');
  assert.equal(app.run(`timerView(readTimer(), ${at(1, 9, 50)}).label`), '집중 · 일시정지');
  assert.equal(app.run(`(() => { const s = readTimer(); return settleTimer(s, ${at(1, 12, 0)}).changes; })()`), 0);
  app.run(`resumeTimer(${at(1, 10, 0)})`);
  assert.equal(app.run(`timerView(readTimer(), ${at(1, 10, 0)}).clock`), '06:00');
  const skipped = app.run(`skipTimerPhase(${at(1, 10, 3)})`);
  assert.equal(skipped.recorded.length, 1);
  assert.deepEqual([skipped.recorded[0].startTime, skipped.recorded[0].endTime], ['09:56', '10:03']);
  assert.deepEqual(Array.from(app.run('[readTimer().phase, readTimer().done]')), ['break', 1]);
  const again = app.run(`skipTimerPhase(${at(1, 10, 3, 20)})`);
  assert.equal(again.recorded.length, 0);
  assert.deepEqual(Array.from(app.run('[readTimer().phase, readTimer().cycle]')), ['focus', 2]);
  app.run(`skipTimerPhase(${at(1, 10, 3, 30)})`);
  const stopped = app.run(`stopTimer(${at(1, 10, 3, 50)})`);
  assert.equal(stopped.recorded.length, 0);
  assert.equal(app.storage.has('pbl_timetracker_timer'), false);
  assert.equal(timerEntries(app, '2026-12-01').length, 1);
});

test('pomodoro: stopping during focus records the partial session but stopping during a break records nothing new', () => {
  const app = createApp();
  app.run(`startTimer({ mode: 'pomodoro', title: '', category: 'study', focusMin: 25, breakMin: 5 }, ${at(1, 14, 0)})`);
  const stopped = app.run(`stopTimer(${at(1, 14, 12)})`);
  assert.equal(stopped.recorded[0].title, '집중 시간');
  assert.equal(app.run('entryDurationMinutes(loadEntries("2026-12-01")[0])'), 12);
  app.run(`startTimer({ mode: 'pomodoro', title: 'B', category: 'study', focusMin: 10, breakMin: 5 }, ${at(1, 15, 0)})`);
  const duringBreak = app.run(`stopTimer(${at(1, 15, 12)})`);
  assert.equal(duringBreak.recorded.length, 1);
  assert.equal(timerEntries(app, '2026-12-01').length, 2);
  app.run(`startTimer({ mode: 'pomodoro', title: 'C', category: 'study', focusMin: 10, breakMin: 5 }, ${at(1, 16, 0)})`);
  const breakOnly = app.run(`(() => { const s = readTimer(); const r = settleTimer(s, ${at(1, 16, 11)}); applyTimerSettle(s, r, 'C'); return stopTimer(${at(1, 16, 12)}).recorded.length; })()`);
  assert.equal(breakOnly, 0);
  assert.equal(timerEntries(app, '2026-12-01').length, 3);
});

test('timer: running state and preferences are not backup or sync records, and recent activities are unique', () => {
  const app = createApp();
  assert.equal(app.run("isBackupKey('pbl_timetracker_timer')"), false);
  assert.equal(app.run("isBackupKey('pbl_timetracker_timer_prefs')"), false);
  app.run(`saveEntries(todayDateStr(), [
    { id: 'a', title: '영어', category: 'study', startTime: '09:00', endTime: '10:00', status: null, createdAt: '2026-12-01T00:00:00Z' },
    { id: 'b', title: '영어', category: 'study', startTime: '11:00', endTime: '12:00', status: null, createdAt: '2026-12-01T01:00:00Z' },
    { id: 'c', title: '운동', category: 'exercise', startTime: null, endTime: null, status: null, createdAt: '2026-12-01T02:00:00Z' }])`);
  assert.deepEqual(Array.from(app.run('recentTimerActivities().map(item => item.title)')), ['운동', '영어']);
  app.run('saveTimerPrefs({ sound: false, focusMin: 50 })');
  assert.deepEqual(Array.from(app.run('[readTimerPrefs().sound, readTimerPrefs().focusMin, readTimerPrefs().breakMin]')), [false, 50, 5]);
});

test('gaps: only holes of 30+ minutes between recorded activities, ignoring missed entries and merging overlaps', () => {
  const app = createApp();
  app.run(`saveEntries('2026-12-01', [
    { id: 'a', title: 'A', category: 'study', startTime: '09:00', endTime: '10:00', status: null },
    { id: 'b', title: 'B', category: 'work', startTime: '09:30', endTime: '11:00', status: 'done' },
    { id: 'c', title: 'C', category: 'meal', startTime: '11:20', endTime: '12:00', status: null },
    { id: 'm', title: 'M', category: 'rest', startTime: '12:30', endTime: '13:30', status: 'missed' },
    { id: 'd', title: 'D', category: 'rest', startTime: '15:00', endTime: '16:00', status: null },
    { id: 't', title: 'todo', category: 'other', startTime: null, endTime: null, status: null }])`);
  const gaps = JSON.parse(app.run("JSON.stringify(dayGaps('2026-12-01', loadEntries('2026-12-01')))"));
  assert.deepEqual(gaps.map(g => [g.startTime, g.endTime, g.minutes]), [['12:00', '15:00', 180]]);
  assert.equal(app.run("dayGaps('2026-12-01', []).length"), 0);
});

test('gaps: an activity crossing midnight closes the day without inventing a gap', () => {
  const app = createApp();
  const gaps = JSON.parse(app.run(`JSON.stringify(dayGaps('2026-12-01', [
    { id: 'a', title: 'A', category: 'work', startTime: '20:00', endTime: '21:00', status: null },
    { id: 'b', title: 'B', category: 'sleep', startTime: '23:00', endTime: '07:00', status: null }]))`));
  assert.deepEqual(gaps.map(g => [g.startTime, g.endTime]), [['21:00', '23:00']]);
});

test('week chart and month view sum recorded minutes per day and place the first day on its weekday', () => {
  const app = createApp();
  app.run(`saveEntries('2026-12-01', [{ id: 'a', title: 'A', category: 'study', startTime: '09:00', endTime: '11:30', status: null },
    { id: 'm', title: 'M', category: 'study', startTime: '12:00', endTime: '13:00', status: 'missed' }]);
    saveEntries('2026-12-03', [{ id: 'b', title: 'B', category: 'c_reading01', startTime: '23:00', endTime: '01:00', status: 'done' }]);
    saveEntries('2026-11-30', [{ id: 'c', title: 'C', category: 'work', startTime: '10:00', endTime: '10:40', status: null }])`);
  const week = JSON.parse(app.run("JSON.stringify(weekChartData(currentWeekKeys()))"));
  assert.deepEqual(week.map(d => d.minutes), [0, 40, 150, 0, 120, 0, 0]);
  assert.equal(week[0].label, '일');
  const month = JSON.parse(app.run("JSON.stringify(monthSummary('2026-12'))"));
  assert.equal(month.days.length, 31);
  assert.equal(month.leadingBlanks, 2);
  assert.equal(month.totalMinutes, 270);
  assert.equal(month.recordedDays, 2);
  assert.deepEqual([month.days[0].level, month.days[2].level, month.days[3].level], [2, 2, 0]);
  assert.equal(app.run("shiftMonth('2026-12', 1)"), '2027-01');
  assert.equal(app.run("shiftMonth('2026-01', -1)"), '2025-12');
  assert.equal(app.run("monthDates('2028-02').length"), 29);
});

test('ics export: CRLF, local times with midnight rollover, escaping, folding, and skipping missed or untimed entries', () => {
  const app = createApp();
  app.run(`saveCustomCategories([{ id: 'c_reading01', name: '독서' }])`);
  const result = app.run(`buildIcs([
    { date: '2026-12-31', entry: { id: 'a', title: '회의; 정리, 메모', category: 'work', startTime: '23:30', endTime: '00:45', status: 'done' } },
    { date: '2026-12-01', entry: { id: 'b', title: '${'긴 제목 '.repeat(20)}', category: 'c_reading01', startTime: '09:00', endTime: '10:00', status: null } },
    { date: '2026-12-01', entry: { id: 'm', title: 'missed', category: 'work', startTime: '11:00', endTime: '12:00', status: 'missed' } },
    { date: '2026-12-01', entry: { id: 'u', title: 'no end', category: 'work', startTime: '13:00', endTime: null, status: null } },
    { date: '2026-12-01', entry: { id: 't', title: 'todo', category: 'work', startTime: null, endTime: null, status: null } }
  ], Date.UTC(2026, 11, 3, 1, 2, 3))`);
  assert.equal(result.count, 2);
  const text = result.text;
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.equal(text.replace(/\r\n/g, '').includes('\n'), false);
  assert.ok(text.includes('DTSTART:20261231T233000\r\nDTEND:20270101T004500'));
  assert.ok(text.includes(String.raw`SUMMARY:회의\; 정리\, 메모`));
  assert.ok(text.includes('CATEGORIES:독서'));
  assert.ok(text.includes('DTSTAMP:20261203T010203Z'));
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, 2);
  text.split('\r\n').forEach(line => assert.ok(Buffer.byteLength(line, 'utf8') <= 75, line));
  const unfolded = text.replace(/\r\n /g, '');
  assert.ok(unfolded.includes(`SUMMARY:${'긴 제목 '.repeat(20)}`));
});
