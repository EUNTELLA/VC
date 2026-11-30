// Created: 2026-11-12 10:34:13
import { collectPage, MAX_TEXT, solvePage, DEFAULT_BASE_URL, DEFAULT_MODEL, normalizeBaseUrl, answerNumber } from "./core.mjs";

const ui = Object.fromEntries([...document.querySelectorAll("[id]")].map(el => [el.id, el]));
const tabId = Number(new URLSearchParams(location.search).get("tab"));
let controller;
let answer = "";

async function badge(text) {
  try {
    await chrome.action.setBadgeBackgroundColor({tabId, color: /^[1-4]$/.test(text) ? "#265ed4" : "#627089"});
    await chrome.action.setBadgeText({tabId, text});
    await chrome.action.setTitle({tabId, title: /^[1-4]$/.test(text)
      ? `정답: ${text}번 · 클릭해서 다시 분석` : "클릭해서 페이지 읽고 정답 확인"});
  } catch { /* The source tab may already be closed. */ }
}

chrome.tabs.onUpdated.addListener((updatedId, change) => {
  if (updatedId === tabId && change.status === "loading") {
    controller?.abort();
    void badge("");
  }
});

function status(message, error = false) {
  ui.status.textContent = message;
  ui.status.classList.toggle("error", error);
}

async function readPage() {
  ui.read.disabled = true;
  await badge("");
  try {
    const results = await chrome.scripting.executeScript({target: {tabId}, func: collectPage});
    const page = results[0]?.result;
    if (!page?.text) throw new Error("읽을 수 있는 텍스트가 없습니다. 이미지 문제는 지원하지 않습니다.");
    ui.content.value = page.text.slice(0, MAX_TEXT);
    ui.source.textContent = `${page.title} · ${page.selected ? "선택한 텍스트" : "페이지 본문"}`;
    status(page.text.length > MAX_TEXT
      ? "본문이 길어 앞 24,000자만 가져왔습니다. 문제를 선택한 뒤 다시 읽으면 해당 부분만 가져옵니다."
      : "페이지를 읽었습니다.");
    return true;
  } catch (error) {
    ui.content.value = "";
    status("페이지를 읽지 못했습니다. 일반 웹페이지에서 확장 프로그램을 다시 열거나 문제를 직접 붙여 넣으세요. " + error.message, true);
    return false;
  } finally {
    ui.read.disabled = false;
  }
}

async function readAndSolve() {
  if (controller || ui.read.disabled) return;
  if (await readPage()) {
    if (ui.key.value.trim() && ui.model.value.trim()) await solve();
    else status("처음 한 번 API 키와 모델 ID를 입력하고 ‘저장하고 정답 확인’을 누르세요.");
  }
}

ui.read.addEventListener("click", readAndSolve);
ui.save.addEventListener("click", async () => {
  try {
    if (!ui.key.value.trim() || !ui.model.value.trim()) throw new Error("API 키와 모델 ID를 모두 입력하세요.");
    const baseUrl = normalizeBaseUrl(ui.baseUrl.value);
    await chrome.storage.session.set({key: ui.key.value.trim(), model: ui.model.value.trim(), baseUrl, provider: "openai"});
    ui.settings.open = false;
    status("설정을 저장했습니다.");
    await readAndSolve();
  } catch (error) { status(error.message, true); }
});
ui.forget.addEventListener("click", async () => {
  try {
    await chrome.storage.session.remove("key");
    ui.key.value = "";
    status("저장된 API 키를 삭제했습니다.");
  } catch (error) { status(error.message, true); }
});
async function solve() {
  if (controller) return;
  controller = new AbortController();
  ui.solve.disabled = true;
  ui.read.disabled = true;
  ui.save.disabled = true;
  ui.cancel.hidden = false;
  ui.copy.disabled = true;
  answer = "";
  ui.answer.textContent = "답과 풀이를 작성하고 있습니다…";
  status("AI에 요청 중입니다…");
  const timeout = setTimeout(() => controller.abort("timeout"), 120000);
  try {
    await badge("…");
    answer = await solvePage({key: ui.key.value, model: ui.model.value, baseUrl: ui.baseUrl.value,
      text: ui.content.value, question: ui.question.value, signal: controller.signal});
    ui.answer.textContent = answer;
    ui.copy.disabled = false;
    const number = answerNumber(answer);
    await badge(number);
    status(number === "?" ? "답변을 받았습니다. 단일 정답 번호를 확인할 수 없어 아이콘에 ?를 표시했습니다."
      : `상단 확장 프로그램 아이콘에 ${number}번을 표시했습니다. 풀이도 확인하세요.`);
  } catch (error) {
    await badge(controller.signal.aborted ? "" : "?");
    ui.answer.textContent = "답변을 받지 못했습니다.";
    status(controller.signal.aborted
      ? (controller.signal.reason === "timeout" ? "응답 시간이 초과되었습니다. 문제 범위를 줄여 다시 시도하세요." : "요청을 중단했습니다.")
      : (error instanceof TypeError ? "네트워크 연결을 확인하고 다시 시도하세요." : error.message), true);
  } finally {
    clearTimeout(timeout);
    controller = undefined;
    ui.solve.disabled = false;
    ui.read.disabled = false;
    ui.save.disabled = false;
    ui.cancel.hidden = true;
  }
}
ui.solve.addEventListener("click", solve);
ui.cancel.addEventListener("click", () => controller?.abort());
ui.copy.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(answer); status("답변을 복사했습니다."); }
  catch { status("복사하지 못했습니다. 답변을 드래그하여 복사하세요.", true); }
});

try {
  let settings = await chrome.storage.session.get(["key", "model", "baseUrl", "provider"]);
  if (settings.provider !== "openai") {
    await chrome.storage.session.remove(["key", "model", "baseUrl"]);
    settings = {};
  }
  ui.key.value = settings.key || "";
  ui.model.value = settings.model || DEFAULT_MODEL;
  ui.baseUrl.value = settings.baseUrl || DEFAULT_BASE_URL;
  ui.settings.open = !settings.key || !settings.model;
} catch (error) { status("설정을 불러오지 못했습니다. " + error.message, true); }
await readAndSolve();
