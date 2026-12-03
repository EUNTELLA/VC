<!-- Created: 2026-12-02 22:24:33 -->
# DAILY 제출 문서

| 문서 | 제출용 | 원문 |
|---|---|---|
| PRD | [PDF](PRD.pdf) | [Markdown](PRD.md) |
| 단계별 개발 프롬프트 | [PDF](PROMPTS.pdf) | [Markdown](prompts.md) |
| 11–15주차 운영계획서 | [PDF](WEEKLY_PLAN.pdf) | [Markdown](WEEKLY_PLAN.md) |
| 결과보고서 | [PDF](FINAL_REPORT.pdf) | [Markdown](FINAL_REPORT.md) |
| 구현·검증 연결표 | — | [Markdown](SUBMISSION.md) |
| 결과보고서 요약본(서식 2) | [PDF](SUMMARY_FORM.pdf) | `build_summary_form.py` |

원문을 수정한 뒤 `node pbl/time_tracker/report/build_pdf.cjs PRD PROMPTS FINAL_REPORT WEEKLY_PLAN`으로
PDF를 다시 만듭니다. 요약본은 `python pbl/time_tracker/report/build_summary_form.py`로 만듭니다.
둘 다 Edge/Chrome으로 PDF만 출력하며, 다른 Chromium 실행 파일은 `DAILY_BROWSER` 환경 변수로 지정합니다.

성능 실측을 하지 않은 모델 비교와 AI 오류 검증 예시는 실제 관찰 결과와 구분했습니다.
문서 생성은 앱 소스·데이터베이스·배포 상태를 변경하지 않습니다.
