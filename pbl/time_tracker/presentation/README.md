<!-- Created: 2026-12-02 22:47:19 -->
# DAILY HTML 발표 패키지

[DAILY_PRESENTATION.zip](DAILY_PRESENTATION.zip)을 다른 PC에 옮겨 전체 압축을 풀고
`DAILY_PRESENTATION/index.html`을 Chrome·Edge에서 엽니다. Windows에서는
`START_PRESENTATION.bat`도 사용할 수 있습니다. 발표 장소에는 Node.js·Python·PowerPoint·API 키가 필요 없습니다.

## 포함 내용

- 12장 HTML 슬라이드: 문제·구현 구조·제품 화면·시연·시간 계산·동기화·검증·5주 계획·한계·질문.
- 키보드 이동, 전체 화면, 목차, 발표 메모, 타이머.
- 예시 앱: 직접 추가·수정·삭제 취소·검색·시간 통계를 실제 앱 코드로 조작.
- 모의 AI 응답과 동기화 설명 모형. 실제 AI·서버 연동으로 표시하지 않습니다.
- 발표용 `DAILY_SLIDES.pdf`, 결과보고서·운영계획서 PDF·Word, 별도 발표 메모.
- [약 6분 발표 원고](REHEARSAL.md), [예상 질문·답변](Q_AND_A.md), [발표 당일 점검표](PRESENTATION_CHECKLIST.md).
  ZIP에는 별도 설치 없이 읽는 TXT로 포함하고, 각 슬라이드의 메모에도 원고를 연결합니다.

시연은 `daily_presentation_demo_` 저장 키만 사용하고 실제 앱의 기록 키와 분리합니다.
초기화는 예시 키만 지우며 외부 API 요청은 차단합니다. 예시 데이터는 발표 PC의 날짜에 맞춰 구성합니다.

## 발표 조작

| 조작 | 기능 |
|---|---|
| ← / → / Space / PageUp / PageDown | 이전·다음 |
| Home / End | 처음·끝 |
| O | 목차 |
| N | 현재 슬라이드 발표 메모 |
| T | 타이머 시작·일시정지 |
| F 또는 브라우저 F11 | 전체 화면 |

시연 화면에 입력 중일 때는 슬라이드 이동 단축키를 중단합니다. 화면 밖 이전·다음 버튼을 사용하세요.
6번 슬라이드의 **시연 화면 크게 열기**로 별도 탭에서 조작할 수도 있습니다.
인터넷이 되면 마지막 슬라이드의 **실제 웹앱**을 열 수 있으며 현재 본인 ChatGPT 계정 로그인이 필요합니다.
실제 AI는 온라인 앱의 기기별 OpenRouter 키가 필요합니다.

## 제작·검증·배포

아래 명령은 개발 PC에서만 실행합니다.

```powershell
node pbl/time_tracker/presentation/build_pack.cjs
node pbl/time_tracker/presentation/check_pack.cjs
node pbl/time_tracker/prepare_site.cjs --presentation
```

패키징에는 개발 PC의 Python을 사용합니다. 브라우저 검증은 `DAILY_BROWSER` 환경 변수 또는 기본 Chrome을 사용합니다.
검증은 새 프로필·한글과 공백이 있는 추출 경로·네트워크 차단 상태에서 실행합니다.
슬라이드 맞춤, 이동·목차·메모, 모의 AI, 직접 입력·편집·삭제 취소, 예시 초기화의 키 분리를 확인하고
이미지와 PDF를 만든 뒤 ZIP을 다시 묶습니다. 발표 PDF는 같은 폴더에 보관합니다.

온라인 경로는 기존 비공개 사이트의 `/presentation/`이며, ZIP 다운로드도 같은 접근 범위를 유지합니다.
오프라인 ZIP은 로그인 없이 사용할 수 있습니다. `--presentation`을 생략한 앱 준비 작업은 기존 발표 파일을 재생성하지 않습니다.

[온라인 발표 열기](https://daily-time-tracker-vc.wry-note-9469.chatgpt.site/presentation/) ·
[온라인 ZIP 다운로드](https://daily-time-tracker-vc.wry-note-9469.chatgpt.site/presentation/DAILY_PRESENTATION.zip)

슬라이드의 자동 테스트 34개는 안정화 시점의 핵심 기능 검증 결과입니다. 발표 배포 경로와 ZIP 응답 검사는
서버 테스트에 1개를 별도로 추가했으며, 오프라인 발표 패키지는 `check_pack.cjs`로 검증합니다.
