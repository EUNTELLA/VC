<!-- Created: 2026-12-03 14:08:06 -->
# PBL · DAILY

자연어로 하루를 기록하고 시간표·통계로 정리하는 AI 타임트래커 프로젝트입니다.

[앱 실행 및 사용법](time_tracker/README.md)

## UI 미리보기

<p>
  <img src="time_tracker/docs/images/mobile-editor.png" alt="DAILY 모바일 기록 수정 화면" width="280">
  <img src="time_tracker/docs/images/mobile-stats.png" alt="DAILY 모바일 주간 통계 화면" width="280">
</p>

기존 모바일 실행 화면이며 현재 버전과 일부 구성이 다를 수 있습니다.

## 빠른 실행과 UI 안내

제출용 소스 ZIP을 모두 풀고 `DAILY/START_DEMO.html`을 열면 샘플 시연과 일반 앱을 선택할 수 있습니다.
소스 폴더에서는 `time_tracker/frontend/index.html`을 브라우저로 엽니다. 설치 없이 직접 기록할 수 있습니다.

하단 메뉴의 **홈 · 일정 · AI · 노트 · 통계 · 메뉴**로 이동하며, 오른쪽 아래 **+**에서 기록을 추가합니다.
상세한 화면 설명과 시연 순서는 [앱 실행 및 UI 사용법](time_tracker/README.md#빠른-시작--제출물-사용법)을 확인하세요.

## 폴더 구성

```text
pbl/
├─ README.md                 프로젝트 안내
└─ time_tracker/
   ├─ frontend/             브라우저 화면·기록·동기화·PWA
   ├─ backend/              Worker API와 D1 마이그레이션
   ├─ scripts/              사이트 빌드와 배포 준비
   └─ tests/                앱·동기화·PWA 자동 테스트
```

브라우저에서 실행되는 코드는 `frontend/`, 서버에서 실행되는 코드는 `backend/`에 있습니다.

## 실행과 검증

로컬 앱은 `time_tracker/frontend/index.html`을 브라우저에서 엽니다.
저장소 루트에서 다음 명령으로 자동 테스트를 실행합니다.

```powershell
node --test pbl/time_tracker/tests/script.test.cjs pbl/time_tracker/tests/sync.test.mjs pbl/time_tracker/tests/pwa.test.cjs
```

개인 API 키는 앱의 AI 설정에 저장합니다. 배포 환경의 공용 키는 서버 환경 변수에서 관리합니다.

## 로컬 제출 파일 보관

- `submission/final/`: 메일 제출용 최종 5개 파일
- `submission/DAILY_메일제출_5종.zip`: 최종 5종 압축본
- `submission/archive/`: 이전 제출 묶음
- `time_tracker/report/`, `time_tracker/presentation/`: 보고서·발표자료 원본

문서(PDF·HWP·Office 등), 제출 압축파일과 개발 대화 캡처는 로컬에 보관하고 Git에서 제외합니다.
README에서 사용하는 UI 사진은 `time_tracker/docs/images/`에 유지합니다.
