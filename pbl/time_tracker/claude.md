<!-- Created: 2026-11-26 10:49:25 -->
# pbl/time_tracker — AI 채팅 타임트래커

## Purpose
하루 일과를 자연어로 한 번에 입력하면 OpenRouter 경유 LLM이 이를 분석해
시간대별 활동으로 구조화하고 타임라인/목록으로 자동 채워주는 개인용 웹앱.
전체 요구사항/아키텍처 결정은 `report/PRD.md` 참고.

## Progress
- [x] Compact home category cards show one category label, elapsed time and weekly goal without the unused art panel. Timer setup validates a selected record date; calendar offsets preserve midnight and year rollover, with legacy state fallback. Pomodoro presets: 10/2, 15/3, 20/5, 25/5, 45/10 and 50/10 minutes. 61 unit tests and the updated browser flow pass.
- [x] Gaps, charts, month view, .ics (batch 3 of 3): pure `dayGaps`/`weekChartData`/`monthSummary`/`buildIcs` (tested in vm).
      Gaps use `intervalForEntry` (missed excluded, overlaps merged, >= `GAP_MIN_MINUTES`). Charts use one sage hue because the
      pastel category colors fail chart-palette separation checks. `viewMonth` resets on `selectDate`; `.ics` exports that month.
- [x] UI size scale: `:root` tokens `--fs-2xs..--fs-display` (10/11/12/13/14/16/18/19/22/33), `--control-h` 44 / `--control-h-sm` 32,
      `--radius-sm/md/lg` 12/16/24, `--pad-card` 18 / `--pad-item` 14, `--row-min` 52. The "Size consistency" block at the end of
      style.css applies them app-wide; new UI (charts, monthly view, gaps, .ics) must use the tokens, not literal sizes.
- [x] Live timer + pomodoro (batch 2 of 3): `pbl_timetracker_timer` (timestamps only) and `pbl_timetracker_timer_prefs` are device-local
      (not backup/sync keys; worker unchanged). Stop -> `commitEntry` with deterministic id `t<startMs>` on the start date, status done.
      Pure helpers `settleTimer`/`timerView`/`timerEntryInput` take `now` so tests can mock time; `renderTimer` guards missing DOM.
      UI: sticky `#timer-bar`, `#timer-overlay` modal (setup vs running), home `.menu-action` card, + menu item. Phase changes: bar color, toast, title, WebAudio chime.
- [x] User-defined categories (batch 1 of 3): `pbl_timetracker_categories` = `[{id:'c_xxxxxxxx', name, archived?}]`,
      menu > "카테고리 관리" modal. Entries/goals store the stable id. Delete = remove if unused, else hide (records
      keep showing, restorable). Synced and backed up like templates; worker.mjs accepts `c_[a-z0-9]{4,24}` ids.
      Use `categoryLabel/allCategoryKeys/activeCategoryKeys/listedCategoryKeys/applyCategoryColor` for anything
      category-related (timer, charts, monthly view, .ics) instead of the built-in constants.
- [x] Presentation: the Claude Slides deck (11 slides) replaced the old 12-slide HTML pack, which was deleted
      (src/dist/ZIP/PDF). `presentation/` keeps only SLIDE_PROMPT.md, REHEARSAL.md and Q_AND_A.md.
      Removed the obsolete presentation asset bundler and ZIP download header after checking current references.
- [x] Stability pass: full midnight durations with registration-date ownership, neighboring-day
      overlap badges, separate sum/union/completed time; missed/unknown times do not contribute.
- [x] Device-only manual/AI/template drafts, update-safe PWA shell and install assets,
      shared save/sync state, 50-row pagination and mobile input sizing.
- [x] Added `tests/pwa.test.cjs`, reproducible `browser_check.cjs` and loopback-only `preview_server.cjs`.
      Browser check uses two isolated contexts, synthetic identity and an in-memory SQLite DB.
      No real physical-device or production visitor sign-in test is claimed.
- [x] Manual entry/edit/date moves, 10-second deletion undo, title/category/date search,
      previous-week review with goal rates; authenticated D1 synchronization with offline queue,
      conditional revisions and recoverable conflict choices. API settings remain device-local.
- [x] `worker.mjs` is the server source; `prepare_site.cjs` prepares the existing Sites checkout,
      `build_site.cjs` embeds only public assets. Schema migration: `0000_daily_records.sql`.
      Run `node --test pbl/time_tracker/tests/script.test.cjs pbl/time_tracker/tests/sync.test.mjs` from root.
- [x] Added cream/sage home dashboard from updated user reference: weekly progress,
      category goal cards, today's activity actions, home tab and floating AI input.
      Hero falls back to recorded days when no weekly goals exist; no sample records are shipped.
- [x] Mobile card redesign from user reference: warm gray shell, date pills, time/activity rows,
      status chips, bottom navigation for daily/journal/stats/AI/menu; system typography.
      Replaces the former grid timeline. Existing storage keys and weekly calculations are preserved.
- [x] Unified Gaegu font; weekly summary cards and per-category weekly goals (15-minute increments).
      Goals use `pbl_timetracker_goals_<Sunday>` and are included in backup/restore.
- [x] Web edition: date picker, week navigation, JSON backup/restore without API settings.
- [x] Static deployment source in `sites/daily-webapp`; `prepare.cjs` copies only public assets.
      This is a separate Sites Git checkout, ignored by the parent coursework repository.
- [x] Launch config reads root `.env` then project `.env`; generated config is ignored.
- [x] AI submissions retain their original date across navigation and preserve new drafts.
- [x] Added offline regression checks: `node --test tests/script.test.cjs`.
- [x] MVP 구현 완료: 설정(API 키/모델) → 하루 텍스트 제출 → OpenRouter 호출 →
      JSON 파싱/정규화 → 타임라인(시각 있음) + 미지정 목록(시각 없음) 렌더링 →
      `localStorage` 날짜별 저장, 개별 삭제, 오늘 전체 삭제.
- [x] v2 다이어리 레이아웃(종이 데일리 플래너 참고): 모눈종이 기록지, 04시 시작
      한 칸 "시간 기록" 타임라인, 형광펜 블록, 할 일 ○/✕ 토글, 한 줄 다짐 +
      "보고 느낀 것"(AI 자동 채움 + 직접 수정), AI 입력은 플로팅 버튼 패널.
      계획/실제 두 칸과 감사한 일/적용할 것 칸은 넣었다가 사용자 요청으로 뺐다.
- [x] `.env` 키 지원(`build_config.ps1` → `config.js`).
- [x] 상단 WEEKLY 스트립: 이번 주 일~토, 칸 클릭 시 그 날짜 기록지로 전환.
- [x] 템플릿: 📋 모달에서 자연어(AI 변환) 또는 선택한 날 기록으로 저장 →
      AI 입력에서 이름만 언급하면 그대로 추가, AI 패널 칩으로 원클릭 추가.

## Tech stack
순수 HTML/CSS/JS 클라이언트와 로컬 `Open_App.bat` 실행을 유지한다.
온라인 모드는 Cloudflare Worker + D1 (`DB`)로 계정별 동기화를 제공한다.
빌드는 `prepare_site.cjs`와 `build_site.cjs`, 로그인은 Sites 플랫폼을 사용한다.
LLM 호출만 예외적으로 외부 API(OpenRouter)를 브라우저에서 직접 `fetch`.

## Files
- `report/PRD.md` — 요구사항 및 아키텍처 결정(서버 미사용, OpenRouter 직접 호출,
  입력 방식, 결과 화면 분기 기준 등).
- `README.md` — 사용자용 소개/실행 방법/사용법.
- `report/prompts.md` — 앱을 처음부터 만드는 5단계 개발 프롬프트(단계별로 PRD의
  수용 기준 AC 번호로 확인).
- `index.html` — 날짜 선택, 주간 스트립, 활동 카드, 노트, 통계, 관리 화면과
  하단 메뉴. `#ai-fab`은 하단 AI 입력 버튼이다. 시스템 글꼴을 사용한다.
- `style.css` — 모바일 중심 베이지 화면과 흰색 카드. `.activity-row`는 왼쪽 시각과
  오른쪽 카드로 구성된다. `#app-root[data-view]`로 기록/노트/통계/메뉴를 전환한다.
- `script.js` — 전체 로직. 핵심 함수:
  - `callOpenRouter`/`buildSystemPrompt`/`parseAIContent`/`normalizeEntries`
    — OpenRouter Chat Completions 호출, 시스템 프롬프트 구성, 방어적 JSON
    파싱(코드펜스 제거 → `JSON.parse` → 실패 시 `{...}` 정규식 추출),
    `category`/`startTime`/`endTime` 검증 및 정규화.
  - `renderTimeline`/`renderTodos`/`render` — `startTime`이 `null`인
    항목은 할 일 목록으로 분기. `entrySpan`/`entryDurationMinutes`가 00시 기준 카드 정렬과
    전체 지속 시간을 계산한다. 날짜는 등록일을 유지한다. `coveredMinutes`는 중복 구간을
    한 번만 계산하며 `overlapInfo`는 인접 날짜까지 확인한다. `setAppView`는 메뉴를 전환한다.
  - `renderWeek`/`summarizeDay`/`selectDate` — 이번 주 일~토 스트립.
    모든 읽기/쓰기는 `selectedDate`(기본값 `TODAY_KEY`) 기준이다.
  - `normalizeReflection`/`saveAiResult`, `loadDayMeta`/`saveDayMeta`
    (키 `pbl_timetracker_day_<YYYY-MM-DD>`) — 다짐/느낀 점 저장. 느낀 점은
    AI 결과를 기존 내용 뒤에 덧붙인다. `cycleStatus` — ○/✕/비움 순환.
  - 템플릿(`loadTemplates`/`saveTemplates`, 키 `pbl_timetracker_templates`,
    `[{id, name, entries:[{title, category, startTime, endTime}]}]`):
    `buildTemplatePromptSection`이 템플릿 목록을 시스템 프롬프트에 넣고, AI는
    언급된 템플릿을 항목으로 풀지 않고 `"templates": [이름]`으로만 돌려준다.
    클라이언트가 `resolveTemplateNames`(공백/대소문자 무시 매칭) →
    `instantiateTemplate`로 저장된 그대로 펼친다 — 시각이 AI 손을 거치며
    바뀌지 않게 하려는 것. 사용자가 일부를 바꿔 말하면 AI가 entries로 직접
    쓰도록 지시한다. 같은 이름으로 저장하면 덮어쓴다(`upsertTemplate`).
  - 사용자 카테고리(`loadCustomCategories`/`addCustomCategory`/`renameCustomCategory`/`removeCustomCategory`/
    `setCustomCategoryHidden`, `renderCategoryList`): 이름은 `validateCategoryName`(공백·대소문자 무시 중복, 12자),
    색은 목록 순서대로 `CUSTOM_COLORS`(`applyCategoryColor`가 인라인 배경 적용). `CATEGORY_KEYS/LABELS`는 기본 8개 전용이다.
    AI는 `resolveAICategory`(ID 또는 이름, 숨김은 제외, 모르면 other). 복원은 `mergeCustomCategories`로 ID 기준 병합.
  - 타이머(`startTimer`/`stopTimer`/`cancelTimer`/`pauseTimer`/`resumeTimer`/`skipTimerPhase`/`updateTimerMeta`, 순수 계산 `settleTimer`/`timerView`/`timerEntryInput`):
    시작 시각만 `pbl_timetracker_timer`에 저장(기기 전용, 동기화·백업 제외). 집중 기록 ID는 `t<시작ms>`라 중복 저장되지 않는다. `tickTimer`가 1초마다 따라잡기·렌더.
  - `loadSettings`(`.env` 값 + 설정 모달 값 병합, 모달 값 우선)/
    `loadStoredSettings`/`saveSettings`(키 `pbl_timetracker_settings`),
    `loadEntries`/`saveEntries`(날짜별 키 `pbl_timetracker_entries_<YYYY-MM-DD>`).
- `Open_App.bat` — 더블클릭 실행용 런처. `build_config.ps1`을 먼저 실행한 뒤
  `index.html`을 연다.
- `build_config.ps1` — `.env`의 `OPENROUTER_API_KEY`(필수)/`OPENROUTER_MODEL`
  (선택)을 읽어 `config.js`(`window.APP_CONFIG`)를 생성. `file://` 페이지는
  `.env`를 직접 읽을 수 없어서 쓰는 우회책. `config.js`는 키가 들어 있으므로
  `.gitignore` 대상이다. `.env.example`이 형식 예시.

## How to run
`.env`에 `OPENROUTER_API_KEY=...`를 넣고 `Open_App.bat`을 더블클릭하면
키가 자동으로 적용된다(`.env`를 고쳤으면 bat으로 다시 열어야 반영됨).
`index.html`을 직접 열면 `config.js`가 갱신되지 않으므로, 그때는 "⚙️ 설정"에서
키를 입력한다. 설정 모달에 입력한 키/모델이 `.env` 값보다 우선한다.

## Notes
- `response_format: {type: 'json_object'}`를 의도적으로 보내지 않는다 —
  설정에서 임의의 OpenRouter 모델 ID를 직접 입력할 수 있게 했는데, 모델/
  제공자에 따라 이 파라미터 지원 여부가 달라 요청 자체가 거부될 위험이
  있기 때문. 대신 시스템 프롬프트의 강한 지시 + 클라이언트의 방어적 파싱
  (`parseAIContent`)으로 JSON 출력을 확보한다.
- API 키는 `localStorage`에 평문으로 저장되고 브라우저에서 OpenRouter로
  직접 호출된다 — 본인만 쓰는 개인 도구라는 전제하의 의도적 선택
  (`report/PRD.md` "아키텍처 결정" 참고). 공유 PC나 여러 사람이 쓰는 배포 환경에는
  부적합하다.
- 같은 날 여러 번 제출하면 기존 기록을 덮어쓰지 않고 새 항목을 추가한다.
  잘못 추출된 항목은 직접 수정 폼에서 고친다.
- 종료 시각이 시작보다 이르면 다음 날로 계산한다. 같은 시각은 종료 확인이 필요하며,
  시각만으로 여러 날 일정을 표현하지 않는다. 못 함은 합산에서 제외하고 중복·완료 구간을 구분한다.
- PWA는 화면 자산만 캐시한다. 로그인·API·외부 요청을 캐시하지 않으며 새 버전은 사용자가 적용한다.
