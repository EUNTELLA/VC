<!-- Created: 2026-10-22 11:58:16 -->
---
description: 선생님 모드 — 학생 기록 내보내기(학생용)와 여러 학생 파일 가져오기·병합(선생님용)을 만든다
argument-hint: (인수 없음)
---

학생들은 각자 다른 기기·브라우저에서 플레이하므로 기록이 각 기기의
`localStorage`에만 있다. 선생님이 여러 학생의 성적을 한곳에서 보려면
학생이 기록을 파일로 내보내고 선생님이 그 파일들을 가져와 합쳐야 한다.
이 명령은 그 양방향 흐름을 `week07/quiz_app`에 구현한다.

인수: $ARGUMENTS (이 명령은 인수를 쓰지 않는다. 값이 있으면 무시한다고
알리고 진행한다.)

## 사전 확인

- `index.html`에 `#teacher-screen`/`#teacher-import`가 없으면
  "`/teacher-setup`을 먼저 실행하세요."라고 알리고 아무것도 바꾸지 않고
  종료한다.

## 구현 내용

1. **학생용 내보내기** (프로필 화면)
   - `#profile-screen`에 "📤 내 기록 내보내기" 버튼을 추가한다.
   - 누르면 현재 닉네임의 기록만(`week07_quiz_rankings`에서 `name`이
     닉네임과 같은 것) 아래 형식의 JSON 파일로 내려받는다. 닉네임이
     비어 있으면 "먼저 닉네임을 저장하세요."를 보여주고 내보내지 않는다.
     ```json
     {
       "format": "week07-quiz-export",
       "version": 1,
       "student": "<닉네임>",
       "exportedAt": 1761100000000,
       "records": [ /* recordGameResult()가 저장한 레코드 그대로 */ ]
     }
     ```
   - 파일 이름: `quiz-<닉네임>-YYYYMMDD.json`. 내려받기는 `Blob` +
     임시 `<a download>`로 처리한다.
   - 기록을 고르는 로직은 `LocalDataManager.exportStudentRecords(name)`로
     `data-manager.js`에 둔다.
2. **선생님용 가져오기** (`#teacher-import` 탭)
   - `<input type="file" accept=".json" multiple>`로 여러 파일을 한 번에
     고른다. 드래그 앤 드롭도 지원한다.
   - 파일마다 검증한다: JSON 파싱 가능, `format === "week07-quiz-export"`,
     `version === 1`, `records`가 배열, 각 레코드에 `id`/`name`/`score`/
     `total`/`playedAt`이 있고 `score`·`total`이 0 이상 정수이며
     `score <= total`.
   - 통과한 레코드는 `LocalDataManager.importTeacherRecords(records)`로
     병합한다. 같은 `id`는 한 번만 저장하고(같은 파일을 두 번 가져와도
     중복되지 않게), `playedAt` 내림차순으로 정렬해 저장한다. 레코드의
     `name`을 학생 이름으로 쓰되 파일의 `student`와 다르면 그 레코드는
     건너뛰고 경고에 적는다.
   - 결과를 파일별로 표시한다: 파일 이름, 학생 이름, 새로 추가된 기록 수,
     중복으로 건너뛴 수, 오류(검증 실패 사유).
   - "학생 기록 전체 삭제" 버튼: `confirm()`으로 한 번 더 묻고
     `clearTeacherRecords()`를 호출한다.
   - 가져오기 후 선생님 화면 상단 요약(학생 수/기록 수/마지막 가져오기
     시각)을 갱신한다. 마지막 가져오기 시각도 `LocalDataManager`로 저장한다.
3. 오래된 기록(`mode` 없음)은 `LocalDataManager.inferMode()`로 처리하고,
   `categoryBreakdown`이 없는 레코드도 오류 없이 가져온다.

## 코딩 규칙

`/teacher-setup`의 코딩 규칙과 같다(영어 코드·한국어 UI, `Created:`
주석, 최소 주석, `localStorage`는 `data-manager.js`에서만).

## 완료 조건 (검증)

1. `node --check`로 `script.js`·`data-manager.js` 통과.
2. Node로 `data-manager.js`를 가짜 `localStorage`(간단한 Map 래퍼)와 함께
   불러와 다음을 실제로 확인한다:
   - 학생 A 기록 2개, 학생 B 기록 1개를 가져오면 3개가 저장된다.
   - 같은 파일 내용을 다시 가져오면 여전히 3개다.
   - `score > total`인 레코드, `format`이 다른 파일은 거부된다.
3. 새로 참조하는 id가 모두 `index.html`에 있고, `localStorage` 직접
   접근이 `data-manager.js` 밖에 생기지 않았다.
4. `week07/quiz_app/CLAUDE.md`에 "선생님 모드 2단계 — teacher-import"
   항목과 내보내기 파일 형식을 기록했다.

하나라도 실패하면 고친 뒤 다시 확인하고, 고칠 수 없으면 실패 항목과
오류 내용을 보고하고 종료한다.

## 보고

내보내기 파일 형식, 추가한 메서드, 검증 2번의 실제 실행 결과, 완료 조건
결과를 보고한다.
