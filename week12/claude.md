<!-- Created: 2026-12-03 10:22:46 -->

# week12 — AI 공감 다이어리

## Purpose
오늘 있었던 일을 한 줄(또는 몇 문장)로 쓰면, AI가 감정을 분석하고 공감하며
위로해 주는 개인용 일기 웹앱. 서버 없이 `index.html`을 열면 동작하는 순수
클라이언트. `pbl/time_tracker/`와 같은 패턴(브라우저에서 OpenRouter 직접
호출, `.env` → `build_config.ps1` → `config.js` 브리지)을 재사용한다.

## Progress
- [x] AI 연동 모듈(`ai.js`)과 `.env`/`config.js` 빌드 체인 완성.
- [x] 프론트엔드 UI(`index.html`, `style.css`, `script.js`) 완성.
- [x] QA: 헤드리스 Edge + `fetch` mock으로 UI 흐름 점검 통과(아래 Notes).
- [ ] 실제 OpenRouter 키로 end-to-end 호출 확인 — 사용자가 키 입력 후.

## Files
- `ai.js` — AI 연동 전용 순수 함수 모듈. DOM 조작 없음, 모듈 시스템 없이
  `<script>` 태그로 로드되는 top-level function 선언만 포함. **함수 계약은
  아래 "ai.js 계약" 섹션 참고.**
- `.env.example` — `OPENROUTER_API_KEY`(필수), `OPENROUTER_MODEL`(선택,
  기본값은 `ai.js`의 `DEFAULT_MODEL`과 동일) 형식 예시.
- `build_config.ps1` — `.env`를 읽어 `config.js`(`window.APP_CONFIG =
  {apiKey, model}`)를 생성한다. 루트 `.env`를 먼저 읽고, 있으면 `week12/.env`
  값으로 덮어쓴다(같은 키 기준 나중에 읽은 값이 이긴다 — `pbl/time_tracker`와
  동일 패턴). 어느 쪽 `.env`도 없으면 에러 없이 빈 값의 `config.js`
  (`window.APP_CONFIG = {"apiKey":"","model":""}`)를 만든다. `file://`로 연
  페이지는 `.env`를 직접 읽을 수 없어서 쓰는 우회책. `config.js`는 API 키가
  들어 있으므로 루트 `.gitignore`에 `week12/config.js`로 등록되어 있다.
- (의도적으로 `Open_App.bat` 없음 — 더블클릭 런처는 이 프로젝트 범위에서
  빠졌다. `config.js`를 갱신하려면 PowerShell에서 `build_config.ps1`을 직접
  실행한다. UI에 설정 입력 화면을 두어 `.env` 없이도 쓸 수 있게 하는 편이
  더 중요하다.)
- `index.html` — 마크업. `ai.js` → `config.js`(없어도 됨) → `script.js` 순서로
  로드한다.
- `style.css` — 따뜻한 크림/살구 톤 다이어리 UI, 480px 이하 모바일 대응,
  감정별 `.emotion-*` 카드 색.
- `script.js` — DOM 로직. 설정(localStorage `empathyDiary.settings`, 사용자
  입력값 우선 → 없으면 `.env` 값), 빈 입력/키 미설정 안내, 로딩 중 중복 제출
  방지, 결과 카드 렌더링, 오늘 기록(localStorage `empathyDiary.entries`,
  날짜별 필터) 표시. AI 결과·사용자 글은 모두 `textContent`로만 넣는다.
- `image.png` — 기존에 저장되어 있던 참고 이미지(이 작업에서 만들지 않음,
  프론트엔드 레이아웃 참고용으로 추정).

## ai.js 계약

### `function readEnvConfig()`
`window.APP_CONFIG`(없으면 `{}`)에서 `apiKey`/`model`을 꺼내 각각
`.trim()`한 뒤 `{ apiKey: string, model: string }`로 반환. 값이 없거나
문자열이 아니면 빈 문자열(`''`)을 돌려준다. UI는 이 함수로 `.env` 기본값을
읽어와, 설정 화면 등에서 사용자가 직접 입력한 값과 병합하는 데 쓰면 된다
(병합 우선순위 정책은 프론트엔드가 정한다 — `pbl/time_tracker`의
`loadSettings`처럼 "사용자 입력값 우선, 없으면 `.env` 값" 패턴을 참고해도 좋다).

### `async function analyzeDiaryEntry(apiKey, model, entryText)`
OpenRouter Chat Completions API를 호출해 일기 텍스트를 감정 분석 +
공감 메시지로 변환하는 메인 진입점. DOM을 전혀 건드리지 않는다.

- 파라미터
  - `apiKey: string` — OpenRouter API 키. 비어 있으면 즉시
    `Error('OpenRouter API 키가 설정되지 않았습니다.')`를 throw.
  - `model: string` — 모델 ID. falsy/빈 문자열이면 `window.APP_CONFIG.model`을
    쓰고, 그것도 없으면 `DEFAULT_MODEL`(`'deepseek/deepseek-chat-v3.1:free'`)로
    대체된다. 즉 호출자가 `''`나 `null`을 넘겨도 안전하다.
  - `entryText: string` — 사용자가 쓴 하루 기록. trim 후 비어 있으면
    `Error('일기 내용을 입력하세요.')`를 throw.
- 반환값 (성공 시, Promise):
  ```js
  {
    emotion: 'joy' | 'sadness' | 'anger' | 'anxiety' | 'tired' | 'calm' | 'neutral',
    emotionLabel: string,   // 한국어 표시 라벨, 예: '기쁨', '슬픔', '불안' 등
    empathyMessage: string  // AI가 생성한 공감/위로 문장 2~4문장, 글 내용을 반영
  }
  ```
- 실패 시: 항상 한국어 메시지를 담은 `Error`를 throw한다(절대 reject 없이
  조용히 실패하지 않음). UI는 `try/catch`로 감싸고 `error.message`를 그대로
  사용자에게 보여주면 된다. 메시지 종류:
  - API 키 미설정 / 입력 텍스트 없음 (위 참고)
  - 네트워크 오류: `'네트워크 오류가 발생했습니다. 인터넷 연결을 확인하세요.'`
  - HTTP 401: `'API 키가 올바르지 않습니다. 설정을 확인하세요.'`
  - HTTP 429: `'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'`
  - 그 외 HTTP 오류: OpenRouter가 준 오류 메시지 또는
    `` `AI 호출에 실패했습니다 (HTTP ${status}).` ``
  - 응답 본문을 JSON으로 못 읽음: `` `AI 응답을 읽지 못했습니다 (HTTP ${status}).` ``
  - 응답 content 비어 있음: `'AI 응답이 비어 있습니다. 다시 시도해 주세요.'`
  - JSON 파싱 실패 / `emotion` 필드 누락·값이 7종 밖:
    `'AI 응답을 해석하지 못했습니다. 다시 시도해 주세요.'`

### 내부 전용 (UI에서 직접 호출할 필요 없음)
`DEFAULT_MODEL`, `VALID_EMOTIONS`, `EMOTION_LABELS_KO`, `buildSystemPrompt()`,
`parseAIContent(content)`(코드펜스 제거 → `JSON.parse` → 실패 시 `{...}`
정규식 추출), `normalizeEmotionResult(parsed)`, `callOpenRouter(apiKey, model,
systemPrompt, text)` — 전역 함수로 선언되어 있어 기술적으로는 호출 가능하지만
`analyzeDiaryEntry` 하나만 쓰면 충분하다.

`response_format`은 의도적으로 보내지 않는다(`pbl/time_tracker`와 동일한
이유 — 모델/제공자마다 지원 여부가 다름). 대신 강한 프롬프트 지시 +
`parseAIContent`의 방어적 파싱으로 JSON 출력을 확보한다.

## How to run (UI 완성 후)
`index.html`을 더블클릭해서 바로 연다. `.env`를 적용하려면 먼저 PowerShell에서
`build_config.ps1`을 실행해 `config.js`를 생성해 두거나(최신 `.env` 값 반영),
그냥 UI의 설정 화면에서 API 키를 직접 입력해도 된다.

## Notes
- API 키 테스트는 아직 하지 못했다(API 키 미보유). 대신 헤드리스 Edge에서
  `fetch`를 mock해 점검: 키 없음 안내, 빈 입력 거부, 설정 저장(키 trim),
  로딩 표시·중복 제출 방지, 결과/기록 렌더링, HTML 주입 차단, 401/429/
  네트워크/해석 실패 오류 노출(입력 유지), 코드펜스 JSON 파싱 — 모두 통과.
  375px/1280px 레이아웃도 확인.
- `.env`가 루트와 `week12/` 양쪽에 있으면 `week12/.env` 값이 우선한다(마지막에
  읽은 값이 이기도록 구현).
