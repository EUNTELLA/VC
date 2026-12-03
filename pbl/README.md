<!-- Created: 2026-12-03 14:08:06 -->
# PBL · DAILY

자연어로 하루를 기록하고 시간표·통계로 정리하는 AI 타임트래커 프로젝트입니다.

| 목적 | 위치 |
|---|---|
| 앱 실행·사용법 | [앱 안내](time_tracker/README.md) |
| 제출 요구사항·준비 현황 | [제출 현황](submit.md) |
| 제출 문서·PDF | [문서 목록](time_tracker/report/README.md) |
| 발표 원고 | [REHEARSAL.md](time_tracker/presentation/REHEARSAL.md) |
| 예상 질문 | [Q_AND_A.md](time_tracker/presentation/Q_AND_A.md) |
| 슬라이드 제작 프롬프트 | [SLIDE_PROMPT.md](time_tracker/presentation/SLIDE_PROMPT.md) |

## 폴더 구성

```text
pbl/
├─ README.md                 프로젝트 안내
├─ submit.md                 제출 요구사항·준비 현황
└─ time_tracker/
   ├─ index.html             로컬 앱 시작점
   ├─ Open_App.bat           Windows 실행기
   ├─ script.js, style.css    앱 화면·기능
   ├─ sync.js, worker.mjs     동기화·서버
   ├─ tests/                 앱·동기화·PWA 자동 테스트
   ├─ report/                PRD·개발 프롬프트·보고서 원문과 제출 PDF
   ├─ presentation/          발표 원고·예상 질문·슬라이드 제작 프롬프트
   └─ evidence/              브라우저 검증 결과·화면 증거
```

앱 실행 파일과 배포·환경 설정 도구는 `time_tracker/`에 유지합니다.
문서 원문과 PDF는 `report/`에서 함께 관리합니다.
배포 준비와 PDF 생성 명령은 각 README를 참고하세요.

## 실행과 검증

로컬 앱은 `time_tracker/Open_App.bat` 또는 `time_tracker/index.html`을 엽니다.
저장소 루트에서 다음 명령으로 자동 테스트를 실행합니다.

```powershell
node --test pbl/time_tracker/tests/script.test.cjs pbl/time_tracker/tests/sync.test.mjs pbl/time_tracker/tests/pwa.test.cjs
```

`.env`와 개인 API 키가 들어 있는 `config.js`는 Git에 포함하지 않습니다.
