<!-- Created: 2026-12-03 11:24:30 -->
# PBL 제출물 (1.4 전 조 공통 산출물)

발표: 2026년 12월 10일 · 1조

## 제출 요구사항

- **PRD 1부**: 교재 3장 형식
  - 개요, 기능 요구사항(FR), 비기능 요구사항(NFR), 데이터 모델, 범위 제외, 수용 기준
- **단계별 개발 프롬프트 3–5단계**: 교재 4장 형식, 실제 클로드 코드 입력본
- **동작하는 결과물**: 배포 URL 또는 로컬 실행 파일 일체
- **PBL 결과보고서 요약본 1부**: 지정 서식
- **발표자료**: 최종 마지막 날 발표, 가능하면 시연

## 준비 상태 (2026-12-03)

- **PRD**: `time_tracker/PRD.md` → PDF `time_tracker/report/PRD.pdf`
  - 6개 절(개요·FR·NFR·데이터 모델·범위 제외·수용 기준), FR-01~69, AC-01~28
  - 웹앱 확장·추가 기능을 2장 FR로 합치고, 1.4 아키텍처를 로컬/온라인(Worker + D1) 구조로 고침
- **개발 프롬프트**: `time_tracker/prompts.md` (5단계, 단계별 수용 기준 표시)
  - 제출용 PDF: `time_tracker/report/PROMPTS.pdf`
- **결과물**
  - 로컬 실행 ZIP: `submission/DAILY_local_app.zip` (압축 해제 후 `Open_App.bat` 또는 `index.html`)
    - 앱·서버 소스·테스트·README·PRD 포함, `.env`·`config.js`(API 키) 제외
    - 새 폴더에 풀어 테스트 58개 통과, 화면 열림 확인
  - 배포 URL: https://daily-time-tracker-vc.wry-note-9469.chatgpt.site
    (본인 계정 로그인 필요, 추가 기능은 아직 배포 안 함)
- **결과보고서**: `time_tracker/report/FINAL_REPORT.md` → PDF `FINAL_REPORT.pdf`
  - 추가 기능, 개선 사항 6건, 테스트 58개 반영
  - 편집용 `FINAL_REPORT.docx`도 같은 내용으로 다시 만듦(`build_documents.py`)
- **발표자료**: Claude 슬라이드 덱 11장
  (https://claude.ai/artifact/2vxizRjn6DbeVYsYmeuTyS)
  - "발표 전 추가" 슬라이드 추가, 검증 슬라이드 58개로 수정, 발표 약 5분 55초
  - PDF·PPTX는 덱 화면의 내보내기로 받기

- **결과보고서 요약본(지정 서식 2)**: `time_tracker/report/SUMMARY_FORM.docx`·`.pdf`
  - 양식 `2. PBL 결과보고서 요약본(양식)_생성형AI.hwp`의 표 구조 그대로 채움(`build_summary_form.py`)
  - 날짜·지도교수 서명란은 비워 둠. 한글(HWP)로 내야 하면 DOCX를 한글에서 열어 저장

## 추가한 기능 (12월 3일)

- 카테고리 직접 추가
- 실시간 타이머, 포모도로
- 빈 시간 표시, 요일별 차트, 월간 보기
- 캘린더 연동(.ics 내보내기)
- 화면 전체 글자·버튼 크기 통일

## 확인할 것

- 배포 URL을 평가자에게 공개할지, 로컬 실행 파일로 낼지
- 추가 기능을 배포 URL에도 반영(재배포)할지
