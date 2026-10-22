<!-- Created: 2026-10-22 11:39:26 -->
---
description: week07 퀴즈 통계 시스템(LocalDataManager 통계 메서드 + 통계 대시보드)을 점검하거나 새 통계 항목을 추가
argument-hint: [추가하고 싶은 통계에 대한 설명] (생략하면 기존 구현 점검)
---

`week07/quiz_app`의 통계 기능을 관리한다. 관련 코드:

- `data-manager.js`의 `LocalDataManager.getStatsOverview` /
  `getPersonalStats` / `getRecentGames` / `aggregateStats`
  (집계 로직을 한곳에 모은 메서드).
- `script.js`의 `renderStatsDashboard` / `renderProfileStats` /
  `renderProfileCategoryList` (대시보드·프로필 화면에 집계 결과를
  그리는 쪽).

인수: $ARGUMENTS

## 인수가 비어 있으면: 점검 모드

1. `LocalDataManager.aggregateStats()`가 `score`/`total`/`points`/
   `mode`/`categoryBreakdown` 필드를 일관되게 다루는지, 특히
   `categoryBreakdown`이 없는 레코드(구버전 기록)에서도 에러 없이
   동작하는지 확인한다.
2. `script.js`의 통계 렌더링 함수들이 `LocalDataManager`의 반환값만
   사용하고 `localStorage`를 직접 건드리지 않는지 확인한다(저장 로직은
   `data-manager.js`에만 있어야 한다).
3. `getStatsOverview()`(전체 집계)와 `getPersonalStats(name)`(닉네임
   필터링 집계)가 같은 `aggregateStats()`를 재사용해 로직이 두 곳에
   중복되지 않는지 확인한다.
4. `GAME_MODE_LABELS`/`CATEGORY_LABELS`에 없는 키가 통계 결과에
   나타날 수 있는지(예: 알 수 없는 `mode` 값) 확인한다.
5. 문제를 발견하면 구체적인 수정 제안을 보고하고, 사용자가 승인하면
   반영한다. 이 모드는 점검·제안만 하며 바로 코드를 고치지 않는다.

## 인수가 있으면: 새 통계 항목 추가 요청

$ARGUMENTS를 새로 보여주고 싶은 통계에 대한 설명으로 받아들인다.

1. 그 통계가 이미 `aggregateStats()`가 반환하는 값
   (`totalGames`/`totalCorrect`/`totalQuestions`/`bestPointsByMode`/
   `categoryStats`)만으로 계산 가능한지, 아니면 `LocalDataManager`에
   새 필드·새 메서드가 필요한지 판단한다.
2. 새 메서드가 필요하면 `data-manager.js`에 추가하고, 기존 메서드
   스타일(순수 함수적, `_loadRankings()`로 원본을 읽어 계산)을
   따른다.
3. `script.js`의 `renderStatsDashboard`(전체) 또는
   `renderProfileStats`(개인) 중 어디에 표시할지 정하고 반영한다.
4. 반영 후 `week07/quiz_app/CLAUDE.md`의 4-6단계 항목에 한 줄
   추가한다.
