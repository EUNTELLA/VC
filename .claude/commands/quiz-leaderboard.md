<!-- Created: 2026-10-22 11:39:26 -->
---
description: week07 퀴즈 순위 시스템(LocalDataManager 저장/순위표 메서드 + 순위표 렌더링)을 점검하거나 관리
argument-hint: [full|category|speed] (생략하면 전체 점검)
---

`week07/quiz_app`의 순위(리더보드) 시스템을 관리한다. 관련 코드:

- `data-manager.js`의 `LocalDataManager.recordGameResult` (자동 저장
  + 최근 `MAX_STORED_GAMES`=100판 유지), `getLeaderboard` (모드별
  점수 내림차순 정렬), `inferMode` (구버전 기록의 모드 추정).
- `script.js`의 `renderLeaderboard` (세 모드 구역에 순위표를 그리는
  쪽).

인수: $ARGUMENTS

## 인수가 비어 있으면: 전체 점검

1. `recordGameResult`가 저장할 때 `playedAt` 내림차순 정렬 후
   100개만 남기는 트림 로직이 실제로 **가장 오래된** 기록부터
   버리는지 확인한다(최신 기록이 잘리면 버그).
2. `inferMode()`가 구버전(`mode` 필드 없는) 기록을 올바르게
   분류하는지 확인한다. 특히 `total === 40`이면 전체 도전으로 보는
   기준이 지금도 유효한지 재확인한다 — 스피드 퀴즈가 4-5단계부터
   20문제로 바뀌었으므로, `mode` 필드 없이 `total === 20`인 기록은
   스피드 퀴즈 도입 이전에는 존재할 수 없었다는 전제가 맞는지
   점검한다.
3. `getLeaderboard(mode)`의 정렬 기준(`points` 내림차순)이 실제
   렌더링과 일치하는지, `points`가 없는 아주 오래된 기록이 0점으로
   취급돼 정렬 맨 아래로 가는지 확인한다.
4. `script.js`의 `renderLeaderboard`가 `category` 모드에서만
   `[카테고리명]` 라벨을 붙이는지, 기록이 없는 모드 구역에 "아직
   기록이 없습니다."가 제대로 뜨는지 확인한다.
5. 문제를 발견하면 구체적인 수정 제안을 보고하고, 사용자가 승인하면
   반영한다. 이 모드는 점검·제안만 하며 바로 코드를 고치지 않는다.

## 인수가 `full`/`category`/`speed` 중 하나면: 해당 모드만 재검증

1. `LocalDataManager.getLeaderboard($ARGUMENTS)`가 반환할 결과를
   `localStorage`의 `week07_quiz_rankings` 원본 데이터를 직접 읽어
   수동으로 재계산한 뒤 서로 비교한다.
2. 정렬 순서, 포함된 레코드 수, `category` 라벨이 모두 일치하는지
   확인하고 불일치가 있으면 원인과 수정안을 보고한다.

인수가 `full`/`category`/`speed`가 아닌 다른 값이면 사용 가능한 모드
목록(`full`/`category`/`speed`)을 보여주고 점검 없이 종료한다.
