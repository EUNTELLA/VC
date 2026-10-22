<!-- Created: 2026-10-22 11:58:16 -->
---
description: 선생님 모드 — 가져온 학생 기록을 학생별 성적표 한 장으로 보여주는 명단 탭을 만든다
argument-hint: [기본 정렬 기준: 정답률|점수|횟수|최근] (생략하면 정답률)
---

선생님 화면의 `#teacher-roster` 탭에 반 전체 학생의 성적을 한눈에 보는
표를 만든다.

인수: $ARGUMENTS

- 비어 있으면 기본 정렬은 `정답률`.
- `정답률`/`점수`/`횟수`/`최근` 중 하나면 그것을 기본 정렬로 쓴다
  (영어 `accuracy`/`points`/`games`/`recent`도 허용).
- 그 외 값이면 사용 가능한 값을 보여주고 아무것도 바꾸지 않고 종료한다.

## 사전 확인

- `#teacher-roster`가 없으면 `/teacher-setup`을,
  `LocalDataManager.getTeacherRecords`/`importTeacherRecords`가 없으면
  `/teacher-import`를 먼저 실행하라고 알리고 종료한다.

## 구현 내용

1. **집계** (`data-manager.js`)
   - `LocalDataManager.getStudentSummaries()`를 추가한다. 학생 기록을
     `name`으로 묶고 학생마다 기존 `aggregateStats(records)`를 재사용해
     계산한다(집계 로직을 새로 복제하지 않는다). 반환 항목:
     `name`, `totalGames`, `accuracy`(총 정답/총 문항, 0~1),
     `bestPointsByMode`, `categoryStats`, `lastPlayedAt`,
     `recentTrend`(최근 3판 평균 정답률 − 그 이전 전체 평균 정답률, 기록이
     4판 미만이면 `null`).
   - 반 평균용 `getClassSummary()`도 추가한다: 학생 수, 반 평균 정답률
     (학생별 정답률의 평균), 카테고리별 반 평균 정답률.
2. **명단 표** (`#teacher-roster`, `script.js`의
   `renderTeacherRoster()`)
   - 열: 순위, 이름, 플레이 횟수, 평균 정답률(%), 모드별 최고 점수
     (전체 도전/카테고리별/스피드 — 기록 없으면 `-`), 최근 추세(▲/▼/–와
     %p), 마지막 플레이 날짜.
   - 열 머리글을 누르면 그 열로 정렬하고, 다시 누르면 순서를 뒤집는다.
     기본 정렬은 인수로 정한 기준(내림차순).
   - 이름 검색 입력창으로 표를 필터링한다.
   - 반 평균 정답률보다 10%p 이상 낮은 학생은 행에 `.needs-attention`
     클래스로 표시하고, 표 위에 "관심 필요: N명"을 보여준다.
   - 학생 행을 누르면 그 학생의 카테고리별 정답률과 최근 기록 10건을
     펼쳐 보여준다(카테고리 이름은 `CATEGORY_LABELS`, 모드 이름은
     `GAME_MODE_LABELS` 사용, 알 수 없는 키는 원래 키를 그대로 표시).
   - 기록이 없으면 "가져온 학생 기록이 없습니다. '가져오기' 탭에서 학생
     파일을 추가하세요."를 보여준다.
3. 가져오기·삭제 후에도 명단이 바로 갱신되게 한다.

## 코딩 규칙

`/teacher-setup`의 코딩 규칙과 같다.

## 완료 조건 (검증)

1. `node --check`로 `script.js`·`data-manager.js` 통과.
2. Node + 가짜 `localStorage`로 학생 2명(각각 기록 여러 개)을 넣고
   `getStudentSummaries()`/`getClassSummary()`의 정답률·판 수·최고 점수를
   손으로 계산한 값과 비교해 일치함을 확인한다. `categoryBreakdown`이
   없는 레코드가 섞여도 에러가 없어야 한다.
3. 집계가 `aggregateStats()`를 재사용하고, `localStorage` 직접 접근이
   `data-manager.js` 밖에 생기지 않았다.
4. `week07/quiz_app/CLAUDE.md`에 "선생님 모드 3단계 — teacher-roster"
   항목을 추가했다.

하나라도 실패하면 고친 뒤 다시 확인하고, 고칠 수 없으면 실패 항목과
오류 내용을 보고하고 종료한다.

## 보고

표의 열 구성, 기본 정렬, "관심 필요" 기준, 검증 2번의 실제 결과, 완료
조건 결과를 보고한다.
