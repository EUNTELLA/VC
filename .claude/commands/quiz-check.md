<!-- Created: 2026-10-22 11:39:26 -->
---
description: week07 퀴즈 문제의 표시된 정답(answerIndex)이 실제 사실과 맞는지 검증
argument-hint: [category] (생략하면 40문제 전체 검증)
---

`week07/quiz_app/script.js`의 `QUESTIONS` 배열에서 각 문제의
`choices[answerIndex]`가 실제로 사실에 부합하는 정답인지 검증한다.

`/quiz-validate`가 문제의 *서술 방식*이 루트 `CLAUDE.md`의 교차 검증
가이드라인(정답 유일성/최상급 기준/시간·범위/교차검증)을 지키는지
보는 명령이라면, 이 명령은 그 문제가 가리키는 정답 *자체가 사실로서
맞는지*를 본다. 서로 보완 관계이지 중복이 아니다.

대상 카테고리: $ARGUMENTS

- $ARGUMENTS가 비어 있으면 40문제 전체를 검증한다.
- $ARGUMENTS가 `history`/`science`/`geography`/`general` 중 하나이면
  `QUESTIONS` 중 `category`가 그 값과 일치하는 10문제만 검증한다.
- 그 외 값이 들어오면 유효한 카테고리가 아니라고 안내하고, 사용 가능한
  카테고리 목록을 보여준 뒤 검증 없이 종료한다.

## 검증 방법

대상 범위의 각 문제마다:

1. `question`이 묻는 사실이 무엇인지 정리한다.
2. `choices[answerIndex]`가 그 사실에 대한 올바른 답인지 확인한다.
   확실하지 않거나 최근에 바뀌었을 수 있는 정보는(WebSearch 사용
   가능하면) 2개 이상 출처로 교차 확인하고, 확고한 상식 수준의
   사실이면 그대로 판단해도 된다.
3. 나머지 3개 오답 보기도 함께 훑어, 실제로는 다른 보기가 더 정확하거나
   정답이 모호해지는 경우(예: 측정 기준에 따라 결론이 갈리는 문제)가
   없는지 확인한다.
4. `explanation`이 실제로 `choices[answerIndex]`를 뒷받침하는 내용인지
   확인한다 — 정답과 해설이 서로 다른 사실을 가리키면 지적한다.

## 보고 형식

문제가 없으면 넘어가고, 의심되거나 오류가 있는 문제만 아래 형식으로
보고한다:

- 문제 `id`와 `question`
- 문제점: "정답이 실제로는 틀림" / "해설이 다른 사실을 설명함" /
  "정답이 모호해질 수 있음(사유)" 등
- 근거(가능하면 출처, 아니면 확립된 사실이라는 점)
- 구체적인 수정 제안(정답 인덱스 교체, `choices` 문구 수정, 또는 문제
  자체를 다른 사실로 교체)

## 진행 방식

1. 이 명령은 검증·제안만 하고 `week07/quiz_app/script.js`를 바로
   고치지 않는다.
2. 사용자가 수정을 승인하면 `id`/`category`/`difficulty`/`hint`는
   그대로 두고 `question`/`choices`/`answerIndex`/`explanation`만
   필요한 만큼 수정한다. 카테고리당 10문제, 난이도 비율(easy 4/medium
   4/hard 2)이 깨지지 않도록 유지한다.
3. 검증 결과(특히 수정한 문제)를 `week07/quiz_app/CLAUDE.md`의
   `## Notes` 섹션에 한두 줄로 기록한다(기존 `geography-2`/
   `geography-3` 교체 이력과 같은 형식).
