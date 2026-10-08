<!-- Created: 2026-10-08 12:04:26 -->
# week07/quiz_app — 상식 퀴즈 게임

## Purpose
4지선다 상식 퀴즈 게임. `../PRD.md`의 요구사항을 `../prompts.md`의
3단계 프롬프트로 나누어 구현. **3단계(전체) 구현 완료 + 결과 화면
확장(소요시간/등급/오답노트) 적용**.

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
      시각까지), 점수 구간별 등급 문구(90%+ 상식박사 🏆 / 70~89%
      상식인 👍 / 50~69% 노력이 필요해요 📚 / 0~49% 다시
      도전해보세요 💪), 오답노트(틀린 문제마다 문제/내 답(✗)/정답/
      해설 표시).

## Tech stack
순수 HTML/CSS/JS, 3개 파일로 분리(`index.html`/`style.css`/
`script.js`) — 프레임워크/빌드 단계 없음, `week06/web_version`의
to-do 앱과 동일한 패턴.

## Files
- `index.html` — 시작 화면 + 퀴즈 진행 화면 + 결과 화면(점수/카테고리별
  정답 수 + 이름 입력 + 순위표) 마크업.
- `style.css` — 화면별 스타일. 보기 버튼은 `.choice-btn`에
  `.correct`/`.incorrect` 클래스를 토글해 정/오답을 색으로 구분한다.
- `script.js` — `QUESTIONS` 데이터(40문제, 각 문제에 `explanation`
  필드 포함), 카테고리 선택 UI, 퀴즈 진행 로직, 그리고 결과 화면/순위
  기록 로직(`showResultScreen`/`renderLeaderboard`/`loadRankings`/
  `saveRankings`/`gradeMessage`/`formatElapsed`). 순위 기록은 PRD
  데이터 모델 `{id, name, score, total, playedAt}` 그대로 저장되며,
  플레이할 때마다 기존 기록 위에 누적된다(덮어쓰지 않음). 소요시간은
  `startBtn` 클릭 시점(`quizStartTime`)부터 마지막 문제의 "결과 보기"
  클릭 시점까지로 측정한다.

## Notes
- 문제 데이터는 모두 사전에 확인된 사실 기반으로 직접 작성했다
  (런타임에 AI가 생성하지 않음) — `../prompts.md` 1단계 프롬프트의
  "확실하지 않은 사실은 지어내지 말 것" 지침에 따른 것.
- 카테고리는 내부적으로 `history`/`science`/`geography`/`general`
  영문 키를 쓰고, 화면에는 `CATEGORY_LABELS`를 통해 한국어로 표시한다
  (week04/week06 to-do 앱과 동일한 패턴).
