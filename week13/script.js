// Created: 2026-12-03 10:42:20
// DOM and state management for the PDF summary app. Depends on the globals
// from pdf_extract.js and ai.js.

const SETTINGS_KEY = 'pdfSummary.settings';
const COPY_FEEDBACK_MS = 2000;
const MSG_MULTI_FILE = 'PDF 파일은 한 번에 하나만 올릴 수 있습니다.';
const MSG_NO_KEY = 'OpenRouter API 키가 설정되지 않았습니다. 오른쪽 위 설정 버튼에서 키를 입력하세요.';
const MSG_COPY_FAIL = '복사에 실패했습니다.';
const MSG_UNKNOWN = '알 수 없는 오류가 발생했습니다. 다시 시도해 주세요.';

const state = { status: 'idle', fileName: '', extraction: null, summary: null, error: '' };
let copyTimer = null;
let dragDepth = 0;
let lastFocus = null;

const $ = (id) => document.getElementById(id);
const els = {
  app: $('app'),
  dropzone: $('dropzone'),
  fileInput: $('file-input'),
  progressPanel: $('progress-panel'),
  progressFile: $('progress-file'),
  progressText: $('progress-text'),
  progressBar: $('progress-bar'),
  errorPanel: $('error-panel'),
  errorText: $('error-text'),
  retryBtn: $('retry-btn'),
  errorResetBtn: $('error-reset-btn'),
  resultPanel: $('result-panel'),
  truncated: $('truncated-warning'),
  meta: $('result-meta'),
  oneLine: $('result-oneline'),
  points: $('result-points'),
  keywordsSection: $('keywords-section'),
  keywords: $('result-keywords'),
  copyBtn: $('copy-btn'),
  copyError: $('copy-error'),
  resetBtn: $('reset-btn'),
  overlay: $('settings-overlay'),
  openSettings: $('settings-open-btn'),
  closeSettings: $('settings-close-btn'),
  cancelSettings: $('settings-cancel-btn'),
  saveSettings: $('settings-save-btn'),
  keyInput: $('api-key-input'),
  modelInput: $('model-input'),
  envNote: $('env-key-note')
};

function isBusy() {
  return state.status === 'extracting' || state.status === 'summarizing';
}

function readStoredSettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    if (!parsed || typeof parsed !== 'object') return { apiKey: '', model: '' };
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      model: typeof parsed.model === 'string' ? parsed.model.trim() : ''
    };
  } catch (e) {
    return { apiKey: '', model: '' };
  }
}

// Modal values win over .env values; the model falls back to DEFAULT_MODEL inside ai.js.
function loadSettings() {
  const stored = readStoredSettings();
  const env = readEnvConfig();
  return { apiKey: stored.apiKey || env.apiKey, model: stored.model || env.model };
}

function setState(status) {
  state.status = status;
  render();
}

function render() {
  const busy = isBusy();
  els.app.dataset.state = state.status;
  els.progressPanel.classList.toggle('hidden', !busy);
  els.errorPanel.classList.toggle('hidden', state.status !== 'error');
  els.resultPanel.classList.toggle('hidden', state.status !== 'done');
  els.dropzone.setAttribute('aria-disabled', String(busy));
  els.dropzone.tabIndex = busy ? -1 : 0;
  els.fileInput.disabled = busy;
  els.saveSettings.disabled = busy;
  els.resetBtn.disabled = busy;
  els.errorResetBtn.disabled = busy;
  els.retryBtn.disabled = busy;
  if (busy) els.dropzone.classList.remove('is-dragover');
}

function showProgress(text, value, max) {
  els.progressText.textContent = text;
  if (typeof value === 'number') {
    els.progressBar.max = max;
    els.progressBar.value = value;
  } else {
    els.progressBar.removeAttribute('value');
  }
}

function showExtractProgress(current, total) {
  showProgress(`텍스트 추출 중… (${current}/${total}쪽)`, current, total);
}

function showSummaryProgress(phase, current, total) {
  if (phase === 'single') {
    showProgress('AI가 요약하는 중…');
  } else if (phase === 'reduce') {
    showProgress(`요약을 종합하는 중… (${current}/${total})`, current - 1, total);
  } else {
    showProgress(`AI가 요약하는 중… (${current}/${total})`, current - 1, total);
  }
}

function showError(message, canRetry) {
  state.error = message;
  els.errorText.textContent = message;
  els.retryBtn.classList.toggle('hidden', !canRetry);
  setState('error');
  (canRetry ? els.retryBtn : els.errorResetBtn).focus();
}

function errorMessage(err) {
  return err && typeof err.message === 'string' && err.message ? err.message : MSG_UNKNOWN;
}

function clearAll() {
  clearTimeout(copyTimer);
  els.copyBtn.textContent = '요약 복사';
  els.copyError.classList.add('hidden');
  state.fileName = '';
  state.extraction = null;
  state.summary = null;
  state.error = '';
}

function resetToIdle() {
  if (isBusy()) return;
  clearAll();
  setState('idle');
  els.dropzone.focus();
}

function renderResult() {
  const { extraction, summary } = state;
  els.truncated.classList.toggle('hidden', !summary.meta.truncated);
  els.meta.textContent = `${extraction.fileName} · ${extraction.pageCount}쪽 · ${extraction.charCount.toLocaleString('ko-KR')}자 · ${summary.meta.chunkCount}개 구간 처리`;
  els.oneLine.textContent = summary.oneLine;
  els.points.replaceChildren(...summary.keyPoints.map((p) => {
    const li = document.createElement('li');
    li.textContent = p;
    return li;
  }));
  els.keywordsSection.classList.toggle('hidden', summary.keywords.length === 0);
  els.keywords.replaceChildren(...summary.keywords.map((k) => {
    const li = document.createElement('li');
    li.textContent = k;
    return li;
  }));
}

async function runSummary() {
  const settings = loadSettings();
  setState('summarizing');
  showProgress('AI가 요약하는 중…');
  try {
    const summary = await summarizeDocument(settings.apiKey, settings.model, state.extraction.text, {
      fileName: state.extraction.fileName,
      onProgress: ({ phase, current, total }) => showSummaryProgress(phase, current, total)
    });
    state.summary = summary;
    renderResult();
    setState('done');
    els.copyBtn.focus();
  } catch (err) {
    showError(errorMessage(err), true);
  }
}

async function startFile(file) {
  clearAll();
  state.fileName = file.name;
  els.progressFile.textContent = file.name;

  if (!loadSettings().apiKey) {
    showError(MSG_NO_KEY, false);
    return;
  }
  try {
    validatePdfFile(file);
  } catch (err) {
    showError(errorMessage(err), false);
    return;
  }

  setState('extracting');
  showProgress('텍스트 추출 중…');
  try {
    state.extraction = await extractPdfText(file, ({ current, total }) => showExtractProgress(current, total));
  } catch (err) {
    showError(errorMessage(err), false);
    return;
  }
  await runSummary();
}

function handleFiles(fileList) {
  if (isBusy()) return;
  const files = fileList ? Array.from(fileList) : [];
  if (files.length === 0) return;
  if (files.length > 1) {
    clearAll();
    showError(MSG_MULTI_FILE, false);
    return;
  }
  startFile(files[0]);
}

function buildCopyText() {
  const { extraction, summary } = state;
  const lines = [
    `[PDF 요약] ${extraction.fileName}`,
    `한 줄 요약: ${summary.oneLine}`,
    '',
    '핵심 요약:',
    ...summary.keyPoints.map((p) => `- ${p}`)
  ];
  if (summary.keywords.length) lines.push('', `키워드: ${summary.keywords.join(', ')}`);
  return lines.join('\n');
}

function fallbackCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (e) {
    ok = false;
  }
  area.remove();
  return ok;
}

async function copySummary() {
  if (state.status !== 'done') return;
  const text = buildCopyText();
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (e) {
    ok = fallbackCopy(text);
  }
  clearTimeout(copyTimer);
  els.copyError.classList.toggle('hidden', ok);
  if (!ok) {
    els.copyBtn.textContent = '요약 복사';
    return;
  }
  els.copyBtn.textContent = '복사했습니다';
  copyTimer = setTimeout(() => { els.copyBtn.textContent = '요약 복사'; }, COPY_FEEDBACK_MS);
}

function openSettings() {
  const stored = readStoredSettings();
  els.keyInput.value = stored.apiKey;
  els.modelInput.value = stored.model;
  els.modelInput.placeholder = DEFAULT_MODEL;
  els.envNote.classList.toggle('hidden', !readEnvConfig().apiKey);
  lastFocus = document.activeElement;
  els.overlay.classList.remove('hidden');
  els.keyInput.focus();
}

function closeSettings() {
  els.overlay.classList.add('hidden');
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}

function saveSettings() {
  if (isBusy()) return;
  const settings = { apiKey: els.keyInput.value.trim(), model: els.modelInput.value.trim() };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    // Storage may be blocked; the app still works with .env values.
  }
  closeSettings();
}

function trapTab(e) {
  const items = Array.from(els.overlay.querySelectorAll('button, input')).filter((el) => !el.disabled);
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function hasFiles(e) {
  return !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));
}

function bindEvents() {
  // Block the browser from navigating to a PDF dropped outside the dropzone.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  els.dropzone.addEventListener('click', () => {
    if (!isBusy()) els.fileInput.click();
  });
  els.dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isBusy()) els.fileInput.click();
    }
  });
  els.dropzone.addEventListener('dragenter', (e) => {
    e.preventDefault();
    if (isBusy() || !hasFiles(e)) return;
    dragDepth++;
    els.dropzone.classList.add('is-dragover');
  });
  els.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = isBusy() ? 'none' : 'copy';
  });
  els.dropzone.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropzone.classList.remove('is-dragover');
  });
  els.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropzone.classList.remove('is-dragover');
    handleFiles(e.dataTransfer && e.dataTransfer.files);
  });
  els.fileInput.addEventListener('change', () => {
    const files = Array.from(els.fileInput.files || []);
    els.fileInput.value = '';
    handleFiles(files);
  });

  els.retryBtn.addEventListener('click', () => {
    if (!isBusy() && state.extraction) runSummary();
  });
  els.errorResetBtn.addEventListener('click', resetToIdle);
  els.resetBtn.addEventListener('click', resetToIdle);
  els.copyBtn.addEventListener('click', copySummary);

  els.openSettings.addEventListener('click', openSettings);
  els.closeSettings.addEventListener('click', closeSettings);
  els.cancelSettings.addEventListener('click', closeSettings);
  els.saveSettings.addEventListener('click', saveSettings);
  els.overlay.addEventListener('mousedown', (e) => {
    if (e.target === els.overlay) closeSettings();
  });
  document.addEventListener('keydown', (e) => {
    if (els.overlay.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeSettings();
    else if (e.key === 'Tab') trapTab(e);
  });
}

bindEvents();
render();
