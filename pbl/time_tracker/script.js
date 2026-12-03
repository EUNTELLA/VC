// Created: 2026-11-26 10:49:25

const CATEGORY_LABELS = {
  sleep: '수면',
  exercise: '운동',
  meal: '식사',
  work: '업무',
  study: '공부',
  commute: '이동',
  rest: '휴식',
  other: '기타'
};
const CATEGORY_KEYS = Object.keys(CATEGORY_LABELS);
const CATEGORY_ICONS = { sleep: '☾', exercise: '↗', meal: '♧', work: '▣', study: '▤', commute: '⇄', rest: '♧', other: '◇' };
const CATEGORIES_KEY = 'pbl_timetracker_categories';
const CUSTOM_CATEGORY_ID = /^c_[a-z0-9]{4,24}$/;
const CUSTOM_CATEGORY_NAME_MAX = 12;
const CUSTOM_CATEGORY_LIMIT = 20;
const CUSTOM_COLORS = ['#c9a7b8', '#a7c4c9', '#d3b88a', '#b4c9a0', '#a9aed0', '#d0a79a', '#9fc2ae', '#c6b3a2'];
const STATUSES = ['done', 'missed'];
const STATUS_SYMBOLS = { done: '○', missed: '✕' };
const REFLECTION_FIELDS = ['notes'];
const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const SETTINGS_KEY = 'pbl_timetracker_settings';
const TEMPLATES_KEY = 'pbl_timetracker_templates';
const DEFAULT_MODEL = 'openai/gpt-4o-mini';
const KNOWN_MODELS = ['openai/gpt-4o-mini', 'anthropic/claude-haiku-4.5', 'google/gemini-2.5-flash'];
const VALID_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MINUTES = 24 * 60;
const TOAST_MS = 3000;
const GAP_MIN_MINUTES = 30;

const ENV_CONFIG = readEnvConfig();
const TODAY_KEY = todayDateStr();
let selectedDate = TODAY_KEY;

const els = {};
let toastTimer = null;
let syncClient = null;
let editorSource = null;
let undoAction = null;
let undoTimer = null;
let manualDraftKey = null;
let manualDraftDirty = false;
let aiDraftDate = null;
let visibleEntryLimit = 50;
let viewMonth = null;
const DRAFTS_KEY = 'pbl_timetracker_drafts';
const TIMER_KEY = 'pbl_timetracker_timer';
const TIMER_PREFS_KEY = 'pbl_timetracker_timer_prefs';
const TIMER_FOCUS_RANGE = [1, 120];
const TIMER_BREAK_RANGE = [1, 60];
const TIMER_MAX_CATCHUP = 16;
const TIMER_ANNOUNCE_MS = 15 * 60000;
let timerTickId = null;
let timerAudio = null;
let timerAnnouncedBucket = 0;
let timerOpener = null;
let timerBaseTitle = '';

function setAppStatus(message, state = 'saved') {
  if (!els.appStatus) return;
  els.appStatus.textContent = message;
  els.appStatus.setAttribute('data-state', state);
}

function readJSON(key, fallback, validate = () => true) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw === null ? fallback : JSON.parse(raw);
    return validate(parsed) ? parsed : fallback;
  } catch (error) {
    return fallback;
  }
}

function readDrafts() {
  return readJSON(DRAFTS_KEY, {}, (value) => value && typeof value === 'object' && !Array.isArray(value));
}

function writeDrafts(drafts) {
  if (drafts.manual && !Object.keys(drafts.manual).length) delete drafts.manual;
  if (drafts.ai && !Object.keys(drafts.ai).length) delete drafts.ai;
  if (Object.keys(drafts).length) localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  else localStorage.removeItem(DRAFTS_KEY);
}

function manualValues() {
  return { title: els.entryTitleInput.value, date: els.entryDateInput.value, category: els.entryCategoryInput.value,
    startTime: els.entryStartInput.value, endTime: els.entryEndInput.value, status: els.entryStatusInput.value };
}

function saveManualDraft() {
  if (!manualDraftKey || !manualDraftDirty) return true;
  try {
    const drafts = readDrafts();
    drafts.manual = drafts.manual || {};
    drafts.manual[manualDraftKey] = { values: manualValues(), source: editorSource };
    writeDrafts(drafts);
    els.entryDraftStatus.textContent = '작성 중인 내용은 이 기기에 보관됩니다.';
    return true;
  } catch (error) { els.entryDraftStatus.textContent = '초안을 저장하지 못했습니다. 저장 공간을 확인하세요.'; return false; }
}

function clearManualDraft() {
  const drafts = readDrafts();
  if (drafts.manual && manualDraftKey) delete drafts.manual[manualDraftKey];
  writeDrafts(drafts);
  manualDraftDirty = false;
}

function saveAiDraft() {
  if (!aiDraftDate) return true;
  const drafts = readDrafts(); drafts.ai = drafts.ai || {};
  if (els.dayInput.value) drafts.ai[aiDraftDate] = els.dayInput.value; else delete drafts.ai[aiDraftDate];
  try { writeDrafts(drafts); return true; } catch (error) { showStatus('입력 초안을 저장하지 못했습니다. 내용을 복사해 두세요.', true); return false; }
}

function saveTemplateDraft() {
  const drafts = readDrafts();
  const name = els.templateNameInput.value;
  const text = els.templateTextInput.value;
  if (name || text) drafts.template = { name, text }; else delete drafts.template;
  try { writeDrafts(drafts); } catch (error) { showTemplateStatus('초안을 저장하지 못했습니다. 내용을 복사해 두세요.', true); }
}

function writeRecord(key, value) {
  writeRecords([[key, value]]);
}

function writeRecords(records) {
  const previous = records.map(([key]) => [key, localStorage.getItem(key)]);
  try {
    records.forEach(([key, value]) => value === null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)));
  } catch (error) {
    previous.forEach(([key, value]) => value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value));
    setAppStatus('저장 실패 · 변경 전 기록을 유지합니다.', 'error'); throw error;
  }
  setAppStatus('이 기기에 저장됨');
  if (syncClient) records.forEach(([key]) => syncClient.track(key));
}

// config.js is generated from .env by build_config.ps1 (run by Open_App.bat);
// it's absent when index.html is opened directly, which is fine.
function readEnvConfig() {
  const cfg = window.APP_CONFIG || {};
  return {
    cloudSync: cfg.cloudSync === true,
    apiKey: typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '',
    model: typeof cfg.model === 'string' ? cfg.model.trim() : ''
  };
}

function todayDateStr() {
  return keyFromDate(new Date());
}

function entriesStorageKey(dateStr) {
  return `pbl_timetracker_entries_${dateStr}`;
}

function dayMetaStorageKey(dateStr) {
  return `pbl_timetracker_day_${dateStr}`;
}

function loadEntries(dateStr) {
  return readJSON(entriesStorageKey(dateStr), [], Array.isArray);
}

function saveEntries(dateStr, entries) {
  writeRecord(entriesStorageKey(dateStr), entries);
}

function loadDayMeta(dateStr) {
  const meta = { motto: '', notes: '' };
  const parsed = readJSON(dayMetaStorageKey(dateStr), {});
  Object.keys(meta).forEach((key) => {
    if (typeof parsed[key] === 'string') meta[key] = parsed[key];
  });
  return meta;
}

function saveDayMeta(dateStr, meta) {
  writeRecord(dayMetaStorageKey(dateStr), meta);
}

function loadStoredSettings() {
  const parsed = readJSON(SETTINGS_KEY, {});
  return {
    apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    model: typeof parsed.model === 'string' ? parsed.model : ''
  };
}

// Values typed into the settings modal win; .env (via config.js) fills the gaps.
function loadSettings() {
  const stored = loadStoredSettings();
  return {
    apiKey: stored.apiKey || ENV_CONFIG.apiKey,
    model: stored.model || ENV_CONFIG.model || DEFAULT_MODEL
  };
}

function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function makeId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function validCustomCategories(value) {
  return Array.isArray(value) && value.length <= 50 && value.every((item, index) => item && typeof item.id === 'string'
    && CUSTOM_CATEGORY_ID.test(item.id) && typeof item.name === 'string' && item.name.trim() !== '' && item.name.length <= 30
    && (item.archived === undefined || typeof item.archived === 'boolean')
    && value.findIndex(other => other.id === item.id) === index);
}

// Custom categories are never renumbered: entries store the stable id, so renaming or hiding cannot orphan records.
function loadCustomCategories() {
  return readJSON(CATEGORIES_KEY, [], validCustomCategories);
}

function saveCustomCategories(list) {
  writeRecord(CATEGORIES_KEY, list.length ? list : null);
}

function isCategoryKey(key) {
  return typeof key === 'string' && (CATEGORY_KEYS.includes(key) || CUSTOM_CATEGORY_ID.test(key));
}

function allCategoryKeys() {
  return CATEGORY_KEYS.concat(loadCustomCategories().map(item => item.id));
}

function activeCategoryKeys() {
  return CATEGORY_KEYS.concat(loadCustomCategories().filter(item => !item.archived).map(item => item.id));
}

function categoryLabel(key) {
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  const custom = loadCustomCategories().find(item => item.id === key);
  return custom ? custom.name : CATEGORY_LABELS.other;
}

function categoryColor(key) {
  const index = loadCustomCategories().findIndex(item => item.id === key);
  return index < 0 ? null : CUSTOM_COLORS[index % CUSTOM_COLORS.length];
}

function applyCategoryColor(element, key) {
  element.classList.add(`category-${key}`);
  const color = categoryColor(key);
  if (color) element.style.background = color;
}

// Hidden custom categories only appear where they still have data for the viewed period.
function listedCategoryKeys(hasData = () => false) {
  const hidden = new Set(loadCustomCategories().filter(item => item.archived).map(item => item.id));
  return allCategoryKeys().filter(key => !hidden.has(key) || hasData(key));
}

function validateCategoryName(name, ignoreId = null) {
  const trimmed = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!trimmed) throw new Error('카테고리 이름을 입력하세요.');
  if (trimmed.length > CUSTOM_CATEGORY_NAME_MAX) throw new Error(`이름은 ${CUSTOM_CATEGORY_NAME_MAX}자 이하로 입력하세요.`);
  const compact = compactName(trimmed);
  if (Object.values(CATEGORY_LABELS).some(label => compactName(label) === compact)) throw new Error('기본 카테고리와 같은 이름은 쓸 수 없어요.');
  const clash = loadCustomCategories().find(item => item.id !== ignoreId && compactName(item.name) === compact);
  if (clash) throw new Error(clash.archived ? '숨긴 카테고리에 같은 이름이 있어요. 복원해서 사용하세요.' : '이미 있는 카테고리 이름이에요.');
  return trimmed;
}

function newCustomCategoryId(existing) {
  let id;
  do { id = `c_${makeId().toLowerCase().replace(/[^a-z0-9]/g, '').slice(-8)}`; } while (!CUSTOM_CATEGORY_ID.test(id) || existing.some(item => item.id === id));
  return id;
}

function addCustomCategory(name) {
  const list = loadCustomCategories();
  if (list.length >= CUSTOM_CATEGORY_LIMIT) throw new Error(`사용자 카테고리는 최대 ${CUSTOM_CATEGORY_LIMIT}개까지 만들 수 있어요.`);
  const item = { id: newCustomCategoryId(list), name: validateCategoryName(name) };
  saveCustomCategories(list.concat(item));
  return item;
}

function renameCustomCategory(id, name) {
  const list = loadCustomCategories();
  const item = list.find(entry => entry.id === id);
  if (!item) throw new Error('카테고리를 찾을 수 없어요.');
  item.name = validateCategoryName(name, id);
  saveCustomCategories(list);
  return item;
}

function setCustomCategoryHidden(id, hidden) {
  const list = loadCustomCategories();
  const item = list.find(entry => entry.id === id);
  if (!item) throw new Error('카테고리를 찾을 수 없어요.');
  if (hidden) item.archived = true; else delete item.archived;
  saveCustomCategories(list);
}

function categoryUsage(id) {
  let entries = 0;
  let goals = 0;
  let templates = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key.startsWith('pbl_timetracker_entries_') && isBackupKey(key)) entries += readJSON(key, [], Array.isArray).filter(entry => entry && entry.category === id).length;
    else if (key.startsWith('pbl_timetracker_goals_') && isBackupKey(key) && readJSON(key, {})[id]) goals++;
  }
  loadTemplates().forEach(template => { templates += template.entries.filter(entry => entry && entry.category === id).length; });
  return { entries, goals, templates, total: entries + goals + templates };
}

// Unused categories are removed for good; used ones are only hidden so no record or goal loses its label.
function removeCustomCategory(id) {
  const usage = categoryUsage(id);
  if (usage.total > 0) { setCustomCategoryHidden(id, true); return { removed: false, usage }; }
  saveCustomCategories(loadCustomCategories().filter(item => item.id !== id));
  return { removed: true, usage };
}

function populateCategorySelect(select, { keys = activeCategoryKeys(), selected = null, all = false } = {}) {
  if (!select || typeof select.replaceChildren !== 'function') return;
  const current = selected === null ? select.value : selected;
  const hidden = new Set(loadCustomCategories().filter(item => item.archived).map(item => item.id));
  const known = allCategoryKeys();
  const wanted = [...new Set(keys)].filter(key => known.includes(key));
  if (current && isCategoryKey(current) && !wanted.includes(current) && allCategoryKeys().includes(current)) wanted.push(current);
  const options = [];
  if (all) { const none = document.createElement('option'); none.value = ''; none.textContent = '전체'; options.push(none); }
  wanted.forEach(key => {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = hidden.has(key) ? `${categoryLabel(key)} (숨김)` : categoryLabel(key);
    options.push(option);
  });
  select.replaceChildren(...options);
  if (current !== undefined && current !== null && wanted.concat('').includes(current)) select.value = current;
}

function buildCategoryPromptList() {
  const custom = loadCustomCategories().filter(item => !item.archived);
  return CATEGORY_KEYS.concat(custom.map(item => `${item.id}(${item.name.replace(/[()"\n]/g, ' ')})`)).join(', ');
}

function resolveAICategory(value) {
  if (typeof value !== 'string') return 'other';
  const text = value.trim();
  if (allCategoryKeys().includes(text)) return text;
  const compact = compactName(text);
  const custom = loadCustomCategories().find(item => !item.archived && compactName(item.name) === compact);
  if (custom) return custom.id;
  const builtin = CATEGORY_KEYS.find(key => compactName(CATEGORY_LABELS[key]) === compact);
  return builtin || 'other';
}

function describeTemplateEntry(entry) {
  const time = entry.startTime ? `${entry.startTime}${entry.endTime ? `-${entry.endTime}` : '~'} ` : '';
  return `${time}${entry.title}`;
}

function buildTemplatePromptSection(templates) {
  if (templates.length === 0) return '';
  const lines = templates
    .map((t) => `- "${t.name}": ${t.entries.map(describeTemplateEntry).join(', ')}`)
    .join('\n');
  return `

사용자가 미리 저장한 템플릿:
${lines}

templates 규칙:
- 사용자가 템플릿 이름을 언급하거나(조사·띄어쓰기 차이, "평소 ~대로" 같은 표현 허용) 명확히 그 템플릿을 가리키면, 그 템플릿의 항목을 entries에 쓰지 말고 "templates" 배열에 템플릿 이름을 위 목록과 정확히 같은 글자로 넣으세요.
- 단, 사용자가 템플릿의 일부 시각이나 항목을 바꾸라고 하면(예: "출근 루틴인데 30분 늦게") templates에 넣지 말고, 바뀐 내용을 반영한 항목들을 entries에 직접 풀어서 쓰세요.
- 템플릿과 관계없는 활동은 평소처럼 entries에 씁니다.`;
}

function buildSystemPrompt(dateStr, templates = []) {
  const templatesField = templates.length > 0 ? ',\n  "templates": [string]' : '';
  return `당신은 사용자가 한국어로 자유롭게 적은 하루 이야기를 분석해서, 다이어리 형식의 구조화된 JSON으로 추출하는 도우미입니다.
기록할 날짜: ${dateStr} (실제 오늘: ${todayDateStr()})

출력 형식 (반드시 이 JSON 객체 하나만 출력. 설명 문장, 코드블록(\`\`\`), 다른 텍스트 절대 금지):
{
  "entries": [
    {"title": string, "category": string, "status": "done" 또는 "missed" 또는 null, "startTime": "HH:MM" 또는 null, "endTime": "HH:MM" 또는 null}
  ],
  "reflection": {"notes": string 또는 null}${templatesField}
}

entries 규칙:
1. 계획과 실제가 다르게 언급되면("9시에 하려다 10시에 시작") 실제로 한 시각만 기록하세요. 아직 하지 않은 예정된 일도 언급된 시각대로 기록합니다.
2. status: 할 일을 끝냈다고 하면 "done", 못 했다/안 했다고 하면 "missed", 언급이 없으면 null입니다.
3. 시각이 전혀 언급되지 않은 활동은 startTime과 endTime을 모두 null로 두세요. 추측해서 임의의 시각을 지어내지 마세요.
4. "아침에", "오전 내내", "점심 먹고 바로"처럼 상대적인 시간 표현은 문맥과 하루의 자연스러운 흐름을 참고해 합리적인 24시간제 시각으로 변환하되, 전혀 단서가 없으면 null로 두세요.
5. 시작 시각은 있지만 끝난 시각이 언급되지 않았다면 endTime은 null로 둡니다. 지속시간을 지어내지 마세요.
6. category는 다음 중 하나여야 합니다: ${buildCategoryPromptList()}. 괄호 안은 사용자 지정 이름이며, 그 이름에 맞는 활동이면 해당 key(괄호 앞 부분)를 쓰고 어디에도 맞지 않으면 other로 두세요.
7. 한 문장에 여러 활동이 섞여 있으면(예: "아침 먹고 운동함") 각각 별도의 entries 항목으로 나누세요.
8. title은 사용자가 쓴 표현을 살려 짧게(15자 이내) 적으세요.
9. 시간이 겹치거나 모순되어도 그대로 best-effort로 변환하세요.

reflection 규칙:
- notes: 오늘 보고 느낀 점, 생각, 깨달음.
- 사용자가 실제로 그런 내용을 적은 경우에만 사용자의 표현을 살려 1~3문장으로 정리하고, 언급이 없으면 반드시 null로 두세요. 없는 내용을 지어내지 마세요.${buildTemplatePromptSection(templates)}`;
}

function parseAIContent(content) {
  const stripped = content.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(stripped);
  } catch (e) {
    const match = stripped.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch (e2) {
      return null;
    }
  }
}

function normalizeTime(value) {
  return typeof value === 'string' && VALID_TIME.test(value) ? value : null;
}

function normalizeEntries(raw) {
  if (!Array.isArray(raw)) return [];
  const createdAt = new Date().toISOString();
  return raw
    .map((item) => {
      if (!item || typeof item.title !== 'string' || !item.title.trim()) return null;
      return {
        id: makeId(),
        title: item.title.trim().slice(0, 80),
        category: resolveAICategory(item.category),
        status: STATUSES.includes(item.status) ? item.status : null,
        startTime: normalizeTime(item.startTime),
        endTime: normalizeTime(item.endTime),
        createdAt
      };
    })
    .filter(Boolean);
}

function normalizeReflection(raw) {
  const result = {};
  if (!raw || typeof raw !== 'object') return result;
  REFLECTION_FIELDS.forEach((field) => {
    if (typeof raw[field] === 'string' && raw[field].trim()) {
      result[field] = raw[field].trim();
    }
  });
  return result;
}

// response_format is intentionally omitted: it isn't supported by every
// model/provider OpenRouter can route to, and this app lets users plug in
// any model string. Strict prompt instructions + defensive client-side
// parsing (parseAIContent) are relied on instead.
async function callOpenRouter(apiKey, model, systemPrompt, text) {
  let response;
  try {
    response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text }
        ]
      })
    });
  } catch (networkErr) {
    throw new Error('네트워크 오류가 발생했습니다. 인터넷 연결을 확인하세요.');
  }

  let body;
  try {
    body = await response.json();
  } catch (parseErr) {
    throw new Error(`AI 응답을 읽지 못했습니다 (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    const apiMessage = body && body.error && body.error.message;
    throw new Error(apiMessage || `AI 호출에 실패했습니다 (HTTP ${response.status}).`);
  }

  const content = body?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('AI 응답이 비어 있습니다.');
  }

  const parsed = parseAIContent(content);
  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new Error('AI 응답을 해석하지 못했습니다. 다시 시도해 주세요.');
  }
  return parsed;
}

function minutesFromTime(value) {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

function entrySpan(entry) {
  const start = minutesFromTime(entry.startTime);
  if (!normalizeTime(entry.endTime) || entry.endTime === entry.startTime) return { startOffset: start, duration: null };
  const end = minutesFromTime(entry.endTime);
  return { startOffset: start, duration: (end - start + DAY_MINUTES) % DAY_MINUTES };
}

function entryDurationMinutes(entry) {
  if (!normalizeTime(entry.startTime)) return null;
  return entrySpan(entry).duration;
}

function intervalForEntry(date, entry) {
  const duration = entryDurationMinutes(entry);
  if (duration === null || entry.status === 'missed') return null;
  const [year, month, day] = date.split('-').map(Number);
  const start = Date.UTC(year, month - 1, day) / 60000 + minutesFromTime(entry.startTime);
  return { start, end: start + duration, id: entry.id, title: entry.title, date };
}

function coveredMinutes(intervals) {
  const sorted = intervals.filter(Boolean).sort((a, b) => a.start - b.start);
  let total = 0;
  let end = -Infinity;
  sorted.forEach(interval => { total += Math.max(0, interval.end - Math.max(interval.start, end)); end = Math.max(end, interval.end); });
  return total;
}

function overlapInfo(date, entries) {
  const adjacent = [-1, 1].flatMap(offset => {
    const day = dateFromKey(date); day.setDate(day.getDate() + offset);
    const key = keyFromDate(day);
    return loadEntries(key).map(entry => intervalForEntry(key, entry)).filter(Boolean);
  });
  const current = entries.map(entry => intervalForEntry(date, entry)).filter(Boolean);
  const result = new Map();
  current.forEach(interval => {
    const others = current.concat(adjacent).filter(other => !(other.date === interval.date && other.id === interval.id)
      && interval.start < other.end && other.start < interval.end);
    if (others.length) result.set(interval.id, others);
  });
  return result;
}

function dateFromKey(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function keyFromDate(date) {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function currentWeekKeys() {
  const sunday = dateFromKey(selectedDate);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + i);
    return keyFromDate(d);
  });
}

function summarizeDay(entries) {
  const minutesByCategory = {};
  let totalMinutes = 0;
  let registeredMinutes = 0;
  entries.forEach((entry) => {
    const duration = entryDurationMinutes(entry);
    if (duration === null) return;
    registeredMinutes += duration;
    if (entry.status === 'missed') return;
    totalMinutes += duration;
    minutesByCategory[entry.category] = (minutesByCategory[entry.category] || 0) + duration;
  });
  const todos = entries.filter((entry) => entry.startTime === null);
  return {
    totalMinutes,
    registeredMinutes,
    minutesByCategory,
    todoTotal: todos.length,
    todoDone: todos.filter((entry) => entry.status === 'done').length
  };
}

function formatHours(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

function renderWeek() {
  const strip = els.weekStrip;
  strip.innerHTML = '';
  let weekMinutes = 0;

  currentWeekKeys().forEach((dateStr) => {
    const date = dateFromKey(dateStr);
    const dayEntries = loadEntries(dateStr);
    const summary = summarizeDay(dayEntries);
    weekMinutes += summary.totalMinutes;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `week-day weekday-${date.getDay()}`;
    if (dateStr === todayDateStr()) btn.classList.add('is-today');
    if (dateStr === selectedDate) btn.classList.add('is-selected');
    btn.setAttribute('aria-pressed', String(dateStr === selectedDate));
    btn.addEventListener('click', () => selectDate(dateStr));

    const head = document.createElement('span');
    head.className = 'week-day-head';
    head.innerHTML = `<span class="week-day-name">${WEEKDAY_LABELS[date.getDay()]}</span><span class="week-day-num">${date.getDate()}</span>`;

    const bar = document.createElement('span');
    bar.className = 'week-day-bar';
    allCategoryKeys().forEach((key) => {
      const minutes = summary.minutesByCategory[key];
      if (!minutes) return;
      const seg = document.createElement('span');
      applyCategoryColor(seg, key);
      seg.style.width = `${(minutes / DAY_MINUTES) * 100}%`;
      seg.title = `${categoryLabel(key)} ${formatHours(minutes)}`;
      bar.appendChild(seg);
    });

    const meta = document.createElement('span');
    meta.className = 'week-day-meta';
    meta.textContent = `${dayEntries.length}개`;

    btn.appendChild(head);
    btn.appendChild(bar);
    btn.appendChild(meta);
    strip.appendChild(btn);
  });

  els.weekTotal.textContent = weekMinutes > 0 ? `선택한 주 기록 ${formatHours(weekMinutes)}` : '';
  els.datePicker.value = selectedDate;
  renderWeekStats();
}

function goalsStorageKey() {
  return `pbl_timetracker_goals_${currentWeekKeys()[0]}`;
}

function validGoals(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.entries(value).every(([key, minutes]) => isCategoryKey(key)
      && Number.isInteger(minutes) && minutes > 0 && minutes <= 10080);
}

function loadGoals() {
  return readJSON(goalsStorageKey(), {}, validGoals);
}

function summarizeWeek(dates = currentWeekKeys()) {
  const result = { totalMinutes: 0, registeredMinutes: 0, uniqueMinutes: 0, completedMinutes: 0, recordedDays: 0, todoTotal: 0, todoDone: 0, minutesByCategory: {} };
  allCategoryKeys().forEach(key => { result.minutesByCategory[key] = 0; });
  const intervals = [];
  const completed = [];
  dates.forEach(date => {
    const entries = loadEntries(date);
    const day = summarizeDay(entries);
    if (entries.length > 0) result.recordedDays++;
    result.totalMinutes += day.totalMinutes;
    result.registeredMinutes += day.registeredMinutes;
    entries.forEach(entry => { const interval = intervalForEntry(date, entry); if (interval) { intervals.push(interval); if (entry.status === 'done') completed.push(interval); } });
    result.todoTotal += day.todoTotal;
    result.todoDone += day.todoDone;
    Object.entries(day.minutesByCategory).forEach(([key, minutes]) => {
      result.minutesByCategory[key] = (result.minutesByCategory[key] || 0) + minutes;
    });
  });
  result.uniqueMinutes = coveredMinutes(intervals);
  result.completedMinutes = coveredMinutes(completed);
  return result;
}

function syncGoalInput() {
  const minutes = loadGoals()[els.goalCategory.value];
  els.goalHours.value = minutes ? String(minutes / 60) : '';
}

function saveGoal(category, hours) {
  if (!allCategoryKeys().includes(category) || !Number.isFinite(hours) || hours < 0 || hours > 168
    || !Number.isInteger(hours * 4)) throw new Error('목표는 0~168시간 사이에서 15분 단위로 입력하세요.');
  const goals = loadGoals();
  if (hours === 0) delete goals[category];
  else goals[category] = hours * 60;
  writeRecord(goalsStorageKey(), goals);
}

function handleGoalSubmit(event) {
  event.preventDefault();
  try {
    if (!els.goalHours.value.trim()) throw new Error('목표 시간을 입력하세요.');
    saveGoal(els.goalCategory.value, Number(els.goalHours.value));
    renderWeekStats();
    els.goalMessage.textContent = '선택한 주의 목표를 저장했어요.';
  } catch (error) {
    els.goalMessage.textContent = error.message || '목표를 저장하지 못했습니다.';
  }
}

function renderWeekStats() {
  const stats = summarizeWeek();
  const goals = loadGoals();
  const dates = currentWeekKeys();
  els.statsWeekRange.textContent = `${dates[0]} ~ ${dates[6]}`;
  els.statsCards.innerHTML = '';
  const cards = [
    ['합산 기록 시간', formatHours(stats.totalMinutes)],
    ['중복 제외 시간', formatHours(stats.uniqueMinutes)],
    ['완료 표시 시간', formatHours(stats.completedMinutes)],
    ['하루 평균', formatHours(Math.round(stats.totalMinutes / 7))],
    ['기록한 날', `${stats.recordedDays} / 7일`],
    ['할 일 완료', stats.todoTotal ? `${Math.round(stats.todoDone / stats.todoTotal * 100)}% (${stats.todoDone}/${stats.todoTotal})` : '할 일 없음']
  ];
  els.timeSummary.textContent = `전체 등록 ${formatHours(stats.registeredMinutes)} · 겹친 시간 ${formatHours(stats.totalMinutes - stats.uniqueMinutes)}. 못 했어요·종료 미정은 합산에서 제외합니다. 자정 경유 활동은 등록한 날짜에 전체 시간을 집계하며, 완료 표시 시간은 완료한 구간만 중복 없이 계산합니다.`;
  cards.forEach(([label, value]) => {
    const card = document.createElement('div');
    card.className = 'stat-card';
    const heading = document.createElement('span');
    heading.className = 'stat-label';
    heading.textContent = label;
    const text = document.createElement('span');
    text.className = 'stat-value';
    text.textContent = value;
    card.appendChild(heading);
    card.appendChild(text);
    els.statsCards.appendChild(card);
  });
  els.categoryStats.innerHTML = '';
  listedCategoryKeys(key => stats.minutesByCategory[key] || goals[key]).forEach(key => {
    const minutes = stats.minutesByCategory[key] || 0;
    const goal = goals[key];
    const percent = goal ? Math.round(minutes / goal * 100) : null;
    const row = document.createElement('div');
    row.className = 'category-stat';
    const label = document.createElement('div');
    label.className = 'category-stat-label';
    const name = document.createElement('span');
    name.textContent = categoryLabel(key);
    const value = document.createElement('span');
    value.textContent = goal ? `${formatHours(minutes)} / 목표 ${formatHours(goal)} · ${percent}%` : `${formatHours(minutes)} · 목표 없음`;
    label.appendChild(name);
    label.appendChild(value);
    const track = document.createElement('div');
    track.className = 'category-track';
    track.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('span');
    applyCategoryColor(bar, key);
    bar.style.width = `${Math.min(goal ? percent : (stats.totalMinutes ? minutes / stats.totalMinutes * 100 : 0), 100)}%`;
    track.appendChild(bar);
    row.appendChild(label);
    row.appendChild(track);
    els.categoryStats.appendChild(row);
  });
  els.goalMessage.textContent = '';
  populateCategorySelect(els.goalCategory, { keys: activeCategoryKeys().concat(Object.keys(goals)) });
  if (typeof document === 'undefined' || document.activeElement !== els.goalHours) syncGoalInput();
  renderWeekChart(dates);
  renderMonth();
  renderWeeklyReview();
}

function weeklyReview() {
  const dates = currentWeekKeys();
  const previousDates = dates.map(key => { const date = dateFromKey(key); date.setDate(date.getDate() - 7); return keyFromDate(date); });
  const current = summarizeWeek(dates);
  const previous = summarizeWeek(previousDates);
  let oldGoals = {};
  try { const value = JSON.parse(localStorage.getItem(`pbl_timetracker_goals_${previousDates[0]}`) || '{}'); if (validGoals(value)) oldGoals = value; } catch (error) {}
  const completed = (stats, goals) => Object.keys(goals).filter(key => (stats.minutesByCategory[key] || 0) >= goals[key]).length;
  const goals = loadGoals();
  return { current, previous, delta: current.totalMinutes - previous.totalMinutes,
    goals: { currentDone: completed(current, goals), currentTotal: Object.keys(goals).length, previousDone: completed(previous, oldGoals), previousTotal: Object.keys(oldGoals).length } };
}

function renderWeeklyReview() {
  const review = weeklyReview();
  const direction = review.delta > 0 ? '늘었어요' : review.delta < 0 ? '줄었어요' : '같아요';
  els.reviewSummary.textContent = review.previous.totalMinutes === 0
    ? `지난주는 기록 시간이 없어요. 선택한 주에는 ${formatHours(review.current.totalMinutes)}을 기록했어요.`
    : `지난주 ${formatHours(review.previous.totalMinutes)} → 선택한 주 ${formatHours(review.current.totalMinutes)}. ${review.delta === 0 ? '기록 시간이 같아요.' : `${formatHours(Math.abs(review.delta))} ${direction}.`}`;
  els.reviewCategories.innerHTML = '';
  allCategoryKeys().filter(key => review.current.minutesByCategory[key] || review.previous.minutesByCategory[key]).forEach(key => {
    const current = review.current.minutesByCategory[key] || 0;
    const previous = review.previous.minutesByCategory[key] || 0;
    const row = document.createElement('p');
    row.className = 'review-row';
    row.textContent = `${categoryLabel(key)} · ${formatHours(previous)} → ${formatHours(current)} (${current >= previous ? '+' : '−'}${formatHours(Math.abs(current - previous))})`;
    els.reviewCategories.appendChild(row);
  });
  const goals = review.goals;
  const goalRate = (done, total) => total ? `${done}/${total}개 (${Math.round(done / total * 100)}%)` : '목표 없음';
  els.reviewGoals.textContent = `목표 달성: 지난주 ${goalRate(goals.previousDone, goals.previousTotal)} · 선택한 주 ${goalRate(goals.currentDone, goals.currentTotal)}.`;
}

function selectDate(dateStr) {
  if (!isValidDateKey(dateStr)) return;
  if (dateStr === selectedDate) return;
  selectedDate = dateStr;
  visibleEntryLimit = 50;
  viewMonth = null;
  if (aiDraftDate && els.aiPanel && !els.aiPanel.classList.contains('hidden')) {
    saveAiDraft();
    aiDraftDate = dateStr;
    els.dayInput.value = readDrafts().ai?.[dateStr] || '';
    updateSubmitEnabled();
  }
  els.dateText.textContent = formatDateLabel(selectedDate);
  render();
  renderDayMeta();
}

function isValidDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && value >= '1900-01-01' && keyFromDate(dateFromKey(value)) === value;
}

function moveWeek(offset) {
  const date = dateFromKey(selectedDate);
  date.setDate(date.getDate() + offset * 7);
  selectDate(keyFromDate(date));
}

function exportBackup() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (isBackupKey(key)) data[key] = JSON.parse(localStorage.getItem(key));
  }
  const blob = new Blob([JSON.stringify({ version: 1, data }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `daily-backup-${todayDateStr()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('API 키를 제외한 기록 백업을 저장했어요.');
}

function isBackupKey(key) {
  if (key === TEMPLATES_KEY || key === CATEGORIES_KEY) return true;
  const match = /^pbl_timetracker_(?:entries|day|goals)_(\d{4}-\d{2}-\d{2})$/.exec(key);
  return Boolean(match && isValidDateKey(match[1]));
}

// Backup wins for ids it contains; device-only categories stay so records written after the backup keep their label.
function mergeCustomCategories(local, backup) {
  const ids = new Set(backup.map(item => item.id));
  return backup.concat(local.filter(item => !ids.has(item.id))).slice(0, 50);
}

function validateBackup(backup) {
  if (!backup || backup.version !== 1 || !backup.data || typeof backup.data !== 'object' || Array.isArray(backup.data)) {
    throw new Error('DAILY 백업 파일을 선택하세요.');
  }
  const records = Object.entries(backup.data);
  const validEntries = (entries) => Array.isArray(entries) && entries.every(entry =>
    entry && typeof entry.title === 'string' && entry.title.trim()
    && isCategoryKey(entry.category)
    && (entry.startTime === null || normalizeTime(entry.startTime) !== null)
    && (entry.endTime === null || normalizeTime(entry.endTime) !== null));
  for (const [key, value] of records) {
    if (!isBackupKey(key)) throw new Error('백업에 지원하지 않는 데이터가 있습니다.');
    let valid;
    if (key === CATEGORIES_KEY) {
      valid = validCustomCategories(value);
    } else if (key === TEMPLATES_KEY) {
      valid = Array.isArray(value) && value.every(t => t && typeof t.id === 'string'
        && typeof t.name === 'string' && validEntries(t.entries));
    } else if (key.startsWith('pbl_timetracker_entries_')) {
      valid = validEntries(value) && value.every(e => typeof e.id === 'string'
        && (e.status === null || STATUSES.includes(e.status)));
    } else if (key.startsWith('pbl_timetracker_goals_')) {
      valid = validGoals(value) && dateFromKey(key.slice(-10)).getDay() === 0;
    } else {
      valid = value && typeof value.motto === 'string' && typeof value.notes === 'string';
    }
    if (!valid) throw new Error('백업 데이터의 형식이 올바르지 않습니다.');
  }
  return records;
}

async function importBackup(file) {
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('5MB 이하의 백업 파일을 선택하세요.');
    const records = validateBackup(JSON.parse(await file.text()));
    if (!records.length) throw new Error('백업에 복원할 기록이 없습니다.');
    if (!confirm('백업에 포함된 날짜의 기록, 주간 목표, 템플릿을 덮어쓰고 사용자 카테고리는 합칠까요? 다른 날짜와 API 설정은 유지됩니다.')) return;
    writeRecords(records.map(([key, value]) => key === CATEGORIES_KEY ? [key, mergeCustomCategories(loadCustomCategories(), value)] : [key, value]));
    render();
    renderDayMeta();
    renderTemplates();
    renderCategoryList();
    showToast('백업을 복원했어요. 날짜를 선택해 기록을 확인하세요.');
  } catch (error) {
    showToast(`복원하지 못했어요: ${error.message}`);
  } finally {
    els.importFile.value = '';
  }
}

function renderTimeline(entries) {
  const container = els.timeline;
  container.innerHTML = '';
  const overlaps = overlapInfo(selectedDate, entries);
  const timed = entries
    .filter((entry) => entry.startTime !== null)
    .sort((a, b) => entrySpan(a).startOffset - entrySpan(b).startOffset);
  const gaps = dayGaps(selectedDate, entries);
  let gapIndex = 0;
  timed.slice(0, visibleEntryLimit).forEach((entry) => {
      while (gaps[gapIndex] && gaps[gapIndex].end <= entrySpan(entry).startOffset) container.appendChild(gapSlot(gaps[gapIndex++]));
      const row = document.createElement('div');
      row.className = 'activity-row';
      const clock = document.createElement('div');
      clock.className = 'activity-clock';
      const start = document.createElement('strong');
      start.textContent = entry.startTime;
      const end = document.createElement('span');
      end.textContent = entry.endTime ? `${entry.endTime < entry.startTime ? '다음 날 ' : '~ '}${entry.endTime}` : '종료 미정';
      clock.appendChild(start);
      clock.appendChild(end);
      const block = document.createElement('div');
      block.className = 'activity-card';
      const content = document.createElement('div');
      content.className = 'activity-content';
      const icon = document.createElement('span');
      icon.className = 'activity-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = CATEGORY_ICONS[entry.category] || '◇';
      const body = document.createElement('div');
      const title = document.createElement('span');
      title.className = 'activity-title';
      title.textContent = entry.title;
      const detail = document.createElement('span');
      detail.className = 'activity-detail';
      const duration = entryDurationMinutes(entry);
      detail.textContent = `${categoryLabel(entry.category)}${duration === null ? ' · 종료 시각 미지정' : ` · ${formatHours(duration)}`}`;
      if (entry.endTime === entry.startTime) detail.textContent = `${categoryLabel(entry.category)} · 종료 시각 확인 필요`;
      body.appendChild(title);
      body.appendChild(detail);
      content.appendChild(icon);
      content.appendChild(body);
      const footer = document.createElement('div');
      footer.className = 'activity-footer';
      const status = document.createElement('button');
      status.type = 'button';
      status.className = `activity-status ${entry.status || 'pending'}`;
      status.textContent = entry.status === 'done' ? '완료' : entry.status === 'missed' ? '못 했어요' : '기록됨';
      status.setAttribute('aria-label', `${entry.title} 상태 변경`);
      status.addEventListener('click', () => cycleStatus(entry.id));
      const del = document.createElement('button');
      del.className = 'activity-delete';
      del.type = 'button';
      del.textContent = '삭제';
      del.setAttribute('aria-label', `${entry.title} 삭제`);
      del.addEventListener('click', () => deleteEntry(entry.id));
      footer.appendChild(status);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'activity-edit';
      edit.textContent = '수정';
      edit.setAttribute('aria-label', `${entry.title} 수정`);
      edit.addEventListener('click', () => openEntryEditor(entry.id, selectedDate));
      footer.appendChild(edit);
      footer.appendChild(del);
      block.appendChild(content);
      if (overlaps.has(entry.id)) {
        const warning = document.createElement('p'); warning.className = 'overlap-note';
        warning.textContent = `시간 겹침 · ${overlaps.get(entry.id).length}개 활동`;
        warning.title = overlaps.get(entry.id).map(other => `${other.date} ${other.title}`).join(', ');
        block.appendChild(warning);
      }
      block.appendChild(footer);
      row.appendChild(clock);
      row.appendChild(block);
      container.appendChild(row);
    });
  if (timed.length > visibleEntryLimit) container.appendChild(moreEntriesButton(timed.length));
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'open-slot';
  add.textContent = timed.length ? '＋  다음 이야기를 기록해 보세요' : '＋  오늘의 첫 기록을 남겨보세요';
  add.addEventListener('click', () => openEntryEditor());
  container.appendChild(add);
}

function moreEntriesButton(count) {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'load-more';
  button.textContent = `더 보기 · ${visibleEntryLimit}/${count}개 표시 중`;
  button.addEventListener('click', () => { visibleEntryLimit += 50; render(); });
  return button;
}

function setAppView(view) {
  const titles = { home: '홈', daily: '일정', journal: '나의 노트', stats: '주간 통계', menu: '내 공간' };
  if (!titles[view]) return;
  els.appRoot.setAttribute('data-view', view);
  els.viewTitle.textContent = titles[view];
  Object.keys(titles).forEach(key => {
    const button = els[`nav${key[0].toUpperCase()}${key.slice(1)}`];
    button.classList.toggle('is-active', key === view);
    button.setAttribute('aria-current', key === view ? 'page' : 'false');
  });
  if (view === 'home') {
    selectDate(todayDateStr());
    renderHome();
  }
}

function homeProgress(stats, goals) {
  const keys = Object.keys(goals);
  if (!keys.length) return { value: `${stats.recordedDays} / 7`, label: '기록한 날', percent: stats.recordedDays / 7 * 100 };
  const done = keys.filter(key => (stats.minutesByCategory[key] || 0) >= goals[key]).length;
  const percent = keys.reduce((sum, key) => sum + Math.min((stats.minutesByCategory[key] || 0) / goals[key], 1), 0) / keys.length * 100;
  return { value: `${done} / ${keys.length}`, label: '달성한 주간 목표', percent };
}

function renderHome() {
  const stats = summarizeWeek();
  const goals = loadGoals();
  const progress = homeProgress(stats, goals);
  els.homeProgressValue.textContent = progress.value;
  els.homeProgressLabel.textContent = progress.label;
  els.homeProgressBar.style.width = `${progress.percent}%`;
  const hour = new Date().getHours();
  els.homeGreeting.textContent = hour < 12 ? '좋은 아침이에요,' : hour < 18 ? '기분 좋은 오후예요,' : '오늘도 수고했어요,';
  els.homeCategories.innerHTML = '';
  const categories = allCategoryKeys().filter(key => goals[key] || stats.minutesByCategory[key]);
  const shown = categories.length ? categories.sort((a, b) => Number(Boolean(goals[b])) - Number(Boolean(goals[a])) || stats.minutesByCategory[b] - stats.minutesByCategory[a]) : ['study', 'work', 'exercise'];
  shown.forEach((key, index) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `focus-card focus-art-${index % 3}`;
    const art = document.createElement('span');
    art.className = 'focus-art';
    const badge = document.createElement('span');
    badge.className = 'focus-badge';
    const minutes = stats.minutesByCategory[key] || 0;
    const goal = goals[key];
    badge.textContent = goal ? (minutes >= goal ? '목표 달성' : '진행 중') : '시간 기록';
    const mark = document.createElement('span');
    mark.className = 'focus-mark';
    mark.textContent = categoryLabel(key);
    art.appendChild(badge);
    art.appendChild(mark);
    const info = document.createElement('span');
    info.className = 'focus-info';
    const title = document.createElement('strong');
    title.textContent = categoryLabel(key);
    const detail = document.createElement('span');
    detail.textContent = goal ? `${formatHours(minutes)} / ${formatHours(goal)}` : `${formatHours(minutes)} · 목표 설정하기`;
    const track = document.createElement('span');
    track.className = 'focus-track';
    const bar = document.createElement('span');
    bar.style.width = `${goal ? Math.min(minutes / goal * 100, 100) : 0}%`;
    track.appendChild(bar);
    info.appendChild(title);
    info.appendChild(detail);
    info.appendChild(track);
    card.appendChild(art);
    card.appendChild(info);
    card.addEventListener('click', () => {
      setAppView('stats');
      populateCategorySelect(els.goalCategory, { keys: activeCategoryKeys().concat(key), selected: key });
      els.goalCategory.value = key;
      syncGoalInput();
      els.goalDetails.open = true;
    });
    els.homeCategories.appendChild(card);
  });
  const entries = loadEntries(todayDateStr());
  els.homeTaskCount.textContent = `${entries.length}개 활동`;
  els.homeTasks.innerHTML = '';
  if (!entries.length) {
    const empty = document.createElement('button');
    empty.type = 'button';
    empty.className = 'home-empty';
    empty.textContent = '아직 기록이 없어요. + 버튼으로 오늘의 이야기를 남겨보세요.';
    empty.addEventListener('click', openAiPanel);
    els.homeTasks.appendChild(empty);
  }
  entries.slice(0, 4).forEach(entry => {
    const row = document.createElement('div');
    row.className = 'home-task';
    const status = document.createElement('button');
    status.type = 'button';
    status.className = `home-task-check ${entry.status || ''}`;
    status.textContent = entry.status === 'done' ? '✓' : entry.status === 'missed' ? '×' : '';
    status.setAttribute('aria-label', `${entry.title} 상태 변경`);
    status.addEventListener('click', () => cycleStatus(entry.id));
    const body = document.createElement('button');
    body.type = 'button';
    body.className = 'home-task-body';
    const title = document.createElement('strong');
    title.textContent = entry.title;
    const detail = document.createElement('span');
    detail.textContent = `${categoryLabel(entry.category)} · ${entry.startTime || '시간 미지정'}`;
    body.appendChild(title);
    body.appendChild(detail);
    body.addEventListener('click', () => setAppView('daily'));
    const arrow = document.createElement('span');
    arrow.textContent = '›';
    arrow.setAttribute('aria-hidden', 'true');
    row.appendChild(status);
    row.appendChild(body);
    row.appendChild(arrow);
    els.homeTasks.appendChild(row);
  });
}

function renderTodos(entries) {
  const list = els.todoList;
  list.innerHTML = '';

  const untimed = entries.filter((entry) => entry.startTime === null);
  els.todoEmptyHint.classList.toggle('hidden', untimed.length > 0);

  untimed.slice(0, visibleEntryLimit).forEach((entry) => {
    const li = document.createElement('li');
    li.className = 'todo-item';
    if (entry.status === 'missed') li.classList.add('is-missed');

    const status = document.createElement('button');
    status.type = 'button';
    status.className = 'todo-status';
    if (entry.status) status.classList.add(entry.status);
    status.textContent = STATUS_SYMBOLS[entry.status] || '';
    status.setAttribute('aria-label', '완료 표시 바꾸기 (○ 완료 / ✕ 못 함 / 비움)');
    status.addEventListener('click', () => cycleStatus(entry.id));

    const title = document.createElement('span');
    title.className = 'todo-title';
    title.textContent = entry.title;

    const badge = document.createElement('span');
    badge.className = 'category-badge';
    applyCategoryColor(badge, entry.category);
    badge.textContent = categoryLabel(entry.category);

    const del = document.createElement('button');
    del.className = 'todo-delete';
    del.type = 'button';
    del.textContent = '×';
    del.setAttribute('aria-label', `${entry.title} 삭제`);
    del.addEventListener('click', () => deleteEntry(entry.id));

    li.appendChild(status);
    li.appendChild(title);
    li.appendChild(badge);
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'activity-edit';
    edit.textContent = '수정';
    edit.setAttribute('aria-label', `${entry.title} 수정`);
    edit.addEventListener('click', () => openEntryEditor(entry.id, selectedDate));
    li.appendChild(edit);
    li.appendChild(del);
    list.appendChild(li);
  });
  if (untimed.length > visibleEntryLimit) {
    const row = document.createElement('li'); row.className = 'load-more-item'; row.appendChild(moreEntriesButton(untimed.length)); list.appendChild(row);
  }
}

function renderDayMeta() {
  const meta = loadDayMeta(selectedDate);
  els.mottoInput.value = meta.motto;
  els.notesInput.value = meta.notes;
}

function render() {
  const entries = loadEntries(selectedDate);
  renderTimeline(entries);
  renderTodos(entries);
  renderWeek();
  renderHome();
}

function deleteEntry(id) {
  const all = loadEntries(selectedDate);
  const removed = all.find(entry => entry.id === id);
  saveEntries(selectedDate, all.filter((entry) => entry.id !== id));
  render();
  if (removed) offerUndo({ date: selectedDate, entries: [removed] }, '기록을 삭제했어요.');
}

function cycleStatus(id) {
  const entries = loadEntries(selectedDate).map((entry) => {
    if (entry.id !== id) return entry;
    const next = entry.status === 'done' ? 'missed' : entry.status === 'missed' ? null : 'done';
    return { ...entry, status: next };
  });
  saveEntries(selectedDate, entries);
  render();
}

function clearSelectedDay() {
  if (!confirm(`${formatDateLabel(selectedDate)}의 활동 기록, 할 일, 다짐, 느낀 점을 모두 삭제할까요?`)) return;
  const snapshot = { date: selectedDate, entries: loadEntries(selectedDate), meta: loadDayMeta(selectedDate) };
  writeRecords([[entriesStorageKey(selectedDate), null], [dayMetaStorageKey(selectedDate), null]]);
  render();
  renderDayMeta();
  offerUndo(snapshot, '하루 기록을 지웠어요.');
}

function handleMetaInput() {
  saveDayMeta(selectedDate, {
    motto: els.mottoInput.value,
    notes: els.notesInput.value
  });
}

// Appends rather than overwrites, matching how entries accumulate across
// multiple submissions on the same day.
function mergeReflection(reflection, dateStr = selectedDate) {
  const fields = Object.keys(reflection);
  if (fields.length === 0) return 0;
  const meta = loadDayMeta(dateStr);
  fields.forEach((field) => {
    meta[field] = meta[field].trim() ? `${meta[field].trimEnd()}\n${reflection[field]}` : reflection[field];
  });
  saveDayMeta(dateStr, meta);
  if (selectedDate === dateStr) renderDayMeta();
  return fields.length;
}

function showMessage(el, message, isError) {
  el.textContent = message;
  el.classList.remove('hidden');
  el.classList.toggle('error', Boolean(isError));
}

function showStatus(message, isError) {
  showMessage(els.statusMessage, message, isError);
}

function hideStatus() {
  els.statusMessage.classList.add('hidden');
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), TOAST_MS);
}

function canSubmitNow() {
  const settings = loadSettings();
  return Boolean(settings.apiKey) && els.dayInput.value.trim().length > 0;
}

function updateSubmitEnabled() {
  els.submitBtn.disabled = isSubmitting || !canSubmitNow();
}

let isSubmitting = false;

function setSubmitting(value) {
  isSubmitting = value;
  els.submitBtn.textContent = value ? '처리 중...' : '하루 기록 만들기';
  els.submitBtn.disabled = value || !canSubmitNow();
}

async function handleSubmit() {
  if (isSubmitting) return;
  const settings = loadSettings();
  const text = els.dayInput.value.trim();

  if (!settings.apiKey) {
    showStatus('설정에서 OpenRouter API 키를 먼저 입력하세요.', true);
    openSettingsModal();
    return;
  }
  if (!text) return;

  const targetDate = aiDraftDate || selectedDate;
  setSubmitting(true);
  hideStatus();

  try {
    const templates = loadTemplates();
    const prompt = buildSystemPrompt(targetDate, templates);
    const parsed = await callOpenRouter(settings.apiKey, settings.model, prompt, text);
    const usedTemplates = resolveTemplateNames(parsed.templates, templates);
    const normalized = normalizeEntries(parsed.entries)
      .concat(...usedTemplates.map(instantiateTemplate));
    const reflection = normalizeReflection(parsed.reflection);

    if (normalized.length === 0 && Object.keys(reflection).length === 0) {
      showStatus('AI가 활동을 추출하지 못했습니다. 조금 더 구체적으로 적어보세요.', true);
    } else {
      if (normalized.length > 0) {
        saveEntries(targetDate, loadEntries(targetDate).concat(normalized));
        render();
      }
      const reflectionCount = mergeReflection(reflection, targetDate);
      const drafts = readDrafts();
      if (drafts.ai && drafts.ai[targetDate]?.trim() === text) { delete drafts.ai[targetDate]; writeDrafts(drafts); }
      if ((!aiDraftDate || aiDraftDate === targetDate) && els.dayInput.value.trim() === text) {
        els.dayInput.value = '';
        closeAiPanel();
      }
      const parts = [];
      if (normalized.length > 0) parts.push(`활동 ${normalized.length}개`);
      if (reflectionCount > 0) parts.push('느낀 점');
      const templateNote = usedTemplates.length > 0
        ? ` (템플릿: ${usedTemplates.map((t) => t.name).join(', ')})`
        : '';
      showToast(`${formatDateLabel(targetDate)}에 ${parts.join(', ')}을 기록했어요.${templateNote}`);
    }
  } catch (err) {
    showStatus(err.message || '알 수 없는 오류가 발생했습니다.', true);
  } finally {
    setSubmitting(false);
  }
}

function loadTemplates() {
  const parsed = readJSON(TEMPLATES_KEY, [], Array.isArray);
  return parsed.filter((t) => t && typeof t.name === 'string' && Array.isArray(t.entries));
}

function saveTemplates(templates) {
  writeRecord(TEMPLATES_KEY, templates);
}

function compactName(name) {
  return name.replace(/\s+/g, '').toLowerCase();
}

// The model is asked to echo names exactly, but match loosely (spacing/case)
// so a near-miss still expands the template instead of silently dropping it.
function resolveTemplateNames(names, templates) {
  if (!Array.isArray(names)) return [];
  const used = [];
  names.forEach((name) => {
    if (typeof name !== 'string') return;
    const match = templates.find((t) => compactName(t.name) === compactName(name));
    if (match && !used.includes(match)) used.push(match);
  });
  return used;
}

function instantiateTemplate(template) {
  return normalizeEntries(template.entries);
}

function toTemplateEntries(entries) {
  return entries.map(({ title, category, startTime, endTime }) => ({ title, category, startTime, endTime }));
}

function upsertTemplate(name, entries) {
  const templates = loadTemplates();
  const existing = templates.find((t) => compactName(t.name) === compactName(name));
  if (existing) {
    existing.name = name;
    existing.entries = toTemplateEntries(entries);
  } else {
    templates.push({ id: makeId(), name, entries: toTemplateEntries(entries) });
  }
  saveTemplates(templates);
  renderTemplates();
  return Boolean(existing);
}

function deleteTemplate(id) {
  const removed = loadTemplates().find(template => template.id === id);
  saveTemplates(loadTemplates().filter((t) => t.id !== id));
  renderTemplates();
  if (removed) offerUndo({ date: selectedDate, entries: [], templates: [removed] }, '템플릿을 삭제했어요.');
}

function addTemplateToDay(template) {
  const entries = instantiateTemplate(template);
  saveEntries(selectedDate, loadEntries(selectedDate).concat(entries));
  render();
  closeAiPanel();
  showToast(`템플릿 "${template.name}" 활동 ${entries.length}개를 추가했어요.`);
}

function renderTemplates() {
  const templates = loadTemplates();

  els.templateList.innerHTML = '';
  els.templateEmptyHint.classList.toggle('hidden', templates.length > 0);
  templates.forEach((template) => {
    const li = document.createElement('li');
    li.className = 'template-item';

    const body = document.createElement('div');
    body.className = 'template-item-body';
    const name = document.createElement('div');
    name.className = 'template-item-name';
    name.textContent = template.name;
    const entries = document.createElement('div');
    entries.className = 'template-item-entries';
    entries.textContent = template.entries.map(describeTemplateEntry).join(' · ');
    body.appendChild(name);
    body.appendChild(entries);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'template-item-delete';
    del.textContent = '삭제';
    del.addEventListener('click', () => {
      if (confirm(`템플릿 "${template.name}"을(를) 삭제할까요?`)) deleteTemplate(template.id);
    });

    li.appendChild(body);
    li.appendChild(del);
    els.templateList.appendChild(li);
  });

  els.templateChipList.innerHTML = '';
  els.templateChips.classList.toggle('hidden', templates.length === 0);
  templates.forEach((template) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = `+ ${template.name}`;
    chip.title = template.entries.map(describeTemplateEntry).join(', ');
    chip.addEventListener('click', () => addTemplateToDay(template));
    els.templateChipList.appendChild(chip);
  });
}

function showTemplateStatus(message, isError) {
  showMessage(els.templateStatus, message, isError);
}

function readTemplateName() {
  const name = els.templateNameInput.value.trim();
  if (!name) {
    showTemplateStatus('템플릿 이름을 입력하세요.', true);
    els.templateNameInput.focus();
  }
  return name;
}

function finishTemplateSave(name, count, replaced, submittedText = null) {
  if (els.templateNameInput.value.trim() === name && (submittedText === null || els.templateTextInput.value.trim() === submittedText)) {
    els.templateNameInput.value = '';
    els.templateTextInput.value = '';
    saveTemplateDraft();
  }
  showTemplateStatus(`"${name}" 템플릿을 ${replaced ? '덮어썼어요' : '저장했어요'} (활동 ${count}개).`, false);
}

function handleTemplateFromDay() {
  const name = readTemplateName();
  if (!name) return;
  const entries = loadEntries(selectedDate);
  if (entries.length === 0) {
    showTemplateStatus(`${formatDateLabel(selectedDate)}에 기록이 없습니다.`, true);
    return;
  }
  finishTemplateSave(name, entries.length, upsertTemplate(name, entries));
}

let isCreatingTemplate = false;

async function handleTemplateAI() {
  if (isCreatingTemplate) return;
  const name = readTemplateName();
  if (!name) return;
  const text = els.templateTextInput.value.trim();
  if (!text) {
    showTemplateStatus('템플릿 내용을 적어주세요.', true);
    els.templateTextInput.focus();
    return;
  }
  const settings = loadSettings();
  if (!settings.apiKey) {
    showTemplateStatus('API 키가 없습니다. ⚙️ 설정이나 .env에 키를 넣어주세요.', true);
    return;
  }

  isCreatingTemplate = true;
  els.templateAiBtn.disabled = true;
  els.templateAiBtn.textContent = '만드는 중...';
  try {
    const parsed = await callOpenRouter(settings.apiKey, settings.model, buildSystemPrompt(selectedDate), text);
    const entries = normalizeEntries(parsed.entries);
    if (entries.length === 0) {
      showTemplateStatus('AI가 활동을 추출하지 못했습니다. 조금 더 구체적으로 적어보세요.', true);
      return;
    }
    finishTemplateSave(name, entries.length, upsertTemplate(name, entries), text);
  } catch (err) {
    showTemplateStatus(err.message || '알 수 없는 오류가 발생했습니다.', true);
  } finally {
    isCreatingTemplate = false;
    els.templateAiBtn.disabled = false;
    els.templateAiBtn.textContent = 'AI로 만들기';
  }
}

function openTemplatesModal() {
  els.templateStatus.classList.add('hidden');
  renderTemplates();
  els.templatesOverlay.classList.remove('hidden');
  els.templateNameInput.focus();
}

function closeTemplatesModal() {
  els.templatesOverlay.classList.add('hidden');
}

let renamingCategoryId = null;
let categoriesOpener = null;

function openCategoriesModal() {
  categoriesOpener = document.activeElement;
  renamingCategoryId = null;
  els.categoryError.textContent = '';
  renderCategoryList();
  els.categoriesOverlay.classList.remove('hidden');
  els.categoryNameInput.focus();
}

function closeCategoriesModal() {
  els.categoriesOverlay.classList.add('hidden');
  renamingCategoryId = null;
  if (categoriesOpener && typeof categoriesOpener.focus === 'function') categoriesOpener.focus();
}

function refreshAfterCategoryChange() {
  render();
  renderCategoryList();
}

function handleCategoryAdd(event) {
  event.preventDefault();
  try {
    const item = addCustomCategory(els.categoryNameInput.value);
    els.categoryNameInput.value = '';
    els.categoryError.textContent = '';
    refreshAfterCategoryChange();
    showToast(`"${item.name}" 카테고리를 추가했어요.`);
  } catch (error) {
    els.categoryError.textContent = error.message || '카테고리를 추가하지 못했습니다.';
    els.categoryNameInput.focus();
  }
}

function describeCategoryUsage(usage) {
  const parts = [];
  if (usage.entries) parts.push(`기록 ${usage.entries}개`);
  if (usage.templates) parts.push(`템플릿 항목 ${usage.templates}개`);
  if (usage.goals) parts.push(`주간 목표 ${usage.goals}개`);
  return parts.join(', ');
}

function handleCategoryRemove(item) {
  const usage = categoryUsage(item.id);
  const message = usage.total
    ? `"${item.name}"에 ${describeCategoryUsage(usage)}가 있어요. 삭제하면 숨김 처리되어 새 기록·AI 분류에는 나오지 않고, 기존 기록은 그대로 표시됩니다. 숨길까요?`
    : `"${item.name}"을(를) 삭제할까요? 사용 중인 기록이 없어 완전히 삭제됩니다.`;
  if (!confirm(message)) return;
  try {
    const result = removeCustomCategory(item.id);
    refreshAfterCategoryChange();
    showToast(result.removed ? '카테고리를 삭제했어요.' : '카테고리를 숨겼어요. 기존 기록은 그대로 남아 있어요.');
  } catch (error) { els.categoryError.textContent = error.message || '카테고리를 바꾸지 못했습니다.'; }
}

function renderCategoryList() {
  if (!els.categoryList || typeof els.categoryList.replaceChildren !== 'function') return;
  const custom = loadCustomCategories();
  els.categoryCount.textContent = `사용자 카테고리 ${custom.filter(item => !item.archived).length}/${CUSTOM_CATEGORY_LIMIT}개`;
  const rows = [];
  const makeRow = (key, label, badgeText) => {
    const li = document.createElement('li');
    li.className = 'category-item';
    const dot = document.createElement('span');
    dot.className = 'category-dot';
    dot.setAttribute('aria-hidden', 'true');
    applyCategoryColor(dot, key);
    const name = document.createElement('span');
    name.className = 'category-item-name';
    name.textContent = label;
    li.appendChild(dot);
    li.appendChild(name);
    if (badgeText) {
      const badge = document.createElement('span');
      badge.className = 'category-item-tag';
      badge.textContent = badgeText;
      li.appendChild(badge);
    }
    return { li, name };
  };
  custom.forEach(item => {
    const { li, name } = makeRow(item.id, item.name, item.archived ? '숨김' : '');
    const actions = document.createElement('span');
    actions.className = 'category-item-actions';
    const button = (text, label, handler) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = text;
      el.setAttribute('aria-label', `${item.name} ${label}`);
      el.addEventListener('click', handler);
      actions.appendChild(el);
      return el;
    };
    if (renamingCategoryId === item.id) {
      const form = document.createElement('form');
      form.className = 'category-rename';
      const input = document.createElement('input');
      input.type = 'text';
      input.value = item.name;
      input.maxLength = CUSTOM_CATEGORY_NAME_MAX;
      input.required = true;
      input.setAttribute('aria-label', `${item.name} 새 이름`);
      const save = document.createElement('button');
      save.type = 'submit';
      save.textContent = '저장';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.textContent = '취소';
      const finish = () => { renamingCategoryId = null; renderCategoryList(); };
      cancel.addEventListener('click', finish);
      input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); finish(); } });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          renameCustomCategory(item.id, input.value);
          els.categoryError.textContent = '';
          renamingCategoryId = null;
          refreshAfterCategoryChange();
        } catch (error) { els.categoryError.textContent = error.message || '이름을 바꾸지 못했습니다.'; input.focus(); }
      });
      form.appendChild(input);
      form.appendChild(save);
      form.appendChild(cancel);
      name.replaceWith(form);
      rows.push(li);
      requestAnimationFrameSafe(() => { input.focus(); input.select(); });
      return;
    }
    button('이름 변경', '이름 변경', () => { renamingCategoryId = item.id; els.categoryError.textContent = ''; renderCategoryList(); });
    if (item.archived) {
      button('복원', '복원', () => { setCustomCategoryHidden(item.id, false); refreshAfterCategoryChange(); });
    }
    button('삭제', '삭제', () => handleCategoryRemove(item));
    li.appendChild(actions);
    rows.push(li);
  });
  CATEGORY_KEYS.forEach(key => rows.push(makeRow(key, CATEGORY_LABELS[key], '기본').li));
  els.categoryList.replaceChildren(...rows);
}

function requestAnimationFrameSafe(callback) {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(callback); else callback();
}

function openAiPanel() {
  const previousDraftDate = aiDraftDate;
  aiDraftDate = selectedDate;
  els.dayInput.value = readDrafts().ai?.[selectedDate] ?? (previousDraftDate === selectedDate ? els.dayInput.value : '');
  els.aiPanel.classList.remove('hidden');
  els.aiFab.classList.add('open');
  els.aiFab.setAttribute('aria-expanded', 'true');
  if (!loadSettings().apiKey) {
    showStatus('API 키가 없습니다. .env에 OPENROUTER_API_KEY를 넣고 Open_App.bat으로 열거나, ⚙️ 설정에서 입력하세요.', true);
  }
  els.dayInput.focus();
  updateSubmitEnabled();
}

function closeAiPanel() {
  saveAiDraft();
  els.aiPanel.classList.add('hidden');
  els.aiFab.classList.remove('open');
  els.aiFab.setAttribute('aria-expanded', 'false');
}

function toggleAiPanel() {
  if (els.aiPanel.classList.contains('hidden')) {
    openAiPanel();
  } else {
    closeAiPanel();
  }
}

function openSettingsModal() {
  const stored = loadStoredSettings();
  const settings = loadSettings();
  els.apiKeyInput.value = stored.apiKey;
  els.apiKeyInput.placeholder = ENV_CONFIG.apiKey ? '.env의 키 사용 중 (입력하면 이 값이 우선)' : 'sk-or-v1-...';

  if (KNOWN_MODELS.includes(settings.model)) {
    els.modelSelect.value = settings.model;
    els.modelCustomInput.classList.add('hidden');
    els.modelCustomInput.value = '';
  } else {
    els.modelSelect.value = 'custom';
    els.modelCustomInput.classList.remove('hidden');
    els.modelCustomInput.value = settings.model;
  }

  els.settingsOverlay.classList.remove('hidden');
}

function closeSettingsModal() {
  els.settingsOverlay.classList.add('hidden');
}

function handleModelSelectChange() {
  els.modelCustomInput.classList.toggle('hidden', els.modelSelect.value !== 'custom');
}

function handleSaveSettings() {
  const apiKey = els.apiKeyInput.value.trim();
  const model = els.modelSelect.value === 'custom'
    ? els.modelCustomInput.value.trim()
    : els.modelSelect.value;

  saveSettings({ apiKey, model });
  closeSettingsModal();
  updateSubmitEnabled();
  hideStatus();
}

function handleKeydown(e) {
  if (e.key !== 'Escape') return;
  if (!els.entryOverlay.classList.contains('hidden')) {
    closeEntryEditor();
  } else if (!els.timerOverlay.classList.contains('hidden')) {
    closeTimerModal();
  } else if (!els.searchOverlay.classList.contains('hidden')) {
    els.searchOverlay.classList.add('hidden');
  } else if (!els.recordActions.classList.contains('hidden')) {
    els.recordActions.classList.add('hidden');
    els.aiFab.setAttribute('aria-expanded', 'false');
  } else if (!els.settingsOverlay.classList.contains('hidden')) {
    closeSettingsModal();
  } else if (!els.categoriesOverlay.classList.contains('hidden')) {
    closeCategoriesModal();
  } else if (!els.templatesOverlay.classList.contains('hidden')) {
    closeTemplatesModal();
  } else if (!els.aiPanel.classList.contains('hidden')) {
    closeAiPanel();
  }
}

function commitEntry(input, source = null) {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 80) throw new Error('활동을 1~80자로 입력하세요.');
  if (!isValidDateKey(input.date)) throw new Error('올바른 날짜를 선택하세요.');
  if (!allCategoryKeys().includes(input.category)) throw new Error('분류를 선택하세요.');
  const startTime = input.startTime || null;
  const endTime = input.endTime || null;
  if ((startTime && !normalizeTime(startTime)) || (endTime && !normalizeTime(endTime))) throw new Error('시각을 확인하세요.');
  if (endTime && !startTime) throw new Error('종료 시각을 넣으려면 시작 시각도 필요해요.');
  if (startTime && startTime === endTime) throw new Error('시작과 종료 시각은 달라야 해요.');
  if (input.status && !STATUSES.includes(input.status)) throw new Error('상태를 확인하세요.');
  const sourceEntries = source ? loadEntries(source.date) : null;
  const original = sourceEntries ? sourceEntries.find(entry => entry.id === source.id) : null;
  if (source && !original) throw new Error('삭제된 기록입니다. 새 기록으로 추가하세요.');
  if (source && source.snapshot && JSON.stringify(original) !== source.snapshot) throw new Error('기록이 변경되었어요. 닫고 다시 열어 수정하세요.');
  const entry = { id: original ? original.id : (typeof input.id === 'string' && input.id.length <= 100 ? input.id : makeId()), title, category: input.category,
    startTime, endTime, status: input.status || null, createdAt: original ? original.createdAt : new Date().toISOString() };
  const sameDate = Boolean(source) && source.date === input.date;
  const targetBase = sameDate ? sourceEntries : loadEntries(input.date);
  const changes = [[entriesStorageKey(input.date), targetBase.filter(item => item.id !== entry.id).concat(entry)]];
  if (source && !sameDate) changes.push([entriesStorageKey(source.date), sourceEntries.filter(item => item.id !== entry.id)]);
  writeRecords(changes);
  return entry;
}

function openEntryEditor(id = null, date = selectedDate) {
  const entry = id ? loadEntries(date).find(item => item.id === id) : null;
  manualDraftKey = `${date}/${id || 'new'}`;
  const draft = readDrafts().manual?.[manualDraftKey];
  if (id && !entry && !draft) { manualDraftKey = null; return showToast('삭제된 기록입니다.'); }
  editorSource = entry ? draft?.source || { id, date, snapshot: JSON.stringify(entry) } : null;
  manualDraftDirty = Boolean(draft);
  els.entryEditorTitle.textContent = entry ? '기록 수정' : '직접 기록';
  populateCategorySelect(els.entryCategoryInput, { selected: draft?.values?.category || (entry ? entry.category : 'study') });
  els.entryTitleInput.value = entry ? entry.title : '';
  els.entryDateInput.value = date;
  els.entryCategoryInput.value = entry ? entry.category : 'study';
  els.entryStartInput.value = entry ? entry.startTime || '' : '';
  els.entryEndInput.value = entry ? entry.endTime || '' : '';
  els.entryStatusInput.value = entry ? entry.status || '' : '';
  if (draft && draft.values) {
    const values = draft.values;
    els.entryTitleInput.value = values.title || '';
    els.entryDateInput.value = values.date || date;
    els.entryCategoryInput.value = allCategoryKeys().includes(values.category) ? values.category : 'study';
    els.entryStartInput.value = values.startTime || '';
    els.entryEndInput.value = values.endTime || '';
    els.entryStatusInput.value = values.status || '';
  }
  els.entryDraftStatus.textContent = draft ? (!entry && id ? '원본이 삭제되어 초안을 새 기록으로 복원했어요.' : '이 기기에 보관한 초안을 복원했어요.') : '닫거나 새로고침해도 작성 중인 내용을 보관합니다.';
  els.entryError.textContent = '';
  els.toast.classList.add('hidden');
  els.recordActions.classList.add('hidden');
  els.entryOverlay.classList.remove('hidden');
  els.entryTitleInput.focus();
}

function closeEntryEditor() {
  if (!saveManualDraft()) return;
  els.entryOverlay.classList.add('hidden');
  els.aiFab.setAttribute('aria-expanded', 'false');
  editorSource = null;
  manualDraftKey = null;
  manualDraftDirty = false;
}

function handleEntrySave(event) {
  event.preventDefault();
  try {
    const date = els.entryDateInput.value;
    commitEntry({ title: els.entryTitleInput.value, date, category: els.entryCategoryInput.value,
      startTime: els.entryStartInput.value, endTime: els.entryEndInput.value, status: els.entryStatusInput.value }, editorSource);
    clearManualDraft(); closeEntryEditor();
    setAppView('daily');
    selectDate(date);
    render();
    showToast('기록을 저장했어요.');
  } catch (error) { els.entryError.textContent = error.message || '기록을 저장하지 못했습니다.'; }
}

function offerUndo(action, message) {
  clearTimeout(undoTimer);
  undoAction = { ...action, expires: Date.now() + 10000 };
  els.undoMessage.textContent = message;
  els.undoBanner.classList.remove('hidden');
  undoTimer = setTimeout(() => { undoAction = null; els.undoBanner.classList.add('hidden'); }, 10000);
}

function undoDelete() {
  if (!undoAction || undoAction.expires < Date.now()) return;
  const action = undoAction;
  const entries = loadEntries(action.date);
  const restored = action.entries.filter(entry => !entries.some(item => item.id === entry.id));
  const changes = restored.length || action.meta ? [[entriesStorageKey(action.date), entries.concat(restored)]] : [];
  if (action.templates) {
    const currentTemplates = loadTemplates();
    changes.push([TEMPLATES_KEY, currentTemplates.concat(action.templates.filter(template => !currentTemplates.some(current => current.id === template.id || compactName(current.name) === compactName(template.name))))]);
  }
  if (action.meta) {
    const current = loadDayMeta(action.date);
    changes.push([dayMetaStorageKey(action.date), { motto: current.motto || action.meta.motto,
      notes: current.notes && action.meta.notes && current.notes !== action.meta.notes ? `${action.meta.notes}\n${current.notes}` : current.notes || action.meta.notes }]);
  }
  try {
    writeRecords(changes);
    clearTimeout(undoTimer);
    undoAction = null;
    els.undoBanner.classList.add('hidden');
    render(); renderDayMeta(); renderTemplates();
    showToast(action.templates ? '템플릿을 복원했어요.' : `${formatDateLabel(action.date)} 기록을 복원했어요.`);
  } catch (error) { showToast('복원하지 못했습니다. 저장 공간을 확인하세요.'); }
}

function searchEntries({ query = '', category = '', from = '', to = '' } = {}) {
  if ((from && !isValidDateKey(from)) || (to && !isValidDateKey(to)) || (from && to && from > to)) throw new Error('검색 날짜 범위를 확인하세요.');
  const results = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key.startsWith('pbl_timetracker_entries_') || !isBackupKey(key)) continue;
    const date = key.slice(-10);
    if ((from && date < from) || (to && date > to)) continue;
    loadEntries(date).forEach(entry => {
      if (category && entry.category !== category) return;
      if (!entry.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) return;
      results.push({ date, entry });
    });
  }
  return results.sort((a, b) => b.date.localeCompare(a.date) || (a.entry.startTime || '99:99').localeCompare(b.entry.startTime || '99:99'));
}

function renderSearch(event) {
  if (event) event.preventDefault();
  els.searchResults.innerHTML = '';
  populateCategorySelect(els.searchCategory, { keys: allCategoryKeys(), all: true });
  try {
    const results = searchEntries({ query: els.searchQuery.value, category: els.searchCategory.value, from: els.searchFrom.value, to: els.searchTo.value });
    els.searchCount.textContent = results.length ? `${results.length}건${results.length > 100 ? ' · 최근 100건 표시' : ''}` : '조건에 맞는 기록이 없어요.';
    results.slice(0, 100).forEach(({ date, entry }) => {
      const row = document.createElement('div'); row.className = 'search-result';
      const open = document.createElement('button'); open.type = 'button'; open.className = 'search-result-open';
      const title = document.createElement('strong'); title.textContent = entry.title;
      const detail = document.createElement('span'); detail.textContent = `${date} · ${categoryLabel(entry.category)} · ${entry.startTime || '시간 미지정'}`;
      open.appendChild(title); open.appendChild(detail);
      open.addEventListener('click', () => { els.searchOverlay.classList.add('hidden'); setAppView('daily'); selectDate(date); });
      const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'activity-edit'; edit.textContent = '수정';
      edit.addEventListener('click', () => { els.searchOverlay.classList.add('hidden'); openEntryEditor(entry.id, date); });
      row.appendChild(open); row.appendChild(edit); els.searchResults.appendChild(row);
    });
  } catch (error) { els.searchCount.textContent = error.message; }
}

function toggleRecordActions() {
  const open = els.recordActions.classList.contains('hidden');
  els.recordActions.classList.toggle('hidden', !open);
  els.aiFab.setAttribute('aria-expanded', String(open));
}

function initializeSync() {
  const hosted = ENV_CONFIG.cloudSync && window.location && /^https?:$/.test(window.location.protocol);
  if (!hosted || !window.DailySync) {
    els.syncStatus.textContent = '로컬 실행 중 · 온라인 웹앱에서 기기 간 동기화를 사용할 수 있어요.';
    els.syncNowBtn.disabled = true;
    return;
  }
  syncClient = new window.DailySync({ storage: localStorage, isRecordKey: isBackupKey,
    fetchImpl: (...args) => fetch(...args),
    onRemote: () => {
      render();
      if (document.activeElement !== els.mottoInput && document.activeElement !== els.notesInput) renderDayMeta();
      renderTemplates();
      renderCategoryList();
    },
    onStatus: status => {
      els.syncStatus.textContent = status.message;
      setAppStatus(status.message, status.state);
      els.syncAccount.textContent = status.user ? `연결 계정: ${status.user.displayName}` : '';
      els.syncConflicts.classList.toggle('hidden', status.state !== 'conflict');
      els.syncNowBtn.disabled = status.state === 'syncing';
      els.syncRecoveryBtn.classList.toggle('hidden', !localStorage.getItem('pbl_timetracker_sync_recovery'));
    }
  });
  els.syncNowBtn.addEventListener('click', () => syncClient.sync());
  const resolve = async useCloud => {
    if (!confirm(useCloud ? '겹친 기록을 클라우드 내용으로 바꿀까요? 현재 내용은 복구 파일로 남깁니다.' : '겹친 기록에 이 기기의 내용을 사용할까요? 클라우드 내용은 복구 파일로 남깁니다.')) return;
    try { await syncClient.resolve(useCloud); }
    catch (error) { els.syncStatus.textContent = '복구 파일을 저장하지 못해 변경하지 않았습니다. 기록을 먼저 백업하세요.'; }
  };
  els.syncUseCloudBtn.addEventListener('click', () => resolve(true));
  els.syncUseLocalBtn.addEventListener('click', () => resolve(false));
  els.syncRecoveryBtn.addEventListener('click', () => {
    const raw = localStorage.getItem('pbl_timetracker_sync_recovery');
    if (!raw) return;
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `daily-conflict-backup-${todayDateStr()}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  window.addEventListener('online', () => syncClient.sync());
  window.addEventListener('offline', () => setAppStatus('오프라인 · 변경은 이 기기에 보관됩니다.', 'offline'));
  window.addEventListener('storage', event => { if (event.key && isBackupKey(event.key)) syncClient.sync(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncClient.sync(); });
  setInterval(() => { if (document.visibilityState === 'visible') syncClient.sync(); }, 15000);
  syncClient.sync();
}

// ---- Live timer and pomodoro (device-local; see PRD FR-57 to FR-66) ----
// Only timestamps are stored, so a reload, sleep or app update just recomputes the display from the clock.
function nowMs() {
  return Date.now();
}

function validTimer(value) {
  const finite = (number) => typeof number === 'number' && Number.isFinite(number);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (!['stopwatch', 'pomodoro'].includes(value.mode) || typeof value.title !== 'string' || typeof value.category !== 'string' || !finite(value.startedAt)) return false;
  if (value.mode === 'stopwatch') return true;
  return ['focus', 'break'].includes(value.phase) && finite(value.phaseStartedAt) && (value.pausedAt === null || finite(value.pausedAt))
    && Number.isInteger(value.focusMin) && value.focusMin >= TIMER_FOCUS_RANGE[0] && value.focusMin <= TIMER_FOCUS_RANGE[1]
    && Number.isInteger(value.breakMin) && value.breakMin >= TIMER_BREAK_RANGE[0] && value.breakMin <= TIMER_BREAK_RANGE[1]
    && Number.isInteger(value.cycle) && value.cycle >= 1 && Number.isInteger(value.done) && value.done >= 0;
}

function readTimer() {
  return readJSON(TIMER_KEY, null, (value) => value === null || validTimer(value));
}

// Written directly (not via writeRecords): the running timer is not a record and never syncs.
function writeTimer(state) {
  if (state === null) localStorage.removeItem(TIMER_KEY);
  else localStorage.setItem(TIMER_KEY, JSON.stringify(state));
}

function readTimerPrefs() {
  const prefs = readJSON(TIMER_PREFS_KEY, {}, (value) => value && typeof value === 'object' && !Array.isArray(value));
  const clampInt = (value, range, fallback) => Number.isInteger(value) && value >= range[0] && value <= range[1] ? value : fallback;
  return {
    sound: prefs.sound !== false,
    mode: prefs.mode === 'pomodoro' ? 'pomodoro' : 'stopwatch',
    focusMin: clampInt(prefs.focusMin, TIMER_FOCUS_RANGE, 25),
    breakMin: clampInt(prefs.breakMin, TIMER_BREAK_RANGE, 5),
    category: typeof prefs.category === 'string' && allCategoryKeys().includes(prefs.category) ? prefs.category : 'study'
  };
}

function saveTimerPrefs(patch) {
  try { localStorage.setItem(TIMER_PREFS_KEY, JSON.stringify({ ...readTimerPrefs(), ...patch })); } catch (error) { /* preferences are optional */ }
}

function timerClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = String(Math.floor(total % 3600 / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

function timeOfDay(ms) {
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function timerPhaseMs(state) {
  return (state.phase === 'focus' ? state.focusMin : state.breakMin) * 60000;
}

// An entry always belongs to the day the session started; entrySpan wraps past midnight, and a span of 24h or more is clamped.
function timerEntryInput(state, title, startMs, endMs) {
  const end = Math.min(endMs, startMs + (DAY_MINUTES - 1) * 60000);
  if (end - startMs < 60000) return null;
  const startTime = timeOfDay(startMs);
  const endTime = timeOfDay(end);
  if (startTime === endTime) return null;
  const category = allCategoryKeys().includes(state.category) ? state.category : 'other';
  return { id: `t${startMs}`, title, category, date: keyFromDate(new Date(startMs)), startTime, endTime, status: 'done' };
}

function timerDefaultTitle(state) {
  return state.title || (state.mode === 'pomodoro' ? '집중 시간' : '타이머 기록');
}

// Fixed ids make a session recorded twice (two tabs, retry after a failed state write) a no-op instead of a duplicate.
function recordTimerEntry(input) {
  if (!input) return null;
  if (loadEntries(input.date).some(entry => entry.id === input.id)) return null;
  return commitEntry(input);
}

// Advances pomodoro phases up to `now` from timestamps; returns focus sessions to record. Mutates `state`.
function settleTimer(state, now) {
  const result = { records: [], changes: 0, lapsed: false };
  if (state.mode !== 'pomodoro' || state.pausedAt !== null) return result;
  let guard = 0;
  for (;;) {
    const end = state.phaseStartedAt + timerPhaseMs(state);
    if (now < end) break;
    if (++guard > TIMER_MAX_CATCHUP) { state.phaseStartedAt = now; result.lapsed = true; break; }
    if (state.phase === 'focus') {
      result.records.push({ start: state.phaseStartedAt, end });
      state.done += 1;
      state.phase = 'break';
    } else {
      state.phase = 'focus';
      state.cycle += 1;
    }
    state.phaseStartedAt = end;
    result.changes += 1;
  }
  return result;
}

function timerView(state, now) {
  if (state.mode === 'stopwatch') {
    const elapsed = Math.max(0, now - state.startedAt);
    return { clock: timerClock(elapsed), label: '스톱워치', detail: `${timeOfDay(state.startedAt)}에 시작`, progress: null, paused: false, phase: 'focus', elapsed };
  }
  const length = timerPhaseMs(state);
  const reference = state.pausedAt !== null ? state.pausedAt : now;
  const elapsed = Math.min(length, Math.max(0, reference - state.phaseStartedAt));
  const label = `${state.phase === 'focus' ? '집중' : '휴식'}${state.pausedAt !== null ? ' · 일시정지' : ''}`;
  return { clock: timerClock(Math.ceil((length - elapsed) / 1000) * 1000), label, paused: state.pausedAt !== null, phase: state.phase,
    detail: `${state.cycle}회차 · 완료한 집중 ${state.done}회`, progress: elapsed / length, elapsed };
}

function startTimer(input, now = nowMs()) {
  if (readTimer()) throw new Error('이미 실행 중인 타이머가 있어요.');
  const mode = input.mode === 'pomodoro' ? 'pomodoro' : 'stopwatch';
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title.length > 80) throw new Error('활동은 80자 이내로 입력하세요.');
  if (!allCategoryKeys().includes(input.category)) throw new Error('분류를 선택하세요.');
  const state = { mode, title, category: input.category, startedAt: now };
  if (mode === 'pomodoro') {
    const focusMin = Number(input.focusMin);
    const breakMin = Number(input.breakMin);
    if (!Number.isInteger(focusMin) || focusMin < TIMER_FOCUS_RANGE[0] || focusMin > TIMER_FOCUS_RANGE[1]) throw new Error(`집중 시간은 ${TIMER_FOCUS_RANGE[0]}~${TIMER_FOCUS_RANGE[1]}분의 정수로 입력하세요.`);
    if (!Number.isInteger(breakMin) || breakMin < TIMER_BREAK_RANGE[0] || breakMin > TIMER_BREAK_RANGE[1]) throw new Error(`휴식 시간은 ${TIMER_BREAK_RANGE[0]}~${TIMER_BREAK_RANGE[1]}분의 정수로 입력하세요.`);
    Object.assign(state, { focusMin, breakMin, phase: 'focus', phaseStartedAt: now, pausedAt: null, cycle: 1, done: 0 });
  }
  try { writeTimer(state); } catch (error) { throw new Error('타이머를 저장하지 못했어요. 저장 공간을 확인하세요.'); }
  saveTimerPrefs({ mode, category: state.category, ...(mode === 'pomodoro' ? { focusMin: state.focusMin, breakMin: state.breakMin } : {}) });
  return state;
}

// Records the focus sessions a settle produced, then persists the new phase. Entries go first so a failed write keeps the old state and retries.
function applyTimerSettle(state, result, title) {
  const recorded = result.records.map(record => recordTimerEntry(timerEntryInput(state, title, record.start, record.end))).filter(Boolean);
  writeTimer(state);
  return recorded;
}

function stopTimer(now = nowMs()) {
  const state = readTimer();
  if (!state) return { recorded: [], none: true };
  const title = timerDefaultTitle(state);
  const records = [];
  if (state.mode === 'pomodoro') {
    const result = settleTimer(state, now);
    records.push(...result.records);
    if (state.phase === 'focus') records.push({ start: state.phaseStartedAt, end: state.pausedAt !== null ? state.pausedAt : now });
  } else {
    records.push({ start: state.startedAt, end: now });
  }
  const recorded = records.map(record => recordTimerEntry(timerEntryInput(state, title, record.start, record.end))).filter(Boolean);
  writeTimer(null);
  return { recorded, state, tooShort: records.length > 0 && !recorded.length && records.every(record => record.end - record.start < 60000) };
}

function cancelTimer() {
  const state = readTimer();
  if (!state) return false;
  writeTimer(null);
  return true;
}

function pauseTimer(now = nowMs()) {
  const state = readTimer();
  if (!state || state.mode !== 'pomodoro' || state.pausedAt !== null) return null;
  const result = settleTimer(state, now);
  if (result.changes || result.lapsed) applyTimerSettle(state, result, timerDefaultTitle(state));
  if (state.pausedAt !== null) return state;
  state.pausedAt = now;
  writeTimer(state);
  return state;
}

function resumeTimer(now = nowMs()) {
  const state = readTimer();
  if (!state || state.mode !== 'pomodoro' || state.pausedAt === null) return null;
  state.phaseStartedAt += Math.max(0, now - state.pausedAt);
  state.pausedAt = null;
  writeTimer(state);
  return state;
}

function skipTimerPhase(now = nowMs()) {
  const state = readTimer();
  if (!state || state.mode !== 'pomodoro') return null;
  const title = timerDefaultTitle(state);
  const result = settleTimer(state, now);
  const records = result.records.slice();
  if (state.phase === 'focus') {
    records.push({ start: state.phaseStartedAt, end: state.pausedAt !== null ? state.pausedAt : now });
    state.done += 1;
    state.phase = 'break';
  } else {
    state.phase = 'focus';
    state.cycle += 1;
  }
  state.phaseStartedAt = now;
  state.pausedAt = null;
  const recorded = applyTimerSettle(state, { records }, title);
  return { state, recorded };
}

function updateTimerMeta({ title, category }) {
  const state = readTimer();
  if (!state) return null;
  if (typeof title === 'string' && title.trim() && title.trim().length <= 80) state.title = title.trim();
  if (typeof category === 'string' && allCategoryKeys().includes(category)) state.category = category;
  writeTimer(state);
  return state;
}

function recentTimerActivities(limit = 5, days = 14) {
  const seen = new Set();
  const found = [];
  const day = dateFromKey(todayDateStr());
  for (let i = 0; i < days && found.length < limit; i++) {
    const entries = loadEntries(keyFromDate(day));
    entries.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).forEach(entry => {
      const key = `${entry.category}|${entry.title}`;
      if (found.length < limit && !seen.has(key) && entry.title.length <= 80 && allCategoryKeys().includes(entry.category)) { seen.add(key); found.push({ title: entry.title, category: entry.category }); }
    });
    day.setDate(day.getDate() - 1);
  }
  return found;
}

function timerSummary(entry) {
  const minutes = entryDurationMinutes(entry);
  return `${entry.title} ${minutes >= 60 ? `${Math.floor(minutes / 60)}시간 ${minutes % 60}분` : `${minutes}분`}`;
}

function unlockTimerAudio() {
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    timerAudio = timerAudio || new Context();
    if (timerAudio.state === 'suspended') timerAudio.resume();
  } catch (error) { timerAudio = null; }
}

function playTimerChime(nextPhase) {
  if (!readTimerPrefs().sound) return;
  try {
    unlockTimerAudio();
    if (!timerAudio) return;
    const start = timerAudio.currentTime;
    (nextPhase === 'break' ? [660, 880] : [880, 660]).forEach((frequency, index) => {
      const oscillator = timerAudio.createOscillator();
      const gain = timerAudio.createGain();
      const at = start + index * 0.25;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.18, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      oscillator.connect(gain);
      gain.connect(timerAudio.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.24);
    });
    if (navigator.vibrate) navigator.vibrate(120);
  } catch (error) { /* sound is a bonus; the visual cue always shows */ }
}

function announceTimer(message) {
  if (els.timerAnnounce) els.timerAnnounce.textContent = message;
}

function phaseMessage(state, changes) {
  const now = state.phase === 'break' ? `집중 ${state.done}회를 마쳤어요. ${state.breakMin}분 쉬어요.` : `휴식이 끝났어요. 집중 ${state.cycle}회차를 시작해요.`;
  return changes > 1 ? `자리를 비운 사이 단계가 넘어갔어요. ${now}` : now;
}

function notifyPhaseChange(state, changes) {
  const message = phaseMessage(state, changes);
  announceTimer(message);
  showToast(message);
  playTimerChime(state.phase);
}

function renderTimer(state, now = nowMs()) {
  if (!els.timerBar || typeof els.timerBar.replaceChildren !== 'function') return;
  const running = Boolean(state);
  els.timerBar.classList.toggle('hidden', !running);
  els.timerSetup.classList.toggle('hidden', running);
  els.timerRunning.classList.toggle('hidden', !running);
    els.homeTimerLabel.textContent = running ? '타이머 실행 중 · 열어서 확인' : '타이머 · 포모도로 시작';
  if (!running) {
    document.title = timerBaseTitle;
    return;
  }
  const view = timerView(state, now);
  const title = timerDefaultTitle(state);
  els.timerBar.classList.toggle('is-break', view.phase === 'break');
  els.timerBar.classList.toggle('is-paused', view.paused);
  els.timerBarTitle.textContent = title;
  els.timerBarPhase.textContent = `${categoryLabel(state.category)} · ${view.label}`;
  els.timerBarClock.textContent = view.clock;
  els.timerPhase.textContent = view.label;
  els.timerPhase.classList.toggle('is-break', view.phase === 'break');
  els.timerClock.textContent = view.clock;
  els.timerDetail.textContent = view.detail;
  els.timerProgress.classList.toggle('hidden', view.progress === null);
  els.timerProgressBar.style.width = `${Math.round((view.progress || 0) * 100)}%`;
  els.timerPauseBtn.classList.toggle('hidden', state.mode !== 'pomodoro');
  els.timerSkipBtn.classList.toggle('hidden', state.mode !== 'pomodoro');
  els.timerPauseBtn.textContent = view.paused ? '이어하기' : '일시정지';
  els.timerSkipBtn.textContent = state.phase === 'focus' ? '휴식으로 넘기기' : '집중으로 넘기기';
  document.title = `${view.clock} ${view.label} · ${timerBaseTitle}`;
  if (state.mode === 'stopwatch') {
    const bucket = Math.floor(view.elapsed / TIMER_ANNOUNCE_MS);
    if (bucket > 0 && bucket !== timerAnnouncedBucket) announceTimer(`${title} ${bucket * TIMER_ANNOUNCE_MS / 60000}분 경과`);
    timerAnnouncedBucket = bucket;
  }
}

function refreshAfterTimerRecord() {
  render();
}

function tickTimer() {
  const state = readTimer();
  if (!state) {
    stopTimerTicker();
    renderTimer(null);
    return;
  }
  const now = nowMs();
  const result = settleTimer(state, now);
  if (result.changes || result.lapsed) {
    try {
      const recorded = applyTimerSettle(state, result, timerDefaultTitle(state));
      if (recorded.length) refreshAfterTimerRecord();
      if (result.lapsed) showToast('오래 자리를 비워 일부 구간은 기록하지 않았어요.');
      else notifyPhaseChange(state, result.changes);
    } catch (error) {
      setAppStatus('타이머 기록을 저장하지 못했어요. 저장 공간을 확인하세요.', 'error');
      return;
    }
  }
  renderTimer(state, now);
}

function startTimerTicker() {
  if (timerTickId !== null || typeof setInterval !== 'function') return;
  timerTickId = setInterval(tickTimer, 1000);
}

function stopTimerTicker() {
  if (timerTickId !== null) clearInterval(timerTickId);
  timerTickId = null;
}

function syncTimerUI() {
  const state = readTimer();
  if (state) startTimerTicker(); else stopTimerTicker();
  timerAnnouncedBucket = 0;
  tickTimer();
}

function readTimerForm() {
  const mode = els.timerSetup.querySelector('input[name="timer-mode"]:checked');
  return { mode: mode ? mode.value : 'stopwatch', title: els.timerTitleInput.value, category: els.timerCategoryInput.value,
    focusMin: els.timerFocusInput.value.trim() === '' ? NaN : Number(els.timerFocusInput.value),
    breakMin: els.timerBreakInput.value.trim() === '' ? NaN : Number(els.timerBreakInput.value) };
}

function updateTimerModeFields() {
  const mode = els.timerSetup.querySelector('input[name="timer-mode"]:checked');
  els.timerPomoFields.classList.toggle('hidden', !mode || mode.value !== 'pomodoro');
}

function renderTimerRecent() {
  const recent = recentTimerActivities();
  els.timerRecent.classList.toggle('hidden', !recent.length);
  els.timerRecentList.replaceChildren(...recent.map(item => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = `${item.title} · ${categoryLabel(item.category)}`;
    chip.addEventListener('click', () => handleTimerStart({ ...readTimerForm(), title: item.title, category: item.category }));
    return chip;
  }));
}

function openTimerModal() {
  const prefs = readTimerPrefs();
  const state = readTimer();
  timerOpener = document.activeElement;
  els.recordActions.classList.add('hidden');
  els.aiFab.setAttribute('aria-expanded', 'false');
  populateCategorySelect(els.timerCategoryInput, { selected: prefs.category });
  if (!state) {
    const radio = els.timerSetup.querySelector(`input[name="timer-mode"][value="${prefs.mode}"]`);
    if (radio) radio.checked = true;
    els.timerFocusInput.value = String(prefs.focusMin);
    els.timerBreakInput.value = String(prefs.breakMin);
    els.timerError.textContent = '';
    updateTimerModeFields();
    renderTimerRecent();
  } else {
    populateCategorySelect(els.timerRunCategory, { keys: activeCategoryKeys().concat(state.category), selected: state.category });
    els.timerRunTitle.value = state.title;
    els.timerRunTitle.placeholder = timerDefaultTitle(state);
    els.timerRunError.textContent = '';
  }
  els.timerSoundInput.checked = prefs.sound;
  els.timerOverlay.classList.remove('hidden');
  syncTimerUI();
  (state ? els.timerHeading : els.timerTitleInput).focus();
}

function closeTimerModal() {
  els.timerOverlay.classList.add('hidden');
  if (timerOpener && typeof timerOpener.focus === 'function' && document.contains(timerOpener)) timerOpener.focus();
  timerOpener = null;
}

function handleTimerStart(input) {
  els.timerError.textContent = '';
  try {
    unlockTimerAudio();
    const state = startTimer(input);
    announceTimer(state.mode === 'pomodoro' ? `포모도로를 시작했어요. 집중 ${state.focusMin}분.` : '타이머를 시작했어요.');
    const opener = timerOpener;
    openTimerModal();
    timerOpener = opener;
  } catch (error) { els.timerError.textContent = error.message; }
}

function showTimerStopResult(outcome) {
  if (outcome.recorded.length) {
    refreshAfterTimerRecord();
    const first = outcome.recorded[0];
    showToast(outcome.recorded.length > 1 ? `집중 ${outcome.recorded.length}회를 기록했어요.` : `기록했어요 · ${timerSummary(first)}`);
  } else if (outcome.tooShort) {
    showToast('1분 미만이라 기록하지 않고 종료했어요.');
  } else {
    showToast('타이머를 종료했어요. 휴식 시간은 기록하지 않아요.');
  }
}

function handleTimerStop() {
  try {
    const outcome = stopTimer();
    closeTimerModal();
    syncTimerUI();
    announceTimer('타이머를 종료했어요.');
    showTimerStopResult(outcome);
  } catch (error) { els.timerRunError.textContent = error.message || '기록을 저장하지 못했어요. 타이머는 유지됩니다.'; }
}

function handleTimerCancel() {
  const state = readTimer();
  if (!state) return;
  const long = timerView(state, nowMs()).elapsed >= 60000;
  if (long && !confirm('이번 구간을 기록하지 않고 타이머를 취소할까요? 이미 기록된 집중 구간은 유지돼요.')) return;
  cancelTimer();
  closeTimerModal();
  syncTimerUI();
  announceTimer('타이머를 취소했어요.');
  showToast('타이머를 취소했어요. 기록하지 않았어요.');
}

function handleTimerPause() {
  const state = readTimer();
  if (!state || state.mode !== 'pomodoro') return;
  const next = state.pausedAt !== null ? resumeTimer() : pauseTimer();
  announceTimer(next && next.pausedAt !== null ? '일시정지했어요.' : '이어서 진행해요.');
  tickTimer();
}

function handleTimerSkip() {
  try {
    const outcome = skipTimerPhase();
    if (!outcome) return;
    if (outcome.recorded.length) { refreshAfterTimerRecord(); showToast(`기록했어요 · ${timerSummary(outcome.recorded[0])}`); }
    announceTimer(outcome.state.phase === 'break' ? `휴식 ${outcome.state.breakMin}분을 시작해요.` : `집중 ${outcome.state.cycle}회차를 시작해요.`);
    playTimerChime(outcome.state.phase);
    tickTimer();
  } catch (error) { els.timerRunError.textContent = error.message || '기록을 저장하지 못했어요.'; }
}

function handleTimerMetaInput() {
  const state = updateTimerMeta({ title: els.timerRunTitle.value, category: els.timerRunCategory.value });
  if (state) renderTimer(state);
}

function initTimer() {
  timerBaseTitle = document.title;
  syncTimerUI();
}

function minutesToTime(minutes) {
  const value = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function dayGaps(date, entries, minGap = GAP_MIN_MINUTES) {
  const intervals = entries.map(entry => intervalForEntry(date, entry)).filter(Boolean).sort((a, b) => a.start - b.start);
  if (!intervals.length) return [];
  const [y, m, d] = date.split('-').map(Number);
  const base = Date.UTC(y, m - 1, d) / 60000;
  const gaps = [];
  let end = intervals[0].end;
  intervals.slice(1).forEach(interval => {
    if (interval.start - end >= minGap) {
      const start = end - base;
      gaps.push({ start, end: interval.start - base, minutes: interval.start - end, startTime: minutesToTime(start), endTime: minutesToTime(interval.start - base) });
    }
    end = Math.max(end, interval.end);
  });
  return gaps;
}

function gapSlot(gap) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'gap-slot';
  const label = document.createElement('span');
  label.textContent = `빈 시간 ${gap.startTime}–${gap.endTime} · ${formatHours(gap.minutes)}`;
  const action = document.createElement('strong');
  action.textContent = '기록하기';
  button.appendChild(label);
  button.appendChild(action);
  button.setAttribute('aria-label', `${gap.startTime}부터 ${gap.endTime}까지 빈 시간 ${formatHours(gap.minutes)}, 기록하기`);
  button.addEventListener('click', () => {
    openEntryEditor();
    els.entryStartInput.value = gap.startTime;
    els.entryEndInput.value = gap.endTime;
  });
  return button;
}

function shortHours(minutes) {
  if (minutes < 60) return `${minutes}분`;
  return `${Number((minutes / 60).toFixed(1))}시간`;
}

function weekChartData(dates = currentWeekKeys()) {
  return dates.map(date => ({ date, label: WEEKDAY_LABELS[dateFromKey(date).getDay()], minutes: summarizeDay(loadEntries(date)).totalMinutes }));
}

function renderWeekChart(dates) {
  if (!els.weekChart || typeof els.weekChart.replaceChildren !== 'function') return;
  const data = weekChartData(dates);
  const max = Math.max(0, ...data.map(item => item.minutes));
  els.weekChart.replaceChildren();
  data.forEach(item => {
    const column = document.createElement('button');
    column.type = 'button';
    column.className = 'chart-col';
    column.classList.toggle('is-selected', item.date === selectedDate);
    const text = `${item.date.slice(5).replace('-', '/')} (${item.label}) ${item.minutes ? formatHours(item.minutes) : '기록 없음'}`;
    column.title = text;
    column.setAttribute('aria-label', `${text}, 이 날 일정 보기`);
    const value = document.createElement('span');
    value.className = 'chart-value';
    if (item.minutes && item.minutes === max) value.textContent = shortHours(item.minutes);
    const track = document.createElement('span');
    track.className = 'chart-track';
    const bar = document.createElement('span');
    bar.className = 'chart-bar';
    bar.style.height = max ? `${Math.max(item.minutes ? 3 : 0, item.minutes / max * 100)}%` : '0%';
    track.appendChild(bar);
    const label = document.createElement('span');
    label.className = 'chart-label';
    label.textContent = item.label;
    column.appendChild(value);
    column.appendChild(track);
    column.appendChild(label);
    column.addEventListener('click', () => { selectDate(item.date); setAppView('daily'); });
    els.weekChart.appendChild(column);
  });
}

function activeMonthKey() {
  return viewMonth || selectedDate.slice(0, 7);
}

function shiftMonth(monthKey, offset) {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthDates(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, i) => `${monthKey}-${String(i + 1).padStart(2, '0')}`);
}

function monthLevel(minutes) {
  if (!minutes) return 0;
  return minutes < 60 ? 1 : minutes < 180 ? 2 : minutes < 360 ? 3 : 4;
}

function monthSummary(monthKey) {
  const days = monthDates(monthKey).map(date => {
    const minutes = summarizeDay(loadEntries(date)).totalMinutes;
    return { date, minutes, level: monthLevel(minutes) };
  });
  const totalMinutes = days.reduce((sum, day) => sum + day.minutes, 0);
  const recordedDays = days.filter(day => day.minutes > 0).length;
  return { monthKey, days, totalMinutes, recordedDays, leadingBlanks: dateFromKey(days[0].date).getDay() };
}

function renderMonth() {
  if (!els.monthGrid || typeof els.monthGrid.replaceChildren !== 'function') return;
  const summary = monthSummary(activeMonthKey());
  const [y, m] = summary.monthKey.split('-').map(Number);
  els.monthLabel.textContent = `${y}년 ${m}월`;
  els.monthSummary.textContent = summary.recordedDays
    ? `기록한 날 ${summary.recordedDays}일 · 합산 ${formatHours(summary.totalMinutes)} · 기록한 날 평균 ${formatHours(Math.round(summary.totalMinutes / summary.recordedDays))}`
    : '이 달에는 시간 기록이 없어요.';
  els.monthGrid.replaceChildren();
  WEEKDAY_LABELS.forEach(name => {
    const head = document.createElement('span');
    head.className = 'month-weekday';
    head.textContent = name;
    els.monthGrid.appendChild(head);
  });
  for (let i = 0; i < summary.leadingBlanks; i++) els.monthGrid.appendChild(document.createElement('span'));
  summary.days.forEach(day => {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `month-cell level-${day.level}`;
    cell.classList.toggle('is-selected', day.date === selectedDate);
    cell.classList.toggle('is-today', day.date === todayDateStr());
    const num = document.createElement('span');
    num.className = 'month-day';
    num.textContent = String(Number(day.date.slice(8)));
    const value = document.createElement('span');
    value.className = 'month-value';
    value.textContent = day.minutes ? shortHours(day.minutes) : '';
    cell.appendChild(num);
    cell.appendChild(value);
    cell.title = `${day.date} ${day.minutes ? formatHours(day.minutes) : '기록 없음'}`;
    cell.setAttribute('aria-label', `${formatDateLabel(day.date)} ${day.minutes ? formatHours(day.minutes) : '기록 없음'}, 이 날 일정 보기`);
    cell.addEventListener('click', () => { selectDate(day.date); setAppView('daily'); });
    els.monthGrid.appendChild(cell);
  });
}

function moveMonth(offset) {
  viewMonth = shiftMonth(activeMonthKey(), offset);
  renderMonth();
}

function icsEscape(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function icsFold(line) {
  const parts = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const code = char.codePointAt(0);
    const size = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes + size > 75) { parts.push(current); current = ' '; bytes = 1; }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n');
}

function icsLocal(date) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
}

function buildIcs(records, stampMs = Date.now()) {
  const stamp = new Date(stampMs).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const statusText = { done: '완료', missed: '못 했어요' };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DAILY//Time Tracker//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:DAILY 기록'];
  let count = 0;
  records.forEach(({ date, entry }) => {
    const duration = entryDurationMinutes(entry);
    if (duration === null || entry.status === 'missed') return;
    const [y, m, d] = date.split('-').map(Number);
    const start = minutesFromTime(entry.startTime);
    const label = categoryLabel(entry.category);
    lines.push('BEGIN:VEVENT', `UID:${date}-${entry.id}@daily-time-tracker`, `DTSTAMP:${stamp}`,
      `DTSTART:${icsLocal(new Date(y, m - 1, d, 0, start))}`, `DTEND:${icsLocal(new Date(y, m - 1, d, 0, start + duration))}`,
      `SUMMARY:${icsEscape(entry.title)}`, `CATEGORIES:${icsEscape(label)}`,
      `DESCRIPTION:${icsEscape(`DAILY · ${label} · ${statusText[entry.status] || '기록됨'}`)}`, 'END:VEVENT');
    count++;
  });
  lines.push('END:VCALENDAR');
  return { text: lines.map(icsFold).join('\r\n') + '\r\n', count };
}

function exportIcs() {
  const monthKey = activeMonthKey();
  const records = monthDates(monthKey).flatMap(date => loadEntries(date).map(entry => ({ date, entry })));
  const { text, count } = buildIcs(records);
  const [y, m] = monthKey.split('-').map(Number);
  if (!count) return showToast(`${y}년 ${m}월에는 내보낼 시간 기록이 없어요.`);
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `daily-${monthKey}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`${y}년 ${m}월 기록 ${count}개를 캘린더 파일(.ics)로 저장했어요.`);
}

function bindEvents() {
  ['entry-title-input', 'entry-date-input', 'entry-category-input', 'entry-start-input', 'entry-end-input', 'entry-status-input'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => { manualDraftDirty = true; saveManualDraft(); });
  });
  els.discardDraftBtn.addEventListener('click', () => {
    if (!confirm('이 기기에 보관한 작성 초안을 비울까요? 저장된 활동은 유지됩니다.')) return;
    const source = editorSource;
    clearManualDraft(); openEntryEditor(source?.id || null, source?.date || selectedDate);
  });
  els.dayInput.addEventListener('input', saveAiDraft);
  els.templateNameInput.addEventListener('input', saveTemplateDraft);
  els.templateTextInput.addEventListener('input', saveTemplateDraft);
  if (window.addEventListener) {
    window.addEventListener('beforeunload', () => { saveManualDraft(); saveAiDraft(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { saveManualDraft(); saveAiDraft(); } });
  }
  els.entryForm.addEventListener('submit', handleEntrySave);
  els.entryCloseBtn.addEventListener('click', closeEntryEditor);
  els.undoBtn.addEventListener('click', undoDelete);
  els.timerSetup.addEventListener('submit', (event) => { event.preventDefault(); handleTimerStart(readTimerForm()); });
  els.timerSetup.addEventListener('change', updateTimerModeFields);
  els.timerCloseBtn.addEventListener('click', closeTimerModal);
  els.timerOverlay.addEventListener('click', (e) => { if (e.target === els.timerOverlay) closeTimerModal(); });
  els.timerBarOpen.addEventListener('click', openTimerModal);
  els.homeTimerBtn.addEventListener('click', openTimerModal);
  els.timerEntryBtn.addEventListener('click', openTimerModal);
  els.timerStopBtn.addEventListener('click', handleTimerStop);
  els.timerCancelBtn.addEventListener('click', handleTimerCancel);
  els.timerPauseBtn.addEventListener('click', handleTimerPause);
  els.timerSkipBtn.addEventListener('click', handleTimerSkip);
  els.timerRunTitle.addEventListener('input', handleTimerMetaInput);
  els.timerRunCategory.addEventListener('change', handleTimerMetaInput);
  els.timerSoundInput.addEventListener('change', () => saveTimerPrefs({ sound: els.timerSoundInput.checked }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncTimerUI(); });
  if (window.addEventListener) window.addEventListener('storage', (event) => { if (event.key === TIMER_KEY) syncTimerUI(); });
  els.manualEntryBtn.addEventListener('click', () => openEntryEditor());
  els.aiEntryBtn.addEventListener('click', () => { els.recordActions.classList.add('hidden'); openAiPanel(); });
  els.searchOpenBtn.addEventListener('click', () => { els.searchOverlay.classList.remove('hidden'); renderSearch(); els.searchQuery.focus(); });
  els.searchCloseBtn.addEventListener('click', () => els.searchOverlay.classList.add('hidden'));
  els.searchForm.addEventListener('submit', renderSearch);
  ['home', 'daily', 'journal', 'stats', 'menu'].forEach(view => {
    els[`nav${view[0].toUpperCase()}${view.slice(1)}`].addEventListener('click', () => setAppView(view));
  });
  els.homeSettingsBtn.addEventListener('click', openSettingsModal);
  els.homeWeekBtn.addEventListener('click', () => setAppView('stats'));
  els.homeAllStatsBtn.addEventListener('click', () => setAppView('stats'));
  els.goalForm.addEventListener('submit', handleGoalSubmit);
  els.goalCategory.addEventListener('change', syncGoalInput);
  els.prevWeekBtn.addEventListener('click', () => moveWeek(-1));
  els.nextWeekBtn.addEventListener('click', () => moveWeek(1));
  els.todayBtn.addEventListener('click', () => selectDate(todayDateStr()));
  els.datePicker.addEventListener('change', () => selectDate(els.datePicker.value));
  els.exportBtn.addEventListener('click', exportBackup);
  els.icsBtn.addEventListener('click', exportIcs);
  els.prevMonthBtn.addEventListener('click', () => moveMonth(-1));
  els.nextMonthBtn.addEventListener('click', () => moveMonth(1));
  els.importBtn.addEventListener('click', () => els.importFile.click());
  els.importFile.addEventListener('change', () => importBackup(els.importFile.files[0]));
  els.settingsBtn.addEventListener('click', openSettingsModal);
  els.settingsCancelBtn.addEventListener('click', closeSettingsModal);
  els.settingsSaveBtn.addEventListener('click', handleSaveSettings);
  els.settingsOverlay.addEventListener('click', (e) => {
    if (e.target === els.settingsOverlay) closeSettingsModal();
  });
  els.modelSelect.addEventListener('change', handleModelSelectChange);
  els.aiFab.addEventListener('click', toggleRecordActions);
  els.aiCloseBtn.addEventListener('click', closeAiPanel);
  els.dayInput.addEventListener('input', updateSubmitEnabled);
  els.dayInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSubmit();
    }
  });
  els.submitBtn.addEventListener('click', handleSubmit);
  els.clearDayBtn.addEventListener('click', clearSelectedDay);
  els.templatesBtn.addEventListener('click', openTemplatesModal);
  els.templatesCloseBtn.addEventListener('click', closeTemplatesModal);
  els.templatesOverlay.addEventListener('click', (e) => {
    if (e.target === els.templatesOverlay) closeTemplatesModal();
  });
  els.categoriesBtn.addEventListener('click', openCategoriesModal);
  els.categoriesCloseBtn.addEventListener('click', closeCategoriesModal);
  els.categoriesOverlay.addEventListener('click', (e) => {
    if (e.target === els.categoriesOverlay) closeCategoriesModal();
  });
  els.categoryForm.addEventListener('submit', handleCategoryAdd);
  els.templateFromDayBtn.addEventListener('click', handleTemplateFromDay);
  els.templateAiBtn.addEventListener('click', handleTemplateAI);
  [els.mottoInput, els.notesInput].forEach((input) => {
    input.addEventListener('input', handleMetaInput);
  });
  document.addEventListener('keydown', handleKeydown);
}

function cacheEls() {
  [
    'app-status', 'time-summary', 'week-chart', 'month-grid', 'month-label', 'month-summary', 'prev-month-btn', 'next-month-btn', 'ics-btn', 'entry-draft-status', 'discard-draft-btn', 'pwa-status', 'install-app-btn', 'update-app-btn',
    'entry-overlay', 'entry-form', 'entry-editor-title', 'entry-close-btn', 'entry-title-input', 'entry-date-input',
    'entry-category-input', 'entry-start-input', 'entry-end-input', 'entry-status-input', 'entry-error',
    'undo-banner', 'undo-message', 'undo-btn', 'record-actions', 'manual-entry-btn', 'ai-entry-btn',
    'search-open-btn', 'search-overlay', 'search-close-btn', 'search-form', 'search-query', 'search-category', 'search-from', 'search-to', 'search-count', 'search-results',
    'review-summary', 'review-categories', 'review-goals', 'sync-status', 'sync-account', 'sync-now-btn', 'sync-conflicts', 'sync-use-cloud-btn', 'sync-use-local-btn',
    'sync-recovery-btn',
    'nav-home', 'home-settings-btn', 'home-week-btn', 'home-all-stats-btn', 'home-progress-value',
    'home-progress-label', 'home-progress-bar', 'home-greeting', 'home-categories', 'home-tasks', 'home-task-count', 'goal-details',
    'app-root', 'view-title', 'nav-daily', 'nav-journal', 'nav-stats', 'nav-menu',
    'stats-week-range', 'stats-cards', 'goal-form', 'goal-category', 'goal-hours', 'goal-message', 'category-stats',
    'prev-week-btn', 'next-week-btn', 'today-btn', 'date-picker', 'export-btn', 'import-btn', 'import-file',
    'settings-btn', 'clear-day-btn', 'week-strip', 'week-total', 'date-text', 'motto-input',
    'timeline', 'todo-list', 'todo-empty-hint',
    'notes-input',
    'timer-bar', 'timer-bar-open', 'timer-bar-title', 'timer-bar-phase', 'timer-bar-clock', 'home-timer-btn', 'home-timer-label', 'timer-entry-btn',
    'timer-overlay', 'timer-heading', 'timer-close-btn', 'timer-setup', 'timer-title-input', 'timer-category-input', 'timer-pomo-fields', 'timer-focus-input', 'timer-break-input',
    'timer-recent', 'timer-recent-list', 'timer-error', 'timer-running', 'timer-phase', 'timer-clock', 'timer-progress', 'timer-progress-bar', 'timer-detail',
    'timer-run-title', 'timer-run-category', 'timer-pause-btn', 'timer-skip-btn', 'timer-stop-btn', 'timer-cancel-btn', 'timer-run-error', 'timer-sound-input', 'timer-announce',
    'ai-fab', 'ai-panel', 'ai-close-btn', 'day-input', 'submit-btn', 'status-message', 'toast',
    'template-chips', 'template-chip-list',
    'categories-btn', 'categories-overlay', 'categories-close-btn', 'category-form', 'category-name-input', 'category-error', 'category-list', 'category-count',
    'templates-btn', 'templates-overlay', 'templates-close-btn', 'template-list', 'template-empty-hint',
    'template-name-input', 'template-text-input', 'template-status', 'template-from-day-btn', 'template-ai-btn',
    'settings-overlay', 'settings-modal', 'api-key-input', 'model-select', 'model-custom-input',
    'settings-cancel-btn', 'settings-save-btn'
  ].forEach((id) => {
    const key = id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    els[key] = document.getElementById(id);
  });
}

function formatDateLabel(dateStr) {
  const d = dateFromKey(dateStr);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()} (${WEEKDAY_LABELS[d.getDay()]})`;
}

function init() {
  cacheEls();
  els.dateText.textContent = formatDateLabel(selectedDate);
  bindEvents();
  render();
  renderDayMeta();
  renderTemplates();
  renderCategoryList();
  updateSubmitEnabled();
  const draft = readDrafts().template;
  if (draft) { els.templateNameInput.value = draft.name || ''; els.templateTextInput.value = draft.text || ''; }
  setAppStatus('이 기기에 저장됨');
  initTimer();
  initializeSync();
  if (window.DailyPWA) window.DailyPWA.initialize({ status: els.pwaStatus, install: els.installAppBtn, update: els.updateAppBtn, saveDrafts: () => saveManualDraft() && saveAiDraft() });
}

init();
