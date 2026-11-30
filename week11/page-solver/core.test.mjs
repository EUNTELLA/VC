// Created: 2026-11-12 10:34:13
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { collectPage, extractAnswer, solvePage, normalizeBaseUrl, DEFAULT_BASE_URL, answerNumber } from "./core.mjs";

test("badge only uses an explicit single choice on the first line", () => {
  for (const number of [1, 2, 3, 4]) {
    assert.equal(answerNumber(`정답: ${number}\n풀이: 1 + 2 = 3`), String(number));
  }
  for (const text of ["정답: ?", "정답: 5", "정답: 1, 2", "풀이\n정답: 3", "정답은 2 또는 4", ""]) {
    assert.equal(answerNumber(text), "?");
  }
});

test("injected reader is self-contained and prefers selected text", () => {
  const page = vm.runInNewContext(`(${collectPage.toString()})()`, {
    window: {getSelection: () => ({toString: () => "  Question 2  "})},
    document: {title: "Quiz", body: {innerText: "All questions"}},
  });
  assert.equal(page.text, "Question 2");
  assert.equal(page.selected, true);
});

test("reader falls back to the rendered body", () => {
  const page = vm.runInNewContext(`(${collectPage.toString()})()`, {
    window: {getSelection: () => null},
    document: {title: "Quiz", body: {innerText: "  Body question  "}},
  });
  assert.equal(page.text, "Body question");
  assert.equal(page.selected, false);
});

test("OpenAI response parsing handles messages, refusals, and incomplete output", () => {
  assert.equal(extractAnswer({output: [
    {type: "reasoning", summary: []},
    {type: "message", content: [{type: "output_text", text: "정답: 2"}]},
    {type: "message", content: [{type: "output_text", text: "풀이"}]},
  ]}), "정답: 2\n풀이");
  assert.throws(() => extractAnswer({output: []}), /답변 텍스트/);
  assert.throws(() => extractAnswer({status: "incomplete", output: []}), /완성되지/);
  assert.equal(extractAnswer({output: [{type: "message", content: [{type: "refusal", refusal: "Cannot answer"}]}]}), "Cannot answer");
});

test("request uses OpenAI Responses and disables storage", async () => {
  const controller = new AbortController();
  const answer = await solvePage({key: " test-key ", model: "test-model", text: "2+2?", question: "Explain", signal: controller.signal},
    async (url, options) => {
      assert.equal(url, DEFAULT_BASE_URL + "/responses");
      assert.equal(options.headers.Authorization, "Bearer test-key");
      assert.equal(options.signal, controller.signal);
      assert.equal(options.redirect, "error");
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.max_output_tokens, 6000);
      assert.equal(body.model, "test-model");
      assert.equal(body.input[0].role, "system");
      assert.deepEqual(JSON.parse(body.input[1].content), {request: "Explain", page_text: "2+2?"});
      assert.equal("enable_thinking" in body, false);
      return {ok: true, json: async () => ({output: [{type: "message", content: [{type: "output_text", text: "4"}]}]})};
    });
  assert.equal(answer, "4");
});

test("only the official OpenAI endpoint is accepted", () => {
  assert.equal(normalizeBaseUrl(DEFAULT_BASE_URL + "/"), DEFAULT_BASE_URL);
  for (const url of [
    "https://example.com/v1",
    "https://api.openai.com.evil.com/v1",
    "http://api.openai.com/v1",
    DEFAULT_BASE_URL + "?key=secret",
    "https://user:password@api.openai.com/v1",
    DEFAULT_BASE_URL + "/responses",
    "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  ]) assert.throws(() => normalizeBaseUrl(url));
});

test("invalid input never sends a network request", async () => {
  const request = () => { throw new Error("Network should not be reached"); };
  const base = {key: "key", model: "model", text: "Question", question: ""};
  await assert.rejects(solvePage({...base, key: ""}, request), /API 키/);
  await assert.rejects(solvePage({...base, text: "  "}, request), /문제가 없습니다/);
  await assert.rejects(solvePage({...base, text: "a".repeat(24001)}, request), /24,000/);
});

test("API failures are shown without echoing sensitive response details", async () => {
  const base = {key: "secret", model: "model", text: "Question", question: ""};
  for (const code of [400, 401, 403, 404, 429, 500]) {
    await assert.rejects(solvePage(base, async () => ({ok: false, status: code})),
      error => !error.message.includes("secret") && error.message.length > 10);
  }
});

test("one-click flow auto-solves only with settings and a successful page read", async () => {
  const source = (await readFile(new URL("./reader.js", import.meta.url), "utf8"))
    .replace('"./core.mjs"', JSON.stringify(new URL("./core.mjs", import.meta.url).href));
  const saved = Object.fromEntries(["document", "location", "chrome", "fetch"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    for (const scenario of ["ready", "missing-settings", "read-failed"]) {
      const ids = ["read", "save", "solve", "cancel", "copy", "forget", "settings", "key", "model", "baseUrl", "source", "content", "question", "status", "answer"];
      const elements = Object.fromEntries(ids.map(id => [id, {id, value: "", disabled: false, classList: {toggle() {}}, listeners: {}, addEventListener(type, handler) {this.listeners[type] = handler;}}]));
      const badges = [];
      let requests = 0;
      let reads = 0;
      globalThis.document = {querySelectorAll: () => Object.values(elements)};
      globalThis.location = {search: "?tab=42"};
      globalThis.chrome = {
        action: {setBadgeBackgroundColor: async () => {}, setTitle: async () => {}, setBadgeText: async ({text}) => badges.push(text)},
        tabs: {onUpdated: {addListener() {}}},
        storage: {session: {get: async () => scenario === "missing-settings" ? {} : {provider: "openai", key: "test-key", model: "test-model"}, remove: async () => {}, set: async () => {}}},
        scripting: {executeScript: async () => {
          reads++;
          if (scenario === "read-failed") throw new Error("Restricted page");
          return [{result: {title: "Quiz", text: "1+1? 1) 1 2) 2 3) 3 4) 4"}}];
        }},
      };
      globalThis.fetch = async () => {
        requests++;
        return {ok: true, json: async () => ({output: [{type: "message", content: [{type: "output_text", text: "정답: 2\n풀이"}]}]})};
      };
      await import(`data:text/javascript;base64,${Buffer.from(source + `\n// ${scenario}`).toString("base64")}`);
      assert.equal(reads, 1);
      assert.equal(requests, scenario === "ready" ? 1 : 0);
      if (scenario === "ready") {
        assert.equal(badges.at(-1), "2");
        await elements.read.listeners.click();
        assert.equal(reads, 2);
        assert.equal(requests, 2);
      }
      if (scenario === "read-failed") assert.equal(elements.content.value, "");
    }
  } finally {
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
