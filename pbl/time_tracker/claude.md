<!-- Created: 2026-11-26 10:49:25 -->
# pbl/time_tracker — AI 채팅 타임트래커

## Purpose
하루 일과를 자연어로 한 번에 입력하면 OpenRouter 경유 LLM이 이를 분석해
시간대별 활동으로 구조화하고 타임라인/목록으로 자동 채워주는 개인용 웹앱.
전체 요구사항/아키텍처 결정은 `PRD.md` 참고.

## Progress
- [x] Launch config reads root `.env` then project `.env`; generated config is ignored.
- [x] AI submissions retain their original date across navigation and preserve new drafts.
- [x] Added offline regression checks: `node --test script.test.cjs`.
- [x] MVP 구현 완료: 설정(API 키/모델) → 하루 텍스트 제출 → OpenRouter 호출 →
      JSON 파싱/정규화 → 타임라인(시각 있음) + 미지정 목록(시각 없음) 렌더링 →
      `localStorage` 날짜별 저장, 개별 삭제, 오늘 전체 삭제.
- [x] v2 다이어리 레이아웃(`image.png` 참고): 모눈종이 기록지, 04시 시작
      한 칸 "시간 기록" 타임라인, 형광펜 블록, 할 일 ○/✕ 토글, 한 줄 다짐 +
      "보고 느낀 것"(AI 자동 채움 + 직접 수정), AI 입력은 플로팅 버튼 패널.
      계획/실제 두 칸과 감사한 일/적용할 것 칸은 넣었다가 사용자 요청으로 뺐다.
- [x] `.env` 키 지원(`build_config.ps1` → `config.js`).
- [x] 상단 WEEKLY 스트립: 이번 주 일~토, 칸 클릭 시 그 날짜 기록지로 전환.
- [x] 템플릿: 📋 모달에서 자연어(AI 변환) 또는 선택한 날 기록으로 저장 →
      AI 입력에서 이름만 언급하면 그대로 추가, AI 패널 칩으로 원클릭 추가.

## Tech stack
순수 HTML/CSS/JS, 4개 파일(`index.html`/`style.css`/`script.js`) +
`Open_App.bat` — 서버/빌드 단계 없음. week06/week07과 동일한 패턴.
LLM 호출만 예외적으로 외부 API(OpenRouter)를 브라우저에서 직접 `fetch`.

## Files
- `PRD.md` — 요구사항 및 아키텍처 결정(서버 미사용, OpenRouter 직접 호출,
  입력 방식, 결과 화면 분기 기준 등).
- `README.md` — 사용자용 소개/실행 방법/사용법.
- `prompts.md` — 앱을 처음부터 만드는 5단계 개발 프롬프트(단계별로 PRD의
  수용 기준 AC 번호로 확인).
- `image.png` — v2 레이아웃의 참고 이미지(종이 데일리 플래너).
- `index.html` — `.weekly` 주간 스트립 + `.sheet` 기록지(상단 날짜/다짐,
  타임라인, 할 일 목록, "보고 느낀 것" textarea) + 플로팅 버튼(`#ai-fab`)과 AI 패널(`#ai-panel`,
  텍스트 영역/제출) + 토스트 + 설정 모달 마크업. Gaegu 손글씨 폰트를
  Google Fonts에서 불러오며, 오프라인이면 시스템 폰트로 대체된다.
- `style.css` — 타임라인은 `.timeline` 안에 24개의 `.hour-row`
  (라벨 | 기록 칸)를 쌓고, 활동 블록(`.entry-block`)을
  `position: absolute`로 얹는다. `--hour-height`가 세로 스케일을 정한다(`script.js`의 `HOUR_HEIGHT`와
  일치해야 함). 카테고리 파스텔 색상은 `.category-<key>` 클래스로 블록과
  배지가 공유하고, `mix-blend-mode: multiply`로 형광펜 느낌을 낸다.
- `script.js` — 전체 로직. 핵심 함수:
  - `callOpenRouter`/`buildSystemPrompt`/`parseAIContent`/`normalizeEntries`
    — OpenRouter Chat Completions 호출, 시스템 프롬프트 구성, 방어적 JSON
    파싱(코드펜스 제거 → `JSON.parse` → 실패 시 `{...}` 정규식 추출),
    `category`/`startTime`/`endTime` 검증 및 정규화.
  - `renderTimeline`/`renderTodos`/`render` — `startTime`이 `null`인
    항목은 타임라인이 아니라 할 일 목록으로 분기. `sheetOffset`이 시각을
    04:00 기준 분으로 바꾸고, `entrySpan`/`entryDurationMinutes`가 블록
    위치·길이를 계산한다(타임라인과 주간 합계가 공유).
  - `renderWeek`/`summarizeDay`/`selectDate` — 이번 주 일~토 스트립.
    모든 읽기/쓰기는 `selectedDate`(기본값 `TODAY_KEY`) 기준이다.
  - `normalizeReflection`/`mergeReflection`, `loadDayMeta`/`saveDayMeta`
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
  (`PRD.md` "아키텍처 결정" 참고). 공유 PC나 여러 사람이 쓰는 배포 환경에는
  부적합하다.
- 같은 날 여러 번 제출하면 기존 기록을 덮어쓰지 않고 새 항목을 추가한다.
  잘못 추출된 항목을 고치는 UI는 없고, 삭제 후 다시 그 활동만 입력해
  재생성하는 방식으로 대체한다(`PRD.md`의 범위 밖 항목 참고).
- 종료 시각이 끝 시각보다 이르거나 같으면(자정을 넘기는 경우) 다음날로
  24시간을 더해 best-effort로 길이를 계산한다 — 여러 날에 걸친 일정이나
  겹치는 시간대를 깔끔히 정리해 주지는 않는다.
