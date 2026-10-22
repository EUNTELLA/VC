<!-- Created: 2026-10-22 11:58:16 -->
---
description: week07 퀴즈에 선생님 모드의 뼈대(진입 버튼·PIN 확인·선생님 화면·학생 기록 저장소)를 만든다
argument-hint: [PIN 4자리] (생략하면 0000)
---

`week07/quiz_app`에 "선생님 모드"의 기반을 만든다. 이후
`/teacher-import`·`/teacher-roster`·`/teacher-compare`·`/teacher-report`가
모두 이 명령이 만든 화면과 저장소 위에 기능을 얹으므로, 선생님 모드
명령 중 가장 먼저 실행해야 한다.

인수: $ARGUMENTS

- 비어 있으면 PIN은 `0000`.
- 숫자 4자리면 그 값을 PIN으로 쓴다.
- 그 외 값이면 사용법(`/teacher-setup`, `/teacher-setup 1234`)을 보여주고
  아무것도 바꾸지 않고 종료한다.

## 사전 확인

- `index.html`에 이미 `#teacher-screen`이 있으면 새로 만들지 않고, 아래
  "완료 조건" 중 빠진 항목만 보완한 뒤 무엇을 보완했는지 보고한다.
- `week07/quiz_app/CLAUDE.md`와 `data-manager.js`를 먼저 읽고, 저장은
  `LocalDataManager`를 통해서만 한다는 규칙을 지킨다.

## 구현 내용

1. **저장소** (`data-manager.js`)
   - 학생 기록 전용 키 `week07_quiz_teacher_records`를 추가한다. 이
     기기에서 직접 플레이한 기록(`week07_quiz_rankings`)과 섞지 않는다 —
     학생마다 다른 기기에서 플레이하므로 선생님은 가져온 기록을 따로
     모아 봐야 한다.
   - `LocalDataManager`에 `getTeacherRecords()`/`saveTeacherRecords(records)`
     /`clearTeacherRecords()`를 추가한다. 기존 `_loadRankings()`처럼 파싱
     실패 시 빈 배열을 돌려준다. `MAX_STORED_GAMES` 제한은 적용하지
     않는다(반 전체 기록이 100판을 넘을 수 있음).
   - PIN은 `week07_quiz_teacher_pin` 키에 저장하고
     `getTeacherPin()`(없으면 기본값)/`checkTeacherPin(pin)`을 추가한다.
2. **진입** (`index.html`, `script.js`)
   - `.app-header`에 `👩‍🏫 선생님` 버튼(`#teacher-btn`)을 기존 통계/프로필
     버튼 옆에 추가한다.
   - 누르면 PIN 입력 창(`#teacher-pin-screen` 또는 같은 화면 안의 입력
     폼)을 보여주고, 맞으면 `#teacher-screen`을 연다. 틀리면 "PIN이
     올바르지 않습니다."를 보여준다.
   - 스피드 퀴즈 도중에 열면 통계/프로필 버튼과 똑같이
     `pauseSpeedTimerIfNeeded()`/`resumeSpeedTimerIfNeeded()`로 타이머를
     멈추고 이어간다. `currentVisibleScreen()`에도 새 화면을 등록한다.
3. **선생님 화면** (`#teacher-screen`)
   - 상단 요약: 가져온 학생 수, 총 기록 수, 마지막 가져오기 시각.
   - 탭 4개(`data-teacher-tab="import"|"roster"|"compare"|"report"`)와
     각 탭의 빈 영역(`#teacher-import`/`#teacher-roster`/
     `#teacher-compare`/`#teacher-report`). 아직 구현되지 않은 탭에는
     "준비 중입니다."를 보여준다.
   - "닫기" 버튼으로 이전 화면으로 돌아간다.
4. 스타일은 `style.css`의 기존 `.screen`/`.header-btn`/카드 스타일을
   재사용하고, 모바일 375px 폭에서도 탭이 한 줄 또는 두 줄로 깨지지
   않게 한다.

PIN은 학생이 실수로 선생님 화면을 여는 것을 막는 용도일 뿐 보안 장치가
아니다(브라우저에 평문 저장). 이 한계를 CLAUDE.md에 적는다.

## 코딩 규칙

- 코드·주석은 영어, 화면 문구는 한국어(`CATEGORY_LABELS` 패턴).
- 새 파일을 만들면 첫 줄에 실제 현재 시각으로 `Created:` 주석을 넣는다.
- 주석은 이유가 분명하지 않은 부분에만 짧게 단다.

## 완료 조건 (검증)

1. `node --check week07/quiz_app/script.js`, `node --check
   week07/quiz_app/data-manager.js` 통과.
2. `index.html`에 `#teacher-btn`, `#teacher-screen`, 탭 4개와 영역 4개가
   있고, `script.js`가 참조하는 새 id가 모두 `index.html`에 존재한다.
3. `script.js`·`index.html`에 `localStorage` 직접 접근이 새로 생기지
   않았다(`data-manager.js`에만 있음).
4. `week07/quiz_app/CLAUDE.md`의 Progress에 "선생님 모드 1단계 —
   teacher-setup" 항목, Files 설명, PIN 한계를 반영했다.

하나라도 실패하면 고친 뒤 다시 확인하고, 고칠 수 없으면 실패 항목과
오류 내용을 보고하고 종료한다.

## 보고

추가·수정한 파일과 id/메서드 목록, 설정된 PIN(기본값 여부), 완료 조건
4개 결과를 보고한다.
