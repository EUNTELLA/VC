<!-- Created: 2026-12-03 14:08:06 -->
# PBL · DAILY

자연어로 하루를 기록하고 시간표·통계로 정리하는 AI 타임트래커 프로젝트입니다.

[앱 실행 및 사용법](time_tracker/README.md)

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
