// Created: 2026-12-02 01:09:11
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function createApp(initial = []) {
  const storage = new Map(initial);
  const context = vm.createContext({
    window: { APP_CONFIG: { apiKey: 'test-key' } },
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
  const source = fs.readFileSync(path.join(__dirname, 'script.js'), 'utf8');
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
    ['dayInput', 'submitBtn', 'statusMessage', 'toast', 'aiPanel', 'aiFab', 'dateText',
     'entryEditorTitle', 'entryTitleInput', 'entryDateInput', 'entryCategoryInput', 'entryStartInput', 'entryEndInput',
     'entryStatusInput', 'entryError', 'entryDraftStatus', 'entryOverlay', 'recordActions'].forEach(key => els[key] = fakeElement());
    render = () => {};
    renderDayMeta = () => {};
    renderTemplates = () => {};
    closeAiPanel = () => {};
    selectedDate = '2026-12-01';
    els.dayInput.value = 'original input';
  `, context);
  return { context, storage, run: (code) => vm.runInContext(code, context) };
}

test('AI results stay on the submitted date after navigation', async () => {
  const app = createApp();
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

test('failed requests preserve the draft and stored records', async () => {
  const app = createApp();
  app.run("callOpenRouter = async () => { throw new Error('Test failure'); }");
  await app.run('handleSubmit()');
  assert.equal(app.storage.size, 0);
  assert.equal(app.run('els.dayInput.value'), 'original input');
  assert.equal(app.run('els.statusMessage.textContent'), 'Test failure');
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
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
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
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'script.js'), 'utf8'), context);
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
  app.run("openAiPanel(); els.dayInput.value='Day one'; saveAiDraft(); selectDate('2026-12-02')");
  assert.equal(app.run('els.dayInput.value'), '');
  app.run("els.dayInput.value='Day two'; saveAiDraft(); selectDate('2026-12-01')");
  assert.equal(app.run('els.dayInput.value'), 'Day one');
  assert.equal(app.run("readDrafts().ai['2026-12-02']"), 'Day two');
});
