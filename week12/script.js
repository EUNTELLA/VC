// Created: 2026-12-03 10:28:05
// DOM logic for the empathy diary. AI calls live in ai.js; this file only
// handles settings, input validation, rendering, and today's history.

const SETTINGS_KEY = 'empathyDiary.settings';
const ENTRIES_KEY = 'empathyDiary.entries';
const SUBMIT_LABEL = '마음 전하기';
const LOADING_LABEL = '마음을 읽는 중…';
const TOAST_MS = 2600;

const EMOTION_EMOJI = {
  joy: '😊',
  sadness: '😢',
  anger: '😠',
  anxiety: '😟',
  tired: '😮‍💨',
  calm: '😌',
  neutral: '🙂'
};

const el = {
  todayLabel: document.getElementById('today-label'),
  input: document.getElementById('diary-input'),
  submitBtn: document.getElementById('submit-btn'),
  notice: document.getElementById('notice-message'),
  noticeText: document.getElementById('notice-text'),
  noticeSettingsBtn: document.getElementById('notice-settings-btn'),
  resultCard: document.getElementById('result-card'),
  resultEmoji: document.getElementById('result-emoji'),
  resultLabel: document.getElementById('result-label'),
  resultMessage: document.getElementById('result-message'),
  historyList: document.getElementById('history-list'),
  historyEmpty: document.getElementById('history-empty'),
  toast: document.getElementById('toast'),
  settingsOpenBtn: document.getElementById('settings-open-btn'),
  overlay: document.getElementById('settings-overlay'),
  settingsCloseBtn: document.getElementById('settings-close-btn'),
  settingsCancelBtn: document.getElementById('settings-cancel-btn'),
  settingsSaveBtn: document.getElementById('settings-save-btn'),
  apiKeyInput: document.getElementById('api-key-input'),
  modelInput: document.getElementById('model-input')
};

let isSubmitting = false;
let toastTimer = null;

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

function loadStoredSettings() {
  const stored = readJSON(SETTINGS_KEY, {});
  return {
    apiKey: typeof stored.apiKey === 'string' ? stored.apiKey : '',
    model: typeof stored.model === 'string' ? stored.model : ''
  };
}

// User-entered values win; .env (via config.js) is the fallback.
function getEffectiveSettings() {
  const stored = loadStoredSettings();
  const env = readEnvConfig();
  return {
    apiKey: stored.apiKey.trim() || env.apiKey,
    model: stored.model.trim() || env.model
  };
}

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadTodayEntries() {
  const all = readJSON(ENTRIES_KEY, []);
  if (!Array.isArray(all)) return [];
  const key = todayKey();
  return all.filter((entry) => entry && entry.date === key);
}

function saveEntry(entry) {
  const all = readJSON(ENTRIES_KEY, []);
  const list = Array.isArray(all) ? all : [];
  list.push(entry);
  return writeJSON(ENTRIES_KEY, list);
}

function formatTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function renderTodayLabel() {
  el.todayLabel.textContent = new Date().toLocaleDateString('ko-KR', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  });
}

function emojiFor(emotion) {
  return EMOTION_EMOJI[emotion] || EMOTION_EMOJI.neutral;
}

function setEmotionClass(node, emotion) {
  Object.keys(EMOTION_EMOJI).forEach((name) => node.classList.remove(`emotion-${name}`));
  node.classList.add(`emotion-${EMOTION_EMOJI[emotion] ? emotion : 'neutral'}`);
}

function renderResult(result) {
  el.resultEmoji.textContent = emojiFor(result.emotion);
  el.resultLabel.textContent = result.emotionLabel;
  el.resultMessage.textContent = result.empathyMessage;
  setEmotionClass(el.resultCard, result.emotion);
  el.resultCard.classList.remove('hidden');
}

function renderHistory() {
  const entries = loadTodayEntries().slice().reverse();
  el.historyList.replaceChildren();
  el.historyEmpty.classList.toggle('hidden', entries.length > 0);

  entries.forEach((entry) => {
    const item = document.createElement('article');
    item.className = 'history-item';
    setEmotionClass(item, entry.emotion);

    const emoji = document.createElement('span');
    emoji.className = 'history-emoji';
    emoji.setAttribute('aria-hidden', 'true');
    emoji.textContent = emojiFor(entry.emotion);

    const body = document.createElement('div');
    body.className = 'history-body';

    const time = document.createElement('div');
    time.className = 'history-time';
    time.textContent = [formatTime(entry.createdAt), entry.emotionLabel].filter(Boolean).join(' · ');

    const text = document.createElement('p');
    text.className = 'history-text';
    text.textContent = entry.text;

    const empathy = document.createElement('div');
    empathy.className = 'history-empathy';
    empathy.textContent = entry.empathyMessage;

    body.append(time, text, empathy);
    item.append(emoji, body);
    el.historyList.append(item);
  });
}

function showNotice(message, { withSettings = false } = {}) {
  el.noticeText.textContent = message;
  el.noticeSettingsBtn.classList.toggle('hidden', !withSettings);
  el.notice.classList.remove('hidden');
}

function hideNotice() {
  el.notice.classList.add('hidden');
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), TOAST_MS);
}

function setSubmitting(busy) {
  isSubmitting = busy;
  el.submitBtn.disabled = busy;
  el.input.readOnly = busy;
  el.submitBtn.textContent = busy ? LOADING_LABEL : SUBMIT_LABEL;
  el.submitBtn.setAttribute('aria-busy', String(busy));
}

function isSettingsError(message) {
  return message.includes('API 키');
}

async function handleSubmit() {
  if (isSubmitting) return;

  const text = el.input.value.trim();
  if (!text) {
    showNotice('일기 내용을 입력하세요.');
    el.input.focus();
    return;
  }

  const { apiKey, model } = getEffectiveSettings();
  if (!apiKey) {
    showNotice('OpenRouter API 키가 설정되지 않았습니다. 설정에서 키를 입력해 주세요.', { withSettings: true });
    return;
  }

  hideNotice();
  setSubmitting(true);
  try {
    const result = await analyzeDiaryEntry(apiKey, model, text);
    renderResult(result);
    const saved = saveEntry({
      date: todayKey(),
      createdAt: new Date().toISOString(),
      text,
      emotion: result.emotion,
      emotionLabel: result.emotionLabel,
      empathyMessage: result.empathyMessage
    });
    renderHistory();
    el.input.value = '';
    if (!saved) showToast('기록을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
  } catch (err) {
    const message = (err && err.message) || '알 수 없는 오류가 발생했습니다.';
    showNotice(message, { withSettings: isSettingsError(message) });
  } finally {
    setSubmitting(false);
  }
}

function openSettings() {
  const stored = loadStoredSettings();
  const env = readEnvConfig();
  el.apiKeyInput.value = stored.apiKey || env.apiKey;
  el.modelInput.value = stored.model || env.model;
  el.overlay.classList.remove('hidden');
  el.apiKeyInput.focus();
}

function closeSettings() {
  el.overlay.classList.add('hidden');
  el.settingsOpenBtn.focus();
}

function saveSettings() {
  const ok = writeJSON(SETTINGS_KEY, {
    apiKey: el.apiKeyInput.value.trim(),
    model: el.modelInput.value.trim()
  });
  closeSettings();
  if (!ok) {
    showToast('설정을 저장하지 못했어요.');
    return;
  }
  if (getEffectiveSettings().apiKey) hideNotice();
  showToast('설정을 저장했어요.');
}

function bindEvents() {
  el.submitBtn.addEventListener('click', handleSubmit);
  el.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSubmit();
    }
  });
  el.input.addEventListener('input', () => {
    if (el.input.value.trim() && el.noticeText.textContent === '일기 내용을 입력하세요.') hideNotice();
  });

  el.settingsOpenBtn.addEventListener('click', openSettings);
  el.noticeSettingsBtn.addEventListener('click', openSettings);
  el.settingsCloseBtn.addEventListener('click', closeSettings);
  el.settingsCancelBtn.addEventListener('click', closeSettings);
  el.settingsSaveBtn.addEventListener('click', saveSettings);
  el.overlay.addEventListener('click', (e) => {
    if (e.target === el.overlay) closeSettings();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.overlay.classList.contains('hidden')) closeSettings();
  });
  [el.apiKeyInput, el.modelInput].forEach((input) => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveSettings();
    });
  });
}

function init() {
  renderTodayLabel();
  renderHistory();
  bindEvents();
  if (!getEffectiveSettings().apiKey) {
    showNotice('AI를 쓰려면 먼저 OpenRouter API 키를 설정해 주세요.', { withSettings: true });
  }
}

init();
