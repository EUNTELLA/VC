<!-- Created: 2026-12-02 22:24:33 -->
# DAILY 제출 문서

| 문서 | 제출용 | 편집용 | 원문 |
|---|---|---|---|
| 11–15주차 운영계획서 | [PDF](WEEKLY_PLAN.pdf) | [Word](WEEKLY_PLAN.docx) | [Markdown](WEEKLY_PLAN.md) |
| 결과보고서 | [PDF](FINAL_REPORT.pdf) | [Word](FINAL_REPORT.docx) | [Markdown](FINAL_REPORT.md) |

원문을 수정한 뒤 `python pbl/time_tracker/report/build_documents.py`로 HTML·Word와 구조도를
다시 만들 수 있습니다. Python의 `markdown`, `Pillow`와 Windows 맑은 고딕을 사용합니다.
`node pbl/time_tracker/report/export_pdf.cjs`는 Chrome으로 PDF를 출력합니다.
다른 Chromium 실행 파일은 `DAILY_BROWSER` 환경 변수로 지정합니다.

성능 실측을 하지 않은 모델 비교와 AI 오류 검증 예시는 실제 관찰 결과와 구분했습니다.
문서 생성은 앱 소스·데이터베이스·배포 상태를 변경하지 않습니다.
