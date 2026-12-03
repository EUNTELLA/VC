<!-- Created: 2026-12-03 10:33:12 -->

# week13 — PDF 문서 요약 (PRD / 기능 명세)

## 1. 개요

| 항목 | 내용 |
|---|---|
| 제품 | PDF를 올리면 AI가 한국어로 요약해 주는 웹앱 |
| 대상 사용자 | 강의자료·논문·보고서를 빠르게 훑어보고 싶은 학생(한국어 사용자) 1인 |
| 핵심 흐름 | PDF 드래그앤드롭/클릭 선택 → 브라우저에서 텍스트 추출 → OpenRouter AI 요약 → 한 줄 요약·핵심 요약·키워드 표시 → 복사 |
| 실행 방식 | 서버 없음. `week13/index_pdf.html`을 **더블클릭(file:// URL)** 하면 바로 동작 |
| 참고 프로젝트 | `week12/`(AI 공감 다이어리) — `.env` → `build_config.ps1` → `config.js` 브리지, 설정 모달, `ai.js`의 전역 함수 패턴을 그대로 따른다 |

### 1.1 고정된 기술 결정 (변경 금지)

| # | 결정 | 이유 |
|---|---|---|
| T-1 | 순수 클라이언트 앱, 진입 파일은 `week13/index_pdf.html` | 서버 없이 더블클릭으로 실행 |
| T-2 | PDF 텍스트 추출은 pdf.js **UMD 빌드**를 CDN에서 로드: `https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js`, 워커는 `https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js` | ES 모듈 스크립트(`type="module"`)는 file://에서 로드되지 않음. 3.x는 UMD 빌드를 제공하는 마지막 계열 |
| T-3 | 추출 로직은 `week13/pdf_extract.js` | 백엔드 담당 범위 |
| T-4 | AI는 OpenRouter Chat Completions(`https://openrouter.ai/api/v1/chat/completions`)를 브라우저에서 직접 호출, 기본 모델 `deepseek/deepseek-chat-v3.1:free` | week12와 동일 |
| T-5 | AI 로직은 `week13/ai.js` | AI 통합 담당 범위 |
| T-6 | API 키: `week13/.env`(`OPENROUTER_API_KEY` 필수, `OPENROUTER_MODEL` 선택) → `week13/build_config.ps1` → `week13/config.js`(`window.APP_CONFIG = {apiKey, model}`), `config.js`는 gitignore | file:// 페이지는 `.env`를 직접 읽을 수 없음 |
| T-7 | 설정 모달(localStorage)로 키/모델 입력·덮어쓰기 가능 | `.env` 없이도 사용 가능하게 |
| T-8 | UI 파일은 `index_pdf.html`, `style.css`, `script.js`. 모든 JS는 모듈 시스템 없는 전역 함수(`<script>` 태그 로드) | file:// 호환, week12와 동일 |

### 1.2 파일 구성과 로드 순서

```
week13/
  PRD.md              (이 문서)
  index_pdf.html      진입 파일
  style.css
  script.js           DOM/상태 관리
  pdf_extract.js      PDF 검증·텍스트 추출 (DOM 접근 없음)
  ai.js               청크 분할·OpenRouter 호출·결과 정규화 (DOM 접근 없음)
  build_config.ps1    .env → config.js 생성
  .env.example        OPENROUTER_API_KEY=, OPENROUTER_MODEL= 예시
  .env                (사용자 생성, gitignore)
  config.js           (생성물, gitignore)
```

`index_pdf.html`의 `<script>` 순서: `pdf.min.js`(CDN) → `pdf_extract.js` → `ai.js` → `config.js`(없어도 오류 없이 진행) → `script.js`.

`build_config.ps1`은 week12와 동일 동작: 루트 `.env`를 먼저 읽고 `week13/.env` 값으로 덮어쓴다. 어느 쪽도 없으면 `window.APP_CONFIG = {"apiKey":"","model":""}`를 생성한다. 루트 `.gitignore`에 `week13/config.js`를 추가한다(`.env`가 이미 무시되는지도 확인).

---

## 2. 제한값 (상수)

| 상수 | 값 | 위치 | 의미 |
|---|---|---|---|
| `MAX_FILE_SIZE_BYTES` | `20 * 1024 * 1024` (20MB) | `pdf_extract.js` | 초과 시 추출 전에 거부 |
| `MAX_PAGES` | `100` | `pdf_extract.js` | 문서를 연 직후 페이지 수 확인, 초과 시 거부(앞부분만 요약하지 않음) |
| `MIN_TEXT_CHARS` | `50` | `pdf_extract.js` | 공백 제외 글자 수가 이보다 적으면 "텍스트 없음(스캔본)"으로 판정 |
| `CHUNK_CHAR_LIMIT` | `12000` | `ai.js` | AI 호출 1회에 보내는 본문 최대 글자 수 |
| `MAX_CHUNKS` | `8` | `ai.js` | 요약 대상 최대 청크 수. 즉 최대 96,000자까지 요약, 초과분은 잘라내고 `truncated: true` |
| `REQUEST_TIMEOUT_MS` | `90000` | `ai.js` | AI 호출 1회 타임아웃(AbortController) |
| `DEFAULT_MODEL` | `'deepseek/deepseek-chat-v3.1:free'` | `ai.js` | 모델 미지정 시 기본값 |

---

## 3. 기능 요구사항 (FR)

### 3.1 업로드

| ID | 요구사항 |
|---|---|
| FR-01 | 업로드 영역(드롭존)에 PDF 파일을 드래그앤드롭하면 처리가 시작된다. |
| FR-02 | 드롭존을 클릭하거나 Enter/Space 키를 누르면 파일 선택창(`<input type="file" accept="application/pdf,.pdf">`)이 열린다. |
| FR-03 | 파일을 드롭존 위로 끌고 오면 드롭존에 강조 스타일(`.is-dragover`)이 적용되고, 벗어나거나 드롭하면 해제된다. |
| FR-04 | 드롭존 밖(페이지 아무 곳)에 파일을 떨어뜨려도 브라우저가 PDF를 열며 페이지를 이탈하지 않는다(`window`의 `dragover`/`drop` 기본 동작 차단). |
| FR-05 | 파일 2개 이상을 한 번에 드롭하면 처리하지 않고 오류 `'PDF 파일은 한 번에 하나만 올릴 수 있습니다.'`를 표시한다. |
| FR-06 | 같은 파일을 연속으로 다시 선택해도 처리가 시작된다(선택 후 `input.value = ''` 초기화). |
| FR-07 | 드롭존에 안내 문구 "PDF를 끌어다 놓거나 클릭해서 선택하세요 (최대 20MB, 100쪽)"와 "추출한 텍스트는 요약을 위해 OpenRouter로 전송됩니다."를 표시한다. |

### 3.2 처리 흐름

| ID | 요구사항 |
|---|---|
| FR-10 | 파일을 받으면 ① API 키 확인 → ② `validatePdfFile(file)` → ③ `extractPdfText` → ④ `summarizeDocument` 순서로 진행한다. |
| FR-11 | ①에서 키(설정값 우선, 없으면 `.env` 값)가 비어 있으면 추출하지 않고 오류 `'OpenRouter API 키가 설정되지 않았습니다. 오른쪽 위 설정 버튼에서 키를 입력하세요.'`를 표시한다. |
| FR-12 | 추출 중에는 "텍스트 추출 중… (3/12쪽)" 형식의 문구와 진행 막대를 페이지 단위로 갱신한다. |
| FR-13 | 요약 중에는 청크 1개면 "AI가 요약하는 중…", 여러 개면 "AI가 요약하는 중… (2/5)" / 마지막 종합 단계는 "요약을 종합하는 중… (5/5)" 문구와 진행 막대를 표시한다. |
| FR-14 | 추출 또는 요약이 진행 중(busy)일 때 드롭존·파일 선택·설정 저장·새 파일 버튼이 비활성화되고, 들어온 드롭/선택 이벤트는 무시된다(중복 제출 방지). |
| FR-15 | 요약 단계에서 실패하면 오류와 함께 **"다시 시도"** 버튼을 보여주고, 누르면 이미 추출한 텍스트로 요약만 다시 실행한다(재추출 없음). |
| FR-16 | 진행 중 취소 기능은 없다(범위 제외 참고). |

### 3.3 결과 표시

| ID | 요구사항 |
|---|---|
| FR-20 | 완료 시 결과 카드에 파일명, 페이지 수, 추출 글자 수, 처리 청크 수를 표시한다. |
| FR-21 | 결과 카드에 **한 줄 요약**(`oneLine`), **핵심 요약**(`keyPoints`, 번호 없는 bullet 목록), **주요 키워드**(`keywords`, 칩 형태)를 이 순서로 표시한다. `keywords`가 빈 배열이면 키워드 영역을 숨긴다. |
| FR-22 | `meta.truncated`가 `true`면 결과 상단에 경고 `'문서가 길어 앞부분 약 96,000자만 요약했습니다.'`를 표시한다. |
| FR-23 | AI 결과·파일명 등 외부 유래 문자열은 모두 `textContent`로만 DOM에 넣는다(`innerHTML` 금지). |
| FR-24 | **"요약 복사"** 버튼은 아래 형식의 평문을 클립보드에 복사하고, 성공 시 버튼 문구를 2초간 "복사했습니다"로 바꾼다. `navigator.clipboard` 실패 시 숨긴 `<textarea>` + `document.execCommand('copy')`로 재시도하고, 그것도 실패하면 `'복사에 실패했습니다.'`를 표시한다. |
| FR-25 | **"새 파일 요약"** 버튼을 누르면 결과/오류/진행 상태를 모두 지우고 idle 상태로 돌아간다. |

복사 형식(FR-24):

```
[PDF 요약] 파일명.pdf
한 줄 요약: {oneLine}

핵심 요약:
- {keyPoints[0]}
- {keyPoints[1]}
...

키워드: {keywords를 ", "로 연결}
```

(`keywords`가 비면 마지막 "키워드:" 줄 생략)

### 3.4 설정

| ID | 요구사항 |
|---|---|
| FR-30 | 헤더 오른쪽 위 설정 버튼이 모달을 열고, API 키(password 입력)와 모델(text 입력, placeholder = 기본 모델명)을 입력받는다. |
| FR-31 | 저장 시 값을 trim해 localStorage `pdfSummary.settings`에 `{"apiKey": "...", "model": "..."}`로 저장한다. |
| FR-32 | 실제 사용값 우선순위: 설정 모달 값 → `.env`(`readEnvConfig()`) 값 → (모델만) `DEFAULT_MODEL`. |
| FR-33 | `.env`에서 키를 읽어온 상태면 모달에 "`.env`의 키를 사용 중입니다" 안내를 보여 주며, 키 값 자체는 입력란에 채우지 않는다. |
| FR-34 | 모달은 "취소" 버튼, 배경 클릭, Esc 키로 닫힌다. |

---

## 4. 상태 정의

`script.js`는 하나의 상태 값으로 화면을 그린다. 루트 요소에 `data-state="<상태>"`를 붙여 CSS/QA가 상태를 확인할 수 있게 한다.

| 상태 | 진입 조건 | 화면 | 허용 동작 |
|---|---|---|---|
| `idle` | 최초 로드, 새 파일 요약 | 드롭존 + 안내 문구 | 업로드, 설정 |
| `dragover` | idle/done/error에서 파일을 드롭존 위로 끌어옴 (시각 효과 전용, `.is-dragover` 클래스) | 드롭존 강조 | 드롭 |
| `extracting` | 검증 통과 후 추출 시작 | 파일명, "텍스트 추출 중… (n/N쪽)", 진행 막대 | 없음(busy) |
| `summarizing` | 추출 성공 후 | "AI가 요약하는 중… (i/T)", 진행 막대 | 없음(busy) |
| `done` | 요약 성공 | 결과 카드, 복사/새 파일 버튼 | 복사, 새 파일, 새 업로드, 설정 |
| `error` | 어느 단계든 실패 | 빨간 오류 박스(`role="alert"`)에 한국어 메시지, 새 파일 버튼, (요약 실패 시) 다시 시도 버튼 | 다시 시도, 새 파일, 새 업로드, 설정 |

- `done`/`error` 상태에서도 드롭존은 보이며, 새 파일을 올리면 이전 결과를 지우고 바로 처리한다.
- busy = `extracting` 또는 `summarizing`.

---

## 5. 모듈 계약

두 모듈 모두 **DOM에 접근하지 않고**, 모듈 시스템 없이 top-level `const`/`function` 선언만 둔다. 실패는 항상 **한국어 `message`와 `code` 속성을 가진 `Error`를 throw**한다. UI는 `try/catch`로 감싸 `error.message`를 그대로 보여주면 되고, QA는 `error.code`로 판별한다.

오류 객체 생성 헬퍼(각 파일에 하나씩, 이름 충돌 방지를 위해 접두사 사용):

```js
// pdf_extract.js
function createPdfError(code, message) { const e = new Error(message); e.code = code; return e; }
// ai.js
function createAiError(code, message) { const e = new Error(message); e.code = code; return e; }
```

### 5.1 `pdf_extract.js`

#### `function validatePdfFile(file)`
- 동기. 추출 전에 호출. 통과하면 `undefined`를 반환, 실패하면 throw.
- 검사 순서와 오류:

| 순서 | 조건 | `code` | `message` |
|---|---|---|---|
| 1 | `file`이 없음 | `NO_FILE` | `'파일을 선택하세요.'` |
| 2 | 이름이 `.pdf`(대소문자 무시)로 끝나지 않고 `file.type !== 'application/pdf'` | `NOT_PDF` | `'PDF 파일만 업로드할 수 있습니다.'` |
| 3 | `file.size === 0` | `EMPTY_FILE` | `'빈 파일입니다. 다른 PDF를 선택하세요.'` |
| 4 | `file.size > MAX_FILE_SIZE_BYTES` | `FILE_TOO_LARGE` | `` `PDF 파일 크기는 최대 20MB까지 가능합니다. (현재: ${mb}MB)` `` (`mb`는 소수 첫째 자리) |

#### `async function extractPdfText(file, onProgress)`
- 파라미터
  - `file: File` — `validatePdfFile`을 통과한 파일(내부에서 다시 호출해도 됨).
  - `onProgress?: ({ current: number, total: number }) => void` — 각 페이지 추출 직후 호출(`current`는 1부터). 생략 가능.
- 동작
  1. `window.pdfjsLib`이 없으면 throw `PDFJS_NOT_LOADED`.
  2. `pdfjsLib.GlobalWorkerOptions.workerSrc`가 비어 있으면 T-2의 워커 URL로 설정.
  3. `file.arrayBuffer()` → `pdfjsLib.getDocument({ data }).promise`로 연다.
  4. `numPages > MAX_PAGES`면 throw `TOO_MANY_PAGES`.
  5. 페이지마다 `getTextContent()` → 항목의 `str`을 이어 붙이되 `hasEOL`이면 `'\n'`, 아니면 `' '`로 구분. 연속 공백은 하나로, 3줄 이상 빈 줄은 2줄로 정리하고 trim.
  6. 페이지 텍스트를 `'\n\n'`으로 합쳐 `text`를 만든다.
  7. 공백 제외 글자 수가 `MIN_TEXT_CHARS` 미만이면 throw `NO_TEXT`.
  8. 끝나면 `pdfDocument.destroy()`로 정리(성공·실패 모두).
- 반환값

```js
{
  fileName: string,   // file.name
  pageCount: number,  // 전체 페이지 수
  pages: string[],    // 페이지별 정리된 텍스트 (length === pageCount, 빈 페이지는 '')
  text: string,       // pages를 '\n\n'으로 합친 전체 텍스트
  charCount: number   // text.length
}
```

- 오류

| 상황 | `code` | `message` |
|---|---|---|
| validate 실패 | (위 표) | (위 표) |
| pdf.js 미로드(CDN 실패/오프라인) | `PDFJS_NOT_LOADED` | `'PDF 처리 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침하세요.'` |
| 암호 걸린 PDF (`err.name === 'PasswordException'`) | `PDF_PASSWORD` | `'암호로 보호된 PDF는 지원하지 않습니다. 암호를 해제한 뒤 다시 올려 주세요.'` |
| 손상/비PDF 내용 (`InvalidPDFException`, `MissingPDFException`, `UnexpectedResponseException`) | `PDF_CORRUPT` | `'PDF 파일이 손상되었거나 올바른 PDF 형식이 아닙니다.'` |
| 페이지 수 초과 | `TOO_MANY_PAGES` | `` `PDF는 최대 100쪽까지 요약할 수 있습니다. (현재: ${numPages}쪽)` `` |
| 텍스트 레이어 없음(스캔본/이미지 PDF) | `NO_TEXT` | `'이 PDF에서 텍스트를 찾을 수 없습니다. 스캔한 이미지로만 된 PDF는 지원하지 않습니다.'` |
| 그 외 | `PDF_READ_FAILED` | `'PDF를 읽는 중 오류가 발생했습니다.'` |

### 5.2 `ai.js`

#### `function readEnvConfig()`
week12와 동일. `window.APP_CONFIG`(없으면 `{}`)에서 `{ apiKey: string, model: string }`(각각 trim, 없으면 `''`)를 반환.

#### `function splitTextIntoChunks(text, maxChars)`
- `maxChars` 기본값 `CHUNK_CHAR_LIMIT`. `string[]` 반환, 각 원소 길이 ≤ `maxChars`, 빈 문자열 원소 없음.
- 경계 우선순위: 빈 줄(`'\n\n'`) → 줄바꿈 → 문장 끝(`. `, `다. `) → 공백 → 강제 분할. 빈/공백 텍스트면 `[]`.
- 청크를 이어 붙이면(경계 공백 차이 제외) 원문 내용이 빠짐없이 들어 있다.

#### `async function summarizeDocument(apiKey, model, text, options)`
- 파라미터
  - `apiKey: string` — 비어 있으면 throw `NO_API_KEY`.
  - `model: string` — falsy면 `window.APP_CONFIG.model` → `DEFAULT_MODEL` 순으로 대체.
  - `text: string` — 추출 텍스트. trim 후 비면 throw `EMPTY_TEXT`.
  - `options?: { fileName?: string, onProgress?: ({ phase, current, total }) => void }`
    - `fileName`은 프롬프트에 문서 제목 힌트로만 쓴다.
    - `onProgress`는 각 AI 호출 **시작 직전**에 호출. `phase`는 `'single' | 'map' | 'reduce'`.
- 동작 (map-reduce)
  1. `chunks = splitTextIntoChunks(text)`. `chunks.length > MAX_CHUNKS`면 앞 `MAX_CHUNKS`개만 쓰고 `truncated = true`.
  2. 청크 1개: 최종 요약 프롬프트로 1회 호출(`phase: 'single', current: 1, total: 1`).
  3. 청크 N개(N ≥ 2): 청크마다 **순차적으로**(병렬 금지, 무료 모델 429 방지) 부분 요약 호출(`phase: 'map', current: i, total: N+1`). 부분 요약도 최종과 같은 JSON 형식으로 받는다. 이후 N개 부분 요약을 `"[부분 i/N]"` 제목과 함께 이어 붙여 종합 호출 1회(`phase: 'reduce', current: N+1, total: N+1`). 총 호출 수 = N+1 ≤ 9.
  4. 중간 호출 하나라도 실패하면 전체를 실패로 처리하고 그 오류를 그대로 throw(부분 결과 반환 없음, 자동 재시도 없음).
  5. 프롬프트 요구: 원문 언어와 무관하게 **한국어**로 작성, 원문에 없는 내용 추측 금지, 아래 JSON 객체 하나만 출력(코드블록·설명 금지). `response_format`은 보내지 않는다(week12와 동일 이유) — 대신 `parseAIContent`로 방어적 파싱(코드펜스 제거 → `JSON.parse` → 실패 시 `{...}` 정규식 추출).
- AI에게 요구하는 JSON 형식

```json
{
  "oneLine": "문서 전체를 한 문장(80자 이내 권장)으로 요약",
  "keyPoints": ["핵심 내용 1", "핵심 내용 2", "... 3~7개"],
  "keywords": ["키워드1", "키워드2", "... 3~8개"]
}
```

- 정규화 규칙 (`normalizeSummary(parsed)`, 내부 함수)
  - `oneLine`: 문자열이고 trim 후 비어 있지 않아야 함. 아니면 해석 실패.
  - `keyPoints`: 배열이어야 하며, 문자열만 남기고 trim, 빈 항목 제거, 앞에서 최대 7개. 남은 것이 0개면 해석 실패.
  - `keywords`: 배열이 아니면 `[]`. 문자열만 trim, 빈 항목·중복 제거, 앞 `#` 제거, 최대 8개. 0개여도 실패 아님.
- 반환값 (Promise)

```js
{
  oneLine: string,
  keyPoints: string[],   // 1~7개
  keywords: string[],    // 0~8개
  meta: {
    model: string,       // 실제 사용한 모델 ID
    chunkCount: number,  // 실제 요약한 청크 수 (1~MAX_CHUNKS)
    totalChars: number,  // 입력 text.trim().length
    usedChars: number,   // 실제 AI에 보낸 청크 글자 수 합
    truncated: boolean   // MAX_CHUNKS 초과로 잘랐는지
  }
}
```

- 오류

| 상황 | `code` | `message` |
|---|---|---|
| 키 없음 | `NO_API_KEY` | `'OpenRouter API 키가 설정되지 않았습니다.'` |
| 텍스트 없음 | `EMPTY_TEXT` | `'요약할 텍스트가 없습니다.'` |
| `fetch` 자체 실패 | `NETWORK` | `'네트워크 오류가 발생했습니다. 인터넷 연결을 확인하세요.'` |
| 90초 타임아웃 | `TIMEOUT` | `'AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도하세요.'` |
| HTTP 401 | `UNAUTHORIZED` | `'API 키가 올바르지 않습니다. 설정을 확인하세요.'` |
| HTTP 429 | `RATE_LIMITED` | `'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'` |
| 기타 HTTP 오류 | `HTTP_ERROR` | OpenRouter `body.error.message` 또는 `` `AI 호출에 실패했습니다 (HTTP ${status}).` `` |
| 응답 본문 JSON 아님 | `BAD_RESPONSE` | `` `AI 응답을 읽지 못했습니다 (HTTP ${status}).` `` |
| `choices[0].message.content` 비어 있음 | `EMPTY_RESPONSE` | `'AI 응답이 비어 있습니다. 다시 시도해 주세요.'` |
| JSON 파싱 실패 / 정규화 실패 | `UNPARSEABLE` | `'AI 응답을 해석하지 못했습니다. 다시 시도해 주세요.'` |

#### 내부 전용 (전역이지만 UI가 직접 쓸 필요 없음)
`DEFAULT_MODEL`, `CHUNK_CHAR_LIMIT`, `MAX_CHUNKS`, `REQUEST_TIMEOUT_MS`, `createAiError`, `buildSummaryPrompt()`, `buildCombinePrompt()`, `parseAIContent(content)`, `normalizeSummary(parsed)`, `callOpenRouter(apiKey, model, systemPrompt, userText)`.

### 5.3 `script.js`가 기대하는 사용 예

```js
const settings = loadSettings(); // 설정 모달 값 → readEnvConfig() 순
const extraction = await extractPdfText(file, ({ current, total }) => showExtractProgress(current, total));
const summary = await summarizeDocument(settings.apiKey, settings.model, extraction.text, {
  fileName: extraction.fileName,
  onProgress: ({ phase, current, total }) => showSummaryProgress(phase, current, total)
});
```

---

## 6. 비기능 요구사항 (NFR)

| ID | 요구사항 |
|---|---|
| NFR-01 | Windows의 최신 Chrome/Edge에서 `index_pdf.html`을 더블클릭(file://)해 FR 전부가 동작한다. 로컬 서버가 필요 없다. |
| NFR-02 | PDF 원본은 어디에도 전송하지 않는다. 네트워크 전송은 CDN 스크립트 다운로드와 OpenRouter로의 추출 텍스트 전송뿐이다. |
| NFR-03 | API 키는 OpenRouter 요청의 `Authorization` 헤더 외에는 콘솔·화면·다른 요청에 노출하지 않는다. `config.js`·`.env`는 git에 커밋되지 않는다. |
| NFR-04 | 콘솔에 처리되지 않은 오류(uncaught error/unhandled rejection)가 남지 않는다. |
| NFR-05 | 375px 너비 모바일과 1280px 데스크톱에서 가로 스크롤 없이 표시된다(480px 이하 단일 열). |
| NFR-06 | 드롭존·버튼은 키보드로 조작 가능하고, 진행 문구는 `aria-live="polite"`, 오류는 `role="alert"`로 알린다. |
| NFR-07 | 모든 코드·주석은 영어, 화면 문구는 한국어. 새 파일 첫 줄에 생성 일시 주석(저장소 규칙). |
| NFR-08 | 10쪽 내외 텍스트 PDF의 추출은 3초 이내에 끝난다(AI 응답 시간 제외). |

---

## 7. 데이터 모델

| 저장소 | 키 | 형식 | 비고 |
|---|---|---|---|
| localStorage | `pdfSummary.settings` | `{ "apiKey": string, "model": string }` | 설정 모달 값. 파싱 실패 시 빈 값으로 간주 |
| `window.APP_CONFIG` | — | `{ apiKey: string, model: string }` | `config.js`(빌드 생성물) |
| 메모리(`script.js`) | — | `{ status, fileName, extraction, summary, error }` | 다시 시도용으로 `extraction`을 보관. 새로고침하면 사라짐 |

요약 기록(히스토리)은 저장하지 않는다.

---

## 8. 범위 제외 (Out of scope)

- 스캔본 OCR, 이미지·표·수식 해석
- 암호 PDF 암호 입력 기능
- 여러 파일 일괄 요약, 요약 히스토리 저장, 결과 파일(PDF/Word) 내보내기
- 진행 중 취소, 429 자동 재시도/대기, 스트리밍 응답
- 요약 길이·스타일 선택 옵션, 문서에 대한 질의응답(채팅)
- 서버/프록시, 로그인, 더블클릭 런처(`.bat`) — week12와 동일하게 제외
- 100쪽 초과 문서의 부분 요약(거부만 함)

---

## 9. 작업 순서와 의존관계

| 단계 | 담당 | 산출물 | 의존 |
|---|---|---|---|
| 1 | backend-architect | `pdf_extract.js` (5.1 계약) | 없음 — 2와 병렬 |
| 2 | ai-integration-specialist | `ai.js`(5.2 계약), `build_config.ps1`, `.env.example`, `.gitignore`에 `week13/config.js` 추가 | 없음 — 1과 병렬 |
| 3 | frontend-developer | `index_pdf.html`, `style.css`, `script.js` | 1·2의 계약(구현 전에는 같은 시그니처의 스텁으로 개발 가능) |
| 4 | qa-engineer | 10장 수용 기준 전부 검증, 발견한 문제는 해당 담당 파일에서 수정 후 재검증 | 1~3 |
| 5 | (마무리) | `week13/claude.md` 작성, 루트 `CLAUDE.md` 목록에 week13 추가 | 4 |

QA 준비물(테스트 PDF): ① 2~5쪽 일반 텍스트 PDF ② 12,000자 초과 PDF ③ 96,000자 초과 PDF ④ 101쪽 이상 PDF ⑤ 이미지만 있는 스캔본 PDF ⑥ 암호 PDF ⑦ 확장자만 `.pdf`로 바꾼 텍스트 파일 ⑧ 20MB 초과 파일 ⑨ `.png` 등 비PDF 파일 ⑩ 0바이트 `.pdf`. 실제 API 키가 없으면 `fetch`를 mock해 401/429/네트워크 오류/비JSON 응답/코드펜스 JSON/필드 누락 응답을 재현한다.

---

## 10. 수용 기준 (Acceptance Criteria)

형식: 조건 → 기대 결과

### 실행·설정
- **AC-01** `index_pdf.html`을 Chrome/Edge에서 더블클릭 → 콘솔 오류 없이 idle 상태(`data-state="idle"`) 화면이 뜬다(`config.js`가 없어도 동일).
- **AC-02** `.env`에 키를 넣고 `build_config.ps1` 실행 → `config.js`에 `window.APP_CONFIG = {"apiKey":"<키>","model":"..."}`가 생성되고, `.env`가 없으면 빈 값으로 생성된다.
- **AC-03** `git status` → `week13/config.js`와 `week13/.env`가 추적 대상에 나타나지 않는다.
- **AC-04** 설정 모달에 앞뒤 공백 포함 키 입력 후 저장 → localStorage `pdfSummary.settings.apiKey`에 trim된 값이 저장되고, 새로고침 후에도 유지된다.
- **AC-05** 설정 키와 `.env` 키가 모두 있음 → OpenRouter 요청 `Authorization` 헤더에 설정 키가 쓰인다. 설정 키를 지우면 `.env` 키가 쓰인다.
- **AC-06** 모델을 비워 둠 → 요청 본문 `model`이 `.env`의 `OPENROUTER_MODEL`, 그것도 없으면 `deepseek/deepseek-chat-v3.1:free`다.
- **AC-07** 설정 모달 → 취소 버튼/배경 클릭/Esc 각각으로 닫힌다.

### 업로드
- **AC-10** 텍스트 PDF를 드롭존에 드롭 → extracting → summarizing → done 순으로 상태가 바뀌고 결과 카드가 표시된다.
- **AC-11** 드롭존 클릭 또는 포커스 후 Enter → 파일 선택창이 열리고, 선택한 PDF가 AC-10과 같이 처리된다.
- **AC-12** 파일을 드롭존 위로 끌어옴 → `.is-dragover` 강조가 보이고, 벗어나거나 드롭하면 사라진다.
- **AC-13** 드롭존 밖에 PDF 드롭 → 브라우저가 PDF를 새로 열지 않고 페이지가 그대로 유지된다.
- **AC-14** 파일 2개 동시 드롭 → `'PDF 파일은 한 번에 하나만 올릴 수 있습니다.'`가 표시되고 AI 호출이 없다.
- **AC-15** done 상태에서 같은 파일을 다시 선택 → 다시 처리된다.

### 파일 검증·PDF 오류 (모두 AI 호출 0회, error 상태)
- **AC-20** API 키가 어디에도 없을 때 PDF 업로드 → 추출 없이 `'OpenRouter API 키가 설정되지 않았습니다. 오른쪽 위 설정 버튼에서 키를 입력하세요.'`
- **AC-21** `.png` 업로드 → `'PDF 파일만 업로드할 수 있습니다.'`
- **AC-22** 0바이트 `.pdf` → `'빈 파일입니다. 다른 PDF를 선택하세요.'`
- **AC-23** 20MB 초과 파일 → `'PDF 파일 크기는 최대 20MB까지 가능합니다. (현재: xx.xMB)'`, 추출 진행 표시가 나타나지 않는다.
- **AC-24** 101쪽 이상 PDF → `'PDF는 최대 100쪽까지 요약할 수 있습니다. (현재: N쪽)'`
- **AC-25** 이미지만 있는 스캔본 PDF → `'이 PDF에서 텍스트를 찾을 수 없습니다. 스캔한 이미지로만 된 PDF는 지원하지 않습니다.'`
- **AC-26** 암호 PDF → `'암호로 보호된 PDF는 지원하지 않습니다. 암호를 해제한 뒤 다시 올려 주세요.'`
- **AC-27** 확장자만 `.pdf`인 텍스트 파일 → `'PDF 파일이 손상되었거나 올바른 PDF 형식이 아닙니다.'`
- **AC-28** pdf.js CDN이 막힌 상태(오프라인)에서 업로드 → `'PDF 처리 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침하세요.'`
- **AC-29** AC-20~28 이후 정상 PDF 업로드 → 오류가 지워지고 정상 처리된다.

### 진행 표시·중복 방지
- **AC-30** 여러 쪽 PDF 업로드 → "텍스트 추출 중… (n/N쪽)"의 n이 1부터 N까지 증가하고 진행 막대가 함께 늘어난다.
- **AC-31** 12,000자 이하 문서 → AI 호출이 정확히 1회이고 "AI가 요약하는 중…"이 표시된다.
- **AC-32** 12,000자 초과 문서(N개 청크) → AI 호출이 정확히 N+1회 **순차**로 일어나고(동시 진행 요청 최대 1개), 문구가 "(1/N+1)"부터 "요약을 종합하는 중… (N+1/N+1)"까지 바뀐다. 결과 `meta.chunkCount === N`.
- **AC-33** 96,000자 초과 문서 → AI 호출이 9회(8+1)를 넘지 않고, 결과에 `'문서가 길어 앞부분 약 96,000자만 요약했습니다.'` 경고가 보인다.
- **AC-34** extracting/summarizing 중 다른 PDF를 드롭하거나 드롭존을 클릭 → 아무 일도 일어나지 않으며 추가 AI 호출이 없다. 새 파일·설정 저장 버튼은 비활성화 상태다.
- **AC-35** 모든 청크에 대해 각 AI 요청 본문의 사용자 텍스트 길이가 12,000자 이하다(종합 호출 제외).

### 결과·복사·초기화
- **AC-40** 정상 응답 → 한 줄 요약, 핵심 요약 bullet(1~7개), 키워드 칩(0~8개)이 이 순서로 표시되고 파일명·쪽수·글자 수가 보인다.
- **AC-41** AI 응답이 ```` ```json ... ``` ```` 코드펜스로 감싸져 있음 → 정상적으로 결과가 표시된다.
- **AC-42** AI 응답의 `keyPoints`가 10개 → 7개만 표시된다. `keywords`가 없음 → 키워드 영역이 숨겨지고 오류가 아니다.
- **AC-43** AI 응답 문자열에 `<img src=x onerror=alert(1)>` 포함 → 태그가 실행되지 않고 문자 그대로 보인다. 파일명에 HTML이 있어도 동일.
- **AC-44** "요약 복사" 클릭 → 클립보드에 3.3절 형식의 평문이 들어가고 버튼이 2초간 "복사했습니다"로 바뀐다.
- **AC-45** "새 파일 요약" 클릭 → 결과가 사라지고 `data-state="idle"`로 돌아간다.

### AI 오류 (error 상태, 다시 시도 버튼 표시)
- **AC-50** 응답 401 → `'API 키가 올바르지 않습니다. 설정을 확인하세요.'`
- **AC-51** 응답 429 → `'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'`
- **AC-52** `fetch` reject(네트워크 끊김) → `'네트워크 오류가 발생했습니다. 인터넷 연결을 확인하세요.'`
- **AC-53** 90초 이상 무응답 → `'AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도하세요.'`
- **AC-54** 응답 content가 JSON이 아닌 평문이거나 `oneLine`/`keyPoints`가 없음 → `'AI 응답을 해석하지 못했습니다. 다시 시도해 주세요.'`
- **AC-55** 응답 본문이 JSON이 아님(예: HTML 500) → `'AI 응답을 읽지 못했습니다 (HTTP 500).'`
- **AC-56** map 단계 2번째 호출에서 429 → 나머지 호출을 하지 않고 AC-51 메시지를 표시한다.
- **AC-57** AC-50~56 이후 "다시 시도" 클릭 → 추출 진행 표시 없이(재추출 없이) 요약만 다시 수행한다.
- **AC-58** AC-14, AC-20~57의 모든 오류 상황에서 콘솔에 uncaught error/unhandled rejection이 없다.

### 레이아웃
- **AC-60** 375px·1280px 너비에서 idle/done/error 화면 → 가로 스크롤이 없고 버튼·결과가 잘리지 않는다.

---

## 11. 확인이 필요한 사항 (기본값으로 진행)

1. 100쪽 초과 문서는 **거부**로 정했다. "앞 100쪽만 요약"을 원하면 FR/AC-24를 바꾼다.
2. 무료 모델 429가 잦으면 다음 단계에서 "429 시 1회 자동 재시도(5초 대기)"를 추가할 수 있다(현재 범위 제외).
3. 요약은 원문 언어와 무관하게 항상 한국어로 출력한다.
