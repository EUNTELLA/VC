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

## 준비 상태

- **PRD**: `time_tracker/PRD.md`
  - 필요한 6개 절(개요·FR·NFR·데이터 모델·범위 제외·수용 기준)이 모두 있음
  - 남은 일: 맨 앞 "웹앱 확장" 절을 2장 FR로 합치기, 1.4 아키텍처의 "서버 없음"을
    현재 구조(Worker + D1)로 고치기, 추가 기능 FR 반영 후 PDF 만들기
- **개발 프롬프트**: `time_tracker/prompts.md` (5단계, 단계별 수용 기준 표시)
  - 제출용 PDF: `time_tracker/report/PROMPTS.pdf`
- **결과물**
  - 배포 URL: https://daily-time-tracker-vc.wry-note-9469.chatgpt.site
    (현재 본인 계정 로그인 필요 → 평가자가 열 수 없을 수 있음)
  - 로컬 실행: `time_tracker/` 폴더, `Open_App.bat` 더블클릭
  - 남은 일: 추가 기능 완료 후 실행 파일 ZIP 만들기
- **결과보고서**: `time_tracker/report/FINAL_REPORT` (md·pdf·docx)
  - 남은 일: 추가 기능과 테스트 수 반영, "지정 서식"과 목차 대조
- **발표자료**: Claude 슬라이드 덱 10장
  (https://claude.ai/artifact/2vxizRjn6DbeVYsYmeuTyS)
  - 기존 HTML 발표 패키지: `time_tracker/presentation/`
  - 남은 일: 추가 기능 슬라이드 넣기, PDF로 내보내기

## 추가 중인 기능 (발표 전 반영)

- 카테고리 직접 추가
- 실시간 타이머, 포모도로
- 빈 시간 표시, 차트, 월간 보기
- 캘린더 연동(.ics 내보내기)

## 확인할 것

- 결과보고서 "지정 서식" 양식 파일
- 배포 URL을 평가자에게 공개할지, 로컬 실행 파일로 낼지
