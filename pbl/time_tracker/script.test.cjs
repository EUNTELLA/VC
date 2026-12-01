// Created: 2026-12-02 01:09:11
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function createApp() {
  const storage = new Map();
  const context = vm.createContext({
    window: { APP_CONFIG: { apiKey: 'test-key' } },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    setTimeout: () => 1,
    clearTimeout: () => {}
  });
  const source = fs.readFileSync(path.join(__dirname, 'script.js'), 'utf8');
  vm.runInContext(source.replace(/init\(\);\s*$/, ''), context);
  vm.runInContext(`
    const fakeElement = () => ({ value: '', classList: { add() {}, remove() {}, toggle() {} } });
    ['dayInput', 'submitBtn', 'statusMessage', 'toast'].forEach(key => els[key] = fakeElement());
    render = () => {};
    renderDayMeta = () => {};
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
