<!-- Created: 2026-10-08 12:04:26 -->
# week07/quiz_app — 상식 퀴즈 게임

## Purpose
4지선다 상식 퀴즈 게임. `../PRD.md`의 요구사항을 `../prompts.md`의
3단계 프롬프트로 나누어 구현. **PRD 3단계(전체) + 결과 화면 확장 +
게임 확장(4-1~4-6단계: 난이도/힌트, ScoreManager 점수 시스템, 3가지
게임모드, 모드별 결과·순위표, Step 4 프롬프트 세부 규칙 보정,
data-manager.js 분리 + 자동 저장 + 통계 대시보드/프로필 편집) 구현
완료**.

## Progress (../prompts.md 기준)
- [x] 1단계 — 문제 데이터(카테고리당 10개, 총 40개) + 시작 화면
      레이아웃(카테고리 선택 UI).
- [x] 2단계 — 퀴즈 진행 화면: 선택한 카테고리(또는 전체)의 문제를
      한 문제씩 출제, 진행 상황 표시(`문제 N / 전체`), 보기 클릭 시
      즉시 정/오답 피드백(정답 초록/오답 빨강, 오답 시 정답도 같이
      표시), "다음 문제" 버튼으로 진행.
- [x] 3단계 — 결과 화면(총점 + 카테고리별 정답 수), 이름 입력 후
      `localStorage`(`week07_quiz_rankings`)에 순위 기록 저장, 점수
      높은 순 순위표 표시, "다시 플레이"로 시작 화면 복귀.
- [x] 결과 화면 확장(PRD/prompts.md 범위 밖, 추가 요청으로 구현) —
      소요시간(`N분 M초`, 첫 문제 출제 시각부터 "결과 보기" 클릭
      시각까지), 점수 구간별 등급 문구(초기 버전: 90%+ 상식박사 🏆 /
      70~89% 상식인 👍 / 50~69% 노력이 필요해요 📚 / 0~49% 다시
      도전해보세요 💪 — 4-5단계에서 Step 4 프롬프트 지정 문구로 교체됨,
      아래 참고), 오답노트(틀린 문제마다 문제/내 답(✗)/정답/해설 표시).
- [x] 4-1단계 — 게임 확장(점수 시스템 + 5가지 게임 모드)의 사전
      작업으로 `QUESTIONS` 40문제 각각에 `difficulty`
      (`easy`/`medium`/`hard`, 카테고리당 4/4/2 비율)와 `hint`(정답을
      직접 말하지 않고 생각의 방향만 좁혀주는 한 줄 힌트) 필드 추가.
      기존 필드(`id`/`category`/`question`/`choices`/`answerIndex`/
      `explanation`)는 값·이름 모두 변경하지 않음.
- [x] 4-2단계 — `difficulty`/`hint`를 퀴즈 화면과 점수 시스템에 연동.
      - 퀴즈 화면에 난이도 배지(쉬움/보통/어려움, 색상 구분)와 실시간
        점수·연속 정답 표시(`#quiz-live-score`)를 추가.
      - "힌트 보기" 버튼(`#hint-btn`)을 누르면 `q.hint`를 1회만
        표시(`hintUsed`로 추적, 재클릭 불가). 정답을 직접 알려주지
        않고 생각의 방향만 좁혀주는 한 줄 힌트.
      - 결과 화면에 `게임 점수: N점`(`#result-points`)을 기존
        "총점: n/m(%)" 위에 추가 표시. 순위 기록에 `points` 필드를
        추가해 저장하고, 리더보드는 `points` 기준 내림차순 정렬
        (4-2단계 이전에 저장된 `points` 없는 레코드는 0점으로 취급해
        하위로 정렬됨 — 하위 호환 처리).
- [x] 4-2단계 보강 — 점수 계산 로직을 `ScoreManager` 객체 하나로
      통합(`SCORE_RULES` 상수 + `ScoreManager.recordAnswer()`). 퀴즈
      로직(`choicesEl` 클릭 핸들러 등)은 더 이상 점수 공식을 직접
      계산하지 않고 `ScoreManager.recordAnswer({isCorrect, difficulty,
      elapsedSeconds, hintUsed})` 호출 결과(`basePoints`/`timeBonus`/
      `noHintBonus`/`comboBonus`/`pointsEarned`)만 사용한다. 최종
      점수 공식:
      - 기본점수 = 10점 × 난이도 배수(`easy` 1배 / `medium` 1.5배 /
        `hard` 2배).
      - 시간 보너스 = 문제 화면이 뜬 시점부터 10초 미만에 답하면 +3,
        10초 이상이거나 오답이면 0.
      - 노힌트 보너스 = 힌트 미사용 시 +2, 사용 시 0.
      - 콤보 보너스 = 연속 정답 횟수가 **정확히** 3/5/10에 도달한
        그 문항에서만 1회 지급(각각 +2/+5/+10), 그 외 문항은 +0.
        오답 시 연속 기록은 0으로 초기화된다.
      - 오답은 항상 0점(위 보너스 전부 미지급).
      - 매 문제 피드백에 점수 내역을 분해해서 보여줌(예: "+17점
        (기본 10 · 시간 +3 · 노힌트 +2 · 콤보 +2)").
- [x] 4-3단계 — 같은 40문제를 3가지 게임모드로 플레이.
      - 시작 화면에 모드 선택 카드 3개(`#mode-grid`,
        `data-mode="full"|"category"|"speed"`) 추가. 카테고리 그리드는
        "카테고리별" 모드를 고를 때만 표시되고, 그 전까지 `전체(all)`
        옵션 카드는 제거됨(전체 플레이는 이제 "전체 도전" 모드 자체).
      - **전체 도전**: 40문제 전체, 제한시간 없음.
      - **카테고리별**: 카테고리 1개(10문제), 제한시간 없음(기존
        동작과 동일).
      - **스피드 퀴즈**(최초 구현, 4-5단계에서 문항 수/제한시간
        보정됨 — 아래 4-5단계 참고): 문항마다 제한시간 안에 답해야
        하며, 시간이 다 되면 `handleTimeout()`이 자동으로 오답
        처리(점수 0, 연속 기록 초기화)하고 정답을 보여준 뒤 다음
        문제로 넘어갈 수 있게 한다. 오답노트에는 "시간 초과(미응답)"로
        표시.
      - 남은 시간은 `#quiz-timer`에 매초 갱신 표시(스피드 모드가
        아닐 때는 숨김).
- [x] 4-5단계 — `../prompts.md`의 "Step 4" 프롬프트(점수 시스템
      고도화 + 게임 모드 3종 확장판)를 보고 4-3/4-4단계에서 어긋나던
      세부 규칙을 보정.
      - **전체 도전**과 **스피드 퀴즈**는 매판 `shuffledCopy()`
        (Fisher–Yates)로 `QUESTIONS`를 섞어 무작위 순서로 출제한다
        (기존에는 고정 순서인 `QUESTIONS` 배열을 그대로 썼음).
      - 스피드 퀴즈는 전체 40문제가 아니라 무작위 20문제만
        (`SPEED_MODE_QUESTION_COUNT`), 문제당 제한시간은 10초가 아니라
        15초(`SPEED_MODE_SECONDS`)로 분리했다. 기존에는
        `SPEED_MODE_SECONDS`가 `SCORE_RULES.TIME_BONUS_WINDOW_SECONDS`
        (10초, "빨리 답하면 +3점" 기준)를 그대로 재사용해 두 의미가
        합쳐져 있었다 — 이제 둘은 독립적인 상수다.
      - 스피드 퀴즈 카운트다운이 5초 이하로 내려가면 `#quiz-timer`에
        `.warning` 클래스를 붙여 빨간색으로 강조한다.
      - 연속 정답이 3회 이상이면 상단에 `🔥 N연속` 콤보 표시
        (`#combo-indicator`)를 띄운다. 점수/연속 표시 갱신은
        `updateScoreHeader()` 한 곳으로 모았다.
      - 스피드 퀴즈 시간 초과 시 피드백에 정답뿐 아니라 해설(`
        q.explanation`)도 함께 보여준다.
      - 결과 화면에 요약 줄(`#result-summary`)을 추가:
        최고 콤보(`maxStreakThisGame`), 시간 보너스 합계
        (정답 기록의 `timeBonus` 합), 힌트 사용 횟수.
      - 등급 문구를 정답률 기준 그대로 유지하되 Step 4 프롬프트가
        지정한 문구로 교체: 90%+ "상식왕", 70%+ "우수", 50%+ "보통",
        미만 "분발"(이모지는 유지).
      - 모드 선택 카드 3개를 세로 목록이 아니라 가로 한 줄
        (`.mode-grid { flex-direction: row; flex-wrap: wrap }`)로
        배치. 모바일 375px 폭에서도 카드 3개가 한 줄에 들어가도록
        카드 폭/글자 크기를 줄였다(설명 문구는 필요시 줄바꿈).
- [x] 4-4단계 — 결과 화면과 순위 기록에 게임모드 반영.
      - 결과 화면에 `모드: 전체 도전` / `모드: 카테고리별 (한국사)` /
        `모드: 스피드 퀴즈`(`#result-mode`) 표시.
      - 순위 기록에 `mode`(`full`/`category`/`speed`)와 카테고리별
        모드일 때의 `category` 필드를 추가 저장.
      - 모드마다 문제 수·제한시간이 달라 점수를 직접 비교할 수
        없으므로, 순위표를 모드별로 3개 구역(`#leaderboard-full`/
        `#leaderboard-category`/`#leaderboard-speed`)으로 분리하고 각각
        `points` 내림차순으로 정렬. 카테고리별 구역은 기록 앞에
        `[카테고리명]`을 붙여 표시. 기록이 없는 구역은 "아직 기록이
        없습니다."를 표시.
      - 4-3단계(게임모드 도입) 이전에 저장된 `mode` 없는 레코드는
        `inferMode()`로 추정(`total === 40`이면 전체 도전, 아니면
        카테고리별로 간주 — 스피드 퀴즈는 그 이전에 존재하지 않았으므로
        안전한 추정).
- [x] 4-6단계 — 저장/통계 로직을 `data-manager.js`의
      `LocalDataManager` 객체로 분리하고, 통계 대시보드·프로필 편집
      화면을 추가.
      - **자동 저장**: 게임이 끝나면(결과 화면 진입 시) 더 이상 이름을
        입력받지 않고 바로 `LocalDataManager.recordGameResult()`로
        저장한다. 저장되는 이름은 프로필에 저장된 닉네임(없으면
        "익명"). 결과 화면에는 "OO 님으로 자동 저장되었습니다"
        안내(`#save-notice`)와 순위표가 바로 함께 뜬다(예전처럼
        "이름 입력 → 기록 저장" 버튼을 누르는 단계 없음).
      - `LocalDataManager`(`data-manager.js`)가 `localStorage` 2개
        키를 전담: `week07_quiz_rankings`(게임 결과, 최근
        `MAX_STORED_GAMES`=100판만 유지 — 저장할 때마다
        `playedAt` 내림차순 정렬 후 오래된 것부터 버림)와
        `week07_quiz_profile`(닉네임). `script.js`는 이 두 키를
        직접 건드리지 않고 `LocalDataManager`의 메서드만 호출한다:
        `recordGameResult`/`getLeaderboard`/`getRecentGames`/
        `getStatsOverview`/`getPersonalStats`/`getProfile`/
        `saveProfile`/`inferMode`.
      - 저장되는 기록에 `categoryBreakdown`(그 판의 카테고리별
        정답/전체 문항 수, `computeCategoryBreakdown()`으로 계산)을
        추가해, "전체 도전"/"스피드 퀴즈"처럼 여러 카테고리가 섞인
        판도 통계 대시보드의 카테고리별 정답률 집계에 반영되게 했다.
      - 모든 화면 상단에 고정 헤더(`.app-header`)를 추가해 "📊 통계"
        (`#stats-btn`)/"👤 프로필"(`#profile-btn`) 버튼을 어느
        화면에서든(퀴즈 진행 중에도) 누를 수 있게 했다. 스피드 퀴즈
        도중 열었다면 `pauseSpeedTimerIfNeeded()`가 카운트다운을
        멈추고, "닫기"로 돌아오면 `resumeSpeedTimerIfNeeded()`가
        남은 시간 그대로 이어서 진행한다(`startSpeedCountdown()`를
        양쪽에서 재사용).
      - **통계 대시보드**(`#stats-screen`): 전체 요약(총 플레이
        횟수·전체 평균 정답률·모드별 최고 점수), 카테고리별 정답률,
        최근 플레이 기록 10건.
      - **프로필 편집**(`#profile-screen`): 닉네임 입력/저장(저장하면
        다음 게임부터 자동 저장에 쓰임) + 그 닉네임 소속 기록만
        필터링한 개인 전적(플레이 횟수·평균 정답률·카테고리별
        정답률). 닉네임으로만 식별하므로 동일한 닉네임을 쓰는 다른
        플레이가 섞여 집계될 수 있다는 한계가 있음(로그인 시스템
        없음).
- [x] Step 5 — `../../week08/상식퀴즈게임_클로드코드_5단계_데이터관리_프롬프트.md`
      기준 데이터 관리 고도화. 4-6단계를 대체·확장한다.
      - `LocalDataManager`를 객체에서 **클래스**로 바꾸고 전역
        인스턴스 `dataManager`로만 접근한다. `script.js`에는
        `localStorage` 직접 호출이 없다.
      - 저장 키: `quizMaster.history`(상세 게임 기록 최근 100판,
        오래된 순), `quizMaster.profile`(이름·아바타·누적 점수·XP·
        가입일), 순위표는 **기존 키 `week07_quiz_rankings`를 그대로
        유지**한다(프롬프트는 `quizMaster.rankings`라고 적었지만, 이미
        저장된 학생 기록과 선생님 모드 내보내기가 이 키를 쓴다).
      - 하위 호환: history가 비어 있으면 통계는 rankings로 집계한다.
        그때 없는 항목은 0으로 표시하고 안내 문구를 띄운다. 첫 새
        게임을 저장할 때 기존 rankings를 history 앞에 채워 넣어
        통계가 이어지게 한다. 첫 실행 시 프로필은 옛
        `week07_quiz_profile` 닉네임과 rankings 점수 합계로 만든다.
      - 손상된 JSON은 기본값으로 덮어써 복구한다.
        `QuotaExceededError`가 나면 history를 오래된 것부터 지우고
        재시도한다(rankings는 지우지 않음).
      - XP = 누적 총점 ÷ 10(버림), 레벨 = XP ÷ 100(버림) + 1.
        누적 총점은 프로필의 `lifetimePoints`에 쌓는다. 그래서
        100판 제한으로 history가 잘려도 레벨이 내려가지 않는다.
      - 상단 내비게이션(퀴즈 마스터 / 순위표·통계·프로필·선생님)과
        모달을 추가했다. 기존 overlay 화면은 모두 모달로 바뀌었다.
        모달은 X·바깥 클릭·Esc로 닫힌다. 스피드 퀴즈 도중 열면
        타이머가 멈추고, 모달끼리 전환할 때도 멈춘 상태를 유지한다.
      - 순위표: 필터 [모드][기간: 전체/주간(최근 7일)/일일(오늘)]
        [카테고리], 상위 10개, 🥇🥈🥉, 개인 최고 기록. 프롬프트의
        필터 2개에 **모드 필터를 더했다**. 모드마다 문제 수가 달라
        점수를 비교할 수 없다는 4-4단계 결정을 유지하기 위해서다.
        카테고리 필터는 카테고리별 모드에서만 켜진다.
      - 결과 화면: 점수/정답 개수/정답률 카드 3개, "한국사 9/10"
        목록, [다시 시작][결과 공유(클립보드)][순위 확인]. 정답률
        90% 이상이거나 10연속 정답이면 "업적 달성!" 토스트를 띄운다.
        예전의 결과 화면 인라인 순위표는 순위표 모달로 옮겼다.
      - 프로필: 이름(기본 "Player", 최대 10자), 이모지 아바타 10종
        (5×2), 요약 통계, [저장][데이터 백업(JSON 다운로드)]
        [데이터 복원][초기화(confirm)]. 초기화는 선생님 모드 데이터를
        지우지 않는다.
      - 데모용 샘플 데이터: 프로필 모달 "샘플 데이터 불러오기"
        (`sample-data.js`의 `createSampleBackup()`). 실제 `QUESTIONS`와
        `ScoreManager` 규칙으로 15판을 시뮬레이션한다(시드 고정이라
        매번 같은 결과, 뒤로 갈수록 정답률 상승, 일부는 다른 플레이어).
        날짜는 **불러오는 날 기준 최근 14일**로 찍어 주간/일일 필터가
        항상 채워진다. 백업 형식으로 만들어 `restoreBackup()`으로
        넣으므로 기존 기록을 대체한다(confirm으로 확인).

## Tech stack
순수 HTML/CSS/JS, 4개 파일로 분리(`index.html`/`style.css`/
`data-manager.js`/`script.js`) — 프레임워크/빌드 단계 없음,
`week06/web_version`의 to-do 앱과 동일한 패턴.

## Files
- `index.html` — 상단 고정 헤더(통계/프로필 버튼) + 시작 화면(게임모드
  3종 + 카테고리 그리드) + 퀴즈 진행 화면(난이도 배지/실시간 점수·
  연속 정답·콤보 표시/타이머/힌트 버튼) + 결과 화면(모드/점수/총점/
  카테고리별 정답 수/자동 저장 안내 + 모드별 순위표 3구역) + 통계
  대시보드 화면 + 프로필 편집 화면 마크업. `data-manager.js`를
  `script.js`보다 먼저 로드한다(의존 관계).
- `style.css` — 화면별 스타일. 보기 버튼은 `.choice-btn`에
  `.correct`/`.incorrect` 클래스를 토글해 정/오답을 색으로 구분한다.
  난이도 배지는 `.difficulty-easy`/`.difficulty-medium`/
  `.difficulty-hard`로 색 구분.
- `data-manager.js` — `LocalDataManager` 클래스와 전역 인스턴스
  `dataManager`. `localStorage` 읽기·쓰기를 전담한다:
  `saveGameResult`/`getStatistics`/`getLeaderboard(period, {mode,
  category})`/`getPersonalBest`/`getProfile`/`saveProfile`/
  `getLevelInfo`/`createBackup`/`restoreBackup`/`clearAllData`, 그리고
  선생님 모드용 `getTeacher*`/`saveTeacherRecords` 등. `script.js`와
  앞으로 추가될 화면은 이 인스턴스를 통해서만 저장 데이터에
  접근해야 한다.
- `script.js` — `QUESTIONS` 데이터(40문제, `difficulty`/`hint` 포함),
  게임모드·카테고리 선택 UI, 퀴즈 진행 로직(힌트, 스피드 모드 타이머
  일시정지/재개), 점수 계산을 전담하는 `ScoreManager`/`SCORE_RULES`,
  결과 화면 로직(`showResultScreen`/`computeCategoryBreakdown`/
  `renderLeaderboard`/`gradeMessage`/`formatElapsed`), 그리고 통계·
  프로필 화면 로직(`renderStatsDashboard`/`renderProfileScreen`/
  `renderProfileStats`)과 헤더 내비게이션(`currentVisibleScreen`/
  `pauseSpeedTimerIfNeeded`/`resumeSpeedTimerIfNeeded`). 소요시간은
  `startBtn` 클릭 시점(`quizStartTime`)부터 마지막 문제의 "결과 보기"
  클릭 시점까지로 측정한다.

## Notes
- 문제 데이터는 모두 사전에 확인된 사실 기반으로 직접 작성했다
  (런타임에 AI가 생성하지 않음) — `../prompts.md` 1단계 프롬프트의
  "확실하지 않은 사실은 지어내지 말 것" 지침에 따른 것.
- 카테고리는 내부적으로 `history`/`science`/`geography`/`general`
  영문 키를 쓰고, 화면에는 `CATEGORY_LABELS`를 통해 한국어로 표시한다
  (week04/week06 to-do 앱과 동일한 패턴).
- 루트 `../../claude.md`의 "퀴즈문제 교차 검증 가이드라인"에 따라
  40문제를 전수 점검함. `geography-2`는 원래 "세계에서 가장 긴 강"
  (나일강 vs 아마존강, 측정 방식에 따라 결론이 갈리는 논란거리)이었으나
  정답이 하나로 명확한 "세계에서 영토 면적이 가장 작은 나라"(바티칸
  시국)로 교체했다. 나머지 문제는 이미 조건이 명시되어 있어
  (예: "평년 기준", "하계 올림픽", "골키퍼 포함" 등) 가이드라인을
  통과한다.
- `.claude/commands/quiz-validate.md`(커스텀 슬래시 명령어)로 40문제를
  재점검함. `geography-3` "세계에서 가장 높은 산은?"은 최상급 표현의
  측정 기준이 암묵적이었음(해저부터 재면 결론이 달라질 수 있는
  마우나케아 논란과 유사한 유형) → "해발 고도 기준으로 세계에서
  가장 높은 산은?"으로 조건을 명시했다(`choices`/`answerIndex`/
  `difficulty`/`hint`는 변경하지 않음). `history-5`(삼국 통일을
  완성한 왕 = 문무왕)는 일부 역사학적 논쟁 여지가 있으나 한국 교과서
  주류 서술 기준으로 명확하여 가이드라인 4번("논란 있는 내용은 주류
  학설 기준")을 통과, 수정하지 않음.
