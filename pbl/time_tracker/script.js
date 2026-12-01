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
const STATUSES = ['done', 'missed'];
const STATUS_SYMBOLS = { done: '○', missed: '✕' };
const REFLECTION_FIELDS = ['notes'];
const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const SETTINGS_KEY = 'pbl_timetracker_settings';
const TEMPLATES_KEY = 'pbl_timetracker_templates';
const DEFAULT_MODEL = 'openai/gpt-4o-mini';
const KNOWN_MODELS = ['openai/gpt-4o-mini', 'anthropic/claude-haiku-4.5', 'google/gemini-2.5-flash'];
const VALID_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const HOUR_HEIGHT = 40; // must match --hour-height in style.css
// The sheet runs 04:00 -> 03:59 next day, like a paper planner, so a night's
// sleep isn't split across the top and bottom of the page.
const DAY_START_HOUR = 4;
const DAY_MINUTES = 24 * 60;
const TOAST_MS = 3000;

const ENV_CONFIG = readEnvConfig();
const TODAY_KEY = todayDateStr();
let selectedDate = TODAY_KEY;

const els = {};
let toastTimer = null;

// config.js is generated from .env by build_config.ps1 (run by Open_App.bat);
// it's absent when index.html is opened directly, which is fine.
function readEnvConfig() {
  const cfg = window.APP_CONFIG || {};
  return {
    apiKey: typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '',
    model: typeof cfg.model === 'string' ? cfg.model.trim() : ''
  };
}

function todayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function entriesStorageKey(dateStr) {
  return `pbl_timetracker_entries_${dateStr}`;
}

function dayMetaStorageKey(dateStr) {
  return `pbl_timetracker_day_${dateStr}`;
}

function loadEntries(dateStr) {
  try {
    const raw = localStorage.getItem(entriesStorageKey(dateStr));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveEntries(dateStr, entries) {
  localStorage.setItem(entriesStorageKey(dateStr), JSON.stringify(entries));
}

function loadDayMeta(dateStr) {
  const meta = { motto: '', notes: '' };
  try {
    const raw = localStorage.getItem(dayMetaStorageKey(dateStr));
    const parsed = raw ? JSON.parse(raw) : {};
    Object.keys(meta).forEach((key) => {
      if (typeof parsed[key] === 'string') meta[key] = parsed[key];
    });
  } catch (e) {
    // fall through with empty meta
  }
  return meta;
}

function saveDayMeta(dateStr, meta) {
  localStorage.setItem(dayMetaStorageKey(dateStr), JSON.stringify(meta));
}

function loadStoredSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : ''
    };
  } catch (e) {
    return { apiKey: '', model: '' };
  }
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
기록할 날짜: ${dateStr} (실제 오늘: ${TODAY_KEY})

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
6. category는 다음 중 하나여야 합니다: sleep, exercise, meal, work, study, commute, rest, other.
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
        title: item.title.trim(),
        category: CATEGORY_KEYS.includes(item.category) ? item.category : 'other',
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

function sheetOffset(minutes) {
  return (minutes - DAY_START_HOUR * 60 + DAY_MINUTES) % DAY_MINUTES;
}

// Durations are clamped to the sheet's end (03:59 next day) so long entries
// can't run off the page.
// An entry that starts before the sheet's 04:00 boundary but ends after it on
// the same calendar day (e.g. sleep 00:30-07:00) is shown from 04:00, since
// its pre-04:00 part belongs to the previous day's sheet.
function entrySpan(entry) {
  const dayStart = DAY_START_HOUR * 60;
  let start = minutesFromTime(entry.startTime);
  if (entry.endTime === null) return { startOffset: sheetOffset(start), duration: null };
  const end = minutesFromTime(entry.endTime);
  if (start < dayStart && end > dayStart && end > start) start = dayStart;
  const startOffset = sheetOffset(start);
  let endOffset = sheetOffset(end);
  if (endOffset <= startOffset) endOffset += DAY_MINUTES;
  return { startOffset, duration: Math.min(endOffset, DAY_MINUTES) - startOffset };
}

function entryDurationMinutes(entry) {
  if (entry.startTime === null) return null;
  return entrySpan(entry).duration;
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
  const sunday = dateFromKey(TODAY_KEY);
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
  entries.forEach((entry) => {
    const duration = entryDurationMinutes(entry);
    if (duration === null) return;
    totalMinutes += duration;
    minutesByCategory[entry.category] = (minutesByCategory[entry.category] || 0) + duration;
  });
  const todos = entries.filter((entry) => entry.startTime === null);
  return {
    totalMinutes,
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
    const summary = summarizeDay(loadEntries(dateStr));
    weekMinutes += summary.totalMinutes;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `week-day weekday-${date.getDay()}`;
    if (dateStr === TODAY_KEY) btn.classList.add('is-today');
    if (dateStr === selectedDate) btn.classList.add('is-selected');
    btn.setAttribute('aria-pressed', String(dateStr === selectedDate));
    btn.addEventListener('click', () => selectDate(dateStr));

    const head = document.createElement('span');
    head.className = 'week-day-head';
    head.innerHTML = `<span class="week-day-name">${WEEKDAY_LABELS[date.getDay()]}</span><span class="week-day-num">${date.getDate()}</span>`;

    const bar = document.createElement('span');
    bar.className = 'week-day-bar';
    CATEGORY_KEYS.forEach((key) => {
      const minutes = summary.minutesByCategory[key];
      if (!minutes) return;
      const seg = document.createElement('span');
      seg.className = `category-${key}`;
      seg.style.width = `${(minutes / DAY_MINUTES) * 100}%`;
      seg.title = `${CATEGORY_LABELS[key]} ${formatHours(minutes)}`;
      bar.appendChild(seg);
    });

    const meta = document.createElement('span');
    meta.className = 'week-day-meta';
    const parts = [];
    if (summary.totalMinutes > 0) parts.push(formatHours(summary.totalMinutes));
    if (summary.todoTotal > 0) parts.push(`○ ${summary.todoDone}/${summary.todoTotal}`);
    meta.textContent = parts.length > 0 ? parts.join(' · ') : '–';

    btn.appendChild(head);
    btn.appendChild(bar);
    btn.appendChild(meta);
    strip.appendChild(btn);
  });

  els.weekTotal.textContent = weekMinutes > 0 ? `이번 주 기록 ${formatHours(weekMinutes)}` : '';
}

function selectDate(dateStr) {
  if (dateStr === selectedDate) return;
  selectedDate = dateStr;
  els.dateText.textContent = formatDateLabel(selectedDate);
  render();
  renderDayMeta();
}

function renderTimeline(entries) {
  const container = els.timeline;
  container.innerHTML = '';

  for (let i = 0; i < 24; i++) {
    const hour = (DAY_START_HOUR + i) % 24;
    const row = document.createElement('div');
    row.className = 'hour-row';

    const label = document.createElement('div');
    label.className = 'hour-label';
    label.textContent = String(hour);

    const cell = document.createElement('div');
    cell.className = 'hour-cell';

    row.appendChild(label);
    row.appendChild(cell);
    container.appendChild(row);
  }

  entries
    .filter((entry) => entry.startTime !== null)
    .forEach((entry) => {
      const block = document.createElement('div');
      block.className = `entry-block category-${entry.category}`;

      const { startOffset, duration } = entrySpan(entry);
      let height;
      if (duration !== null) {
        height = Math.max((duration / 60) * HOUR_HEIGHT, 20);
      } else {
        block.classList.add('no-end');
        height = 22;
      }
      block.style.top = `${(startOffset / 60) * HOUR_HEIGHT}px`;
      block.style.height = `${height}px`;
      block.title = `${entry.title} (${entry.endTime ? `${entry.startTime}-${entry.endTime}` : `${entry.startTime}~`})`;

      const title = document.createElement('span');
      title.className = 'entry-title';
      title.textContent = entry.title;
      block.appendChild(title);

      if (height >= 34) {
        const time = document.createElement('span');
        time.className = 'entry-time';
        time.textContent = entry.endTime ? `${entry.startTime} - ${entry.endTime}` : `${entry.startTime}~`;
        block.appendChild(time);
      }

      const del = document.createElement('button');
      del.className = 'entry-delete';
      del.type = 'button';
      del.textContent = '×';
      del.setAttribute('aria-label', `${entry.title} 삭제`);
      del.addEventListener('click', () => deleteEntry(entry.id));
      block.appendChild(del);

      container.appendChild(block);
    });

  positionNowLine();
}

function positionNowLine() {
  let line = document.getElementById('now-line');
  if (!line) {
    line = document.createElement('div');
    line.id = 'now-line';
    line.className = 'now-line';
    els.timeline.appendChild(line);
  }
  line.classList.toggle('hidden', selectedDate !== TODAY_KEY);
  const now = new Date();
  const offset = sheetOffset(now.getHours() * 60 + now.getMinutes());
  line.style.top = `${(offset / 60) * HOUR_HEIGHT}px`;
}

function renderTodos(entries) {
  const list = els.todoList;
  list.innerHTML = '';

  const untimed = entries.filter((entry) => entry.startTime === null);
  els.todoEmptyHint.classList.toggle('hidden', untimed.length > 0);

  untimed.forEach((entry) => {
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
    badge.className = `category-badge category-${entry.category}`;
    badge.textContent = CATEGORY_LABELS[entry.category] || CATEGORY_LABELS.other;

    const del = document.createElement('button');
    del.className = 'todo-delete';
    del.type = 'button';
    del.textContent = '×';
    del.setAttribute('aria-label', `${entry.title} 삭제`);
    del.addEventListener('click', () => deleteEntry(entry.id));

    li.appendChild(status);
    li.appendChild(title);
    li.appendChild(badge);
    li.appendChild(del);
    list.appendChild(li);
  });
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
}

function deleteEntry(id) {
  const entries = loadEntries(selectedDate).filter((entry) => entry.id !== id);
  saveEntries(selectedDate, entries);
  render();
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
  if (!confirm(`${formatDateLabel(selectedDate)}의 타임라인, 할 일, 다짐, 느낀 점을 모두 삭제할까요?`)) return;
  localStorage.removeItem(entriesStorageKey(selectedDate));
  localStorage.removeItem(dayMetaStorageKey(selectedDate));
  render();
  renderDayMeta();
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

function showStatus(message, isError) {
  els.statusMessage.textContent = message;
  els.statusMessage.classList.remove('hidden');
  els.statusMessage.classList.toggle('error', Boolean(isError));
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

  const targetDate = selectedDate;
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
      if (els.dayInput.value.trim() === text) {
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
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t) => t && typeof t.name === 'string' && Array.isArray(t.entries));
  } catch (e) {
    return [];
  }
}

function saveTemplates(templates) {
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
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
  saveTemplates(loadTemplates().filter((t) => t.id !== id));
  renderTemplates();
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
  els.templateStatus.textContent = message;
  els.templateStatus.classList.remove('hidden');
  els.templateStatus.classList.toggle('error', Boolean(isError));
}

function readTemplateName() {
  const name = els.templateNameInput.value.trim();
  if (!name) {
    showTemplateStatus('템플릿 이름을 입력하세요.', true);
    els.templateNameInput.focus();
  }
  return name;
}

function finishTemplateSave(name, count, replaced) {
  els.templateNameInput.value = '';
  els.templateTextInput.value = '';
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
    finishTemplateSave(name, entries.length, upsertTemplate(name, entries));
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

function openAiPanel() {
  els.aiPanel.classList.remove('hidden');
  els.aiFab.classList.add('open');
  els.aiFab.textContent = '×';
  if (!loadSettings().apiKey) {
    showStatus('API 키가 없습니다. .env에 OPENROUTER_API_KEY를 넣고 Open_App.bat으로 열거나, ⚙️ 설정에서 입력하세요.', true);
  }
  els.dayInput.focus();
}

function closeAiPanel() {
  els.aiPanel.classList.add('hidden');
  els.aiFab.classList.remove('open');
  els.aiFab.textContent = '✨';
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
  if (!els.settingsOverlay.classList.contains('hidden')) {
    closeSettingsModal();
  } else if (!els.templatesOverlay.classList.contains('hidden')) {
    closeTemplatesModal();
  } else if (!els.aiPanel.classList.contains('hidden')) {
    closeAiPanel();
  }
}

function bindEvents() {
  els.settingsBtn.addEventListener('click', openSettingsModal);
  els.settingsCancelBtn.addEventListener('click', closeSettingsModal);
  els.settingsSaveBtn.addEventListener('click', handleSaveSettings);
  els.settingsOverlay.addEventListener('click', (e) => {
    if (e.target === els.settingsOverlay) closeSettingsModal();
  });
  els.modelSelect.addEventListener('change', handleModelSelectChange);
  els.aiFab.addEventListener('click', toggleAiPanel);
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
  els.templateFromDayBtn.addEventListener('click', handleTemplateFromDay);
  els.templateAiBtn.addEventListener('click', handleTemplateAI);
  [els.mottoInput, els.notesInput].forEach((input) => {
    input.addEventListener('input', handleMetaInput);
  });
  document.addEventListener('keydown', handleKeydown);
}

function cacheEls() {
  [
    'settings-btn', 'clear-day-btn', 'week-strip', 'week-total', 'date-text', 'motto-input',
    'timeline', 'todo-list', 'todo-empty-hint',
    'notes-input',
    'ai-fab', 'ai-panel', 'ai-close-btn', 'day-input', 'submit-btn', 'status-message', 'toast',
    'template-chips', 'template-chip-list',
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
  updateSubmitEnabled();
  setInterval(positionNowLine, 60000);
}

init();
