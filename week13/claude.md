<!-- Created: 2026-12-03 10:57:10 -->

# week13 — PDF 문서 요약

## Purpose
PDF를 드래그앤드롭/클릭으로 올리면 브라우저에서 텍스트를 추출(pdf.js)하고,
OpenRouter AI가 한국어로 한 줄 요약·핵심 요약·키워드를 만들어 주는 순수
클라이언트 웹앱. 서버 없이 `index_pdf.html`을 더블클릭(file://)하면 동작한다.
`week12/`와 같은 `.env` → `build_config.ps1` → `config.js` 브리지와 전역 함수
패턴을 따른다. 상세 명세와 수용 기준(AC)은 `PRD.md` 참고.

## Progress
- [x] `pdf_extract.js`, `ai.js`, `build_config.ps1`, `.env.example`.
- [x] UI(`index_pdf.html`, `style.css`, `script.js`).
- [x] QA: 헤드리스 Edge(CDP) + `fetch` mock으로 AC 전체 점검, 발견한 버그 수정 후 재검증(아래 Notes).
- [ ] 실제로 동작하는 OpenRouter 키로 end-to-end 요약 호출 확인 — 키 입력 후. (현재 `.env`의 키는 401을 반환함. 401 안내 메시지가 UI까지 올바르게 표시되는 것만 실제 호출로 확인.)

## Files
- `index_pdf.html` — 진입 파일. 로드 순서: `pdf.min.js`(CDN) → `pdf_extract.js` → `ai.js` → `config.js`(없어도 됨) → `script.js`.
- `style.css` — 480px 이하 단일 열 모바일 대응.
- `script.js` — DOM/상태 관리. 루트 `#app`의 `data-state`(`idle`/`extracting`/`summarizing`/`done`/`error`)로 상태 표시. 설정은 localStorage `pdfSummary.settings`(모달 값 우선 → `.env` 값 → 모델은 기본값). 외부 유래 문자열은 모두 `textContent`.
- `pdf_extract.js` — PDF 검증·추출(DOM 접근 없음).
- `ai.js` — 청크 분할·OpenRouter 호출·결과 정규화(DOM 접근 없음).
- `build_config.ps1` — `.env`(루트 → `week13/` 순, 나중 값이 우선)를 `config.js`로 변환. 빈 값은 앞선 값을 지우지 않고, 따옴표 없는 값의 ` # 주석`은 제거한다. `.env`가 없으면 빈 값 `config.js` 생성.
- `.env.example` — 키/모델 예시. `config.js`, `.env`는 gitignore 대상.
- `PRD.md` — 명세. `image.png` — 기존 참고 이미지.

## 모듈 계약 요약 (전체는 PRD 5장)
- `validatePdfFile(file)` — 동기, 실패 시 throw(`NO_FILE`/`NOT_PDF`/`EMPTY_FILE`/`FILE_TOO_LARGE`).
- `extractPdfText(file, onProgress)` → `{fileName, pageCount, pages, text, charCount}`. 제한: 20MB, 100쪽, 공백 제외 50자 미만이면 `NO_TEXT`. pdf.js 로드/워커 로드 실패는 `PDFJS_NOT_LOADED`.
- `readEnvConfig()` → `{apiKey, model}`.
- `splitTextIntoChunks(text, maxChars=12000)` → `string[]`.
- `summarizeDocument(apiKey, model, text, {fileName, onProgress})` → `{oneLine, keyPoints, keywords, meta}`. 청크 1개면 1회 호출, N개면 순차 N+1회(map-reduce), 최대 8청크(초과 시 `truncated`).
- 모든 실패는 한국어 `message`와 `code`를 가진 `Error`.

## How to run
`week13/index_pdf.html`을 더블클릭. PDF 처리에 pdf.js CDN(jsdelivr)이 필요하므로 인터넷 연결이 있어야 한다.
키는 설정 버튼(⚙)에서 입력하거나, `.env`에 `OPENROUTER_API_KEY=`를 넣고 PowerShell에서 `week13\build_config.ps1`을 실행해 `config.js`를 만든다(키 반영 후 `.env` 값을 바꾸면 다시 실행).

## Notes
- 테스트(모두 통과): `ai.js` node 테스트 12개, pdf_extract 하네스 35개, UI 점검 155개, 추가 QA 시나리오(실제 파일 선택창·실제 드래그 이벤트, 긴 한글 PDF·100쪽 160k자 PDF의 추출→청크→mock AI, 공백만 있는 PDF, 오류→재시도→성공 반복, 오류 후 파일 교체, busy 중 입력 무시, HTML/이모지 파일명, 키보드 단독 조작, CDN 차단, 375/1280px 스크린샷).
- QA에서 고친 것: (1) AI 응답에 `{...}`가 섞인 설명/추론 문장이 앞뒤에 있으면 파싱 실패 → 균형 잡힌 `{}` 후보를 순서대로 시도(`ai.js`). (2) CDN 워커 스크립트만 막힌 경우 "PDF를 읽는 중 오류" 대신 라이브러리 로드 실패 안내(`pdf_extract.js`). (3) `.env.example`처럼 빈 값 줄이 루트 `.env`의 키/모델을 지우던 문제, 인라인 주석이 모델명에 섞이던 문제(`build_config.ps1`). (4) 내용이 짧아도 항상 세로 스크롤바가 생기던 여백 문제(`style.css`).
- 알려진 한계(수용): `config.js`가 없으면 콘솔에 `ERR_FILE_NOT_FOUND` 로드 실패 한 줄이 남는다. file://에서는 파일 존재 여부를 오류 없이 확인할 방법이 없고(`fetch`/XHR 불가), 추적되는 빈 `config.js`를 두면 키가 커밋될 위험이 있어 그대로 두었다. 처리되지 않은 JS 오류는 아니며 앱 동작에는 영향 없다. Edge에서는 CDN 스크립트에 대한 "Tracking Prevention" 경고가 보일 수 있다. 워커 스크립트 로드 실패 시 워커 쪽 uncaught 오류 1건이 콘솔에 남는다(오프라인/CDN 장애 때만). 저장소(localStorage)가 차단된 브라우저에서는 설정 모달 값이 유지되지 않는다(`.env`/`config.js` 값은 사용 가능). 설정 모달에서 Enter로 저장되지는 않는다.
