# Created: 2026-12-03 12:06:10
"""Fill the course's PBL summary form (서식 2) as a PDF, mirroring the HWP table layout."""
from html import escape
from pathlib import Path
import shutil
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parent
OUT_NAME = 'SUMMARY_FORM'
BROWSERS = [
    Path('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'),
    Path('C:/Program Files/Microsoft/Edge/Application/msedge.exe'),
    Path('C:/Program Files/Google/Chrome/Application/chrome.exe'),
]

HEADER = {
    'course_ko': '생성형AI',
    'course_en': 'GenerativeAI',
    'unit': ['챗GPT, 생성형 응답 시스템 (RAG)의 응용 기술과 다양한 활용 방법 이해하기', '(YCS-2001020912_24v1.2)'],
    'elements': ['생성형 인공지능 (GPT, LLM, sLLM 등)의 기초 개념과 응용 사례 이해하기',
                 '챗GPT, 생성형 응답 시스템 (RAG)의 응용 기술과 다양한 활용 방법 이해하기'],
    'grade': '3학년 1반',
    'team': '',
    'topic': 'DAILY — 자연어 기반 개인 시간 기록 웹앱',
    'professor': '금 득 규',
    'industry': '□ 유   ☑ 무',
    'students': '',
}

SECTIONS = [
    (['작품 개요', '(주제 선정 이유)'], [
        '하루를 기록하려면 활동 이름·시작/종료 시각·분류·완료 상태를 반복해서 입력해야 하고, 기록이 기기별로 흩어지기 쉽다.',
        'DAILY는 "9시부터 11시까지 공부했고 운동은 못 했다"처럼 하루를 자연어로 적으면 생성형 AI(OpenRouter 경유 LLM)가 활동·시각·분류·상태를 추출해 시간 기록 초안을 만드는 웹앱이다.',
        '역할 분담: AI는 초안 추출, 시간 계산·검증·저장은 프로그램, 최종 수정은 사용자가 맡는다. AI 없이도 직접 기록·타이머·포모도로로 기록할 수 있다.',
    ]),
    (['작품 구조도', '(문제점 제시 및 개선방안)'], [
        '흐름: 입력 → OpenRouter 선택 모델 → 응답 검증(JSON·시각·분류) → 기기 저장(localStorage) → Worker API(계정·버전 검사) → Cloudflare D1 → 화면(홈·일정·노트·통계). 직접 입력은 AI 단계를 건너뛴다.',
        '@image:architecture.png',
        '문제 → 개선: 자정을 넘는 활동의 시간 잘림 → 23:00~07:00을 8시간으로 계산 / 겹친 활동의 통계 혼동 → 합산·중복 제외·완료 시간 구분 / 동시 수정의 덮어쓰기 → 버전 비교 후 사용자 선택, 제외 버전은 복구 파일로 보관.',
    ]),
    (['관련 이론'], [
        'LLM과 API: 모델 ID와 메시지를 OpenRouter Chat Completions API로 보내고 응답을 받는다. 기본 모델은 GPT-4o mini, 후보로 Claude Haiku 4.5·Gemini 2.5 Flash를 두고 요청마다 하나를 선택한다(모델별 성능 비교는 실측하지 않음).',
        '구조화 출력: 프롬프트로 JSON만 출력하게 하고, 코드펜스 제거 → JSON 해석 → 허용 값 정규화로 방어적으로 처리한다. 저장된 템플릿·카테고리 목록을 프롬프트 문맥으로 넣어 사용자 데이터에 맞는 응답을 받는다.',
        '클라우드 DB: 계정 ID와 기록 키를 복합 키로 쓰는 D1 테이블, 값 바인딩(prepared statement), 버전 비교 기반 동기화와 오프라인 대기열. Supabase 대신 배포 환경의 Worker 바인딩으로 연결되는 D1을 사용했다.',
    ]),
    (['결과물 제작', '(문제점 개선사항)'], [
        '구현: AI 입력, 직접 기록·수정·삭제 취소, 검색, 주간 목표·지난주 비교, 계정 동기화, PWA, 사용자 카테고리, 실시간 타이머·포모도로, 빈 시간 표시, 요일별 차트, 월간 보기, 캘린더(.ics) 내보내기.',
        '개선: AI 처리 중 날짜를 바꿔도 제출한 날짜에 저장, 삭제 후 재입력 대신 직접 수정 폼, 작성 중 초안 보존, 이름이 바뀌어도 유지되는 카테고리 ID, 새로고침해도 이어지는 타이머, 화면 전체 글자·버튼 크기 통일.',
        '검증: 자동 테스트 58개(앱 로직 45·서버/동기화 9·PWA 4)와 브라우저 시나리오 10개 통과. AI 추출 정확도 측정이 아닌 프로그램 동작 검증이며, 실기기 설치와 모델별 품질 비교는 남은 과제다.',
    ]),
    (['기대 효과 및 활용방안'], [
        '기대 효과: 자연어 초안과 직접 수정을 함께 제공해 기록 입력 부담을 줄이고, 주간 목표·차트·월간 보기로 공부·업무·운동 시간의 분포를 돌아볼 수 있다(효과의 정량 측정은 하지 않음).',
        '활용: 학생의 공부 시간·과제 기록, 개인의 업무·운동·휴식 기록. 휴대폰과 PC를 같은 계정으로 이어 쓰고, 기록을 캘린더 앱으로 내보낼 수 있다.',
        '향후: 실기기 검증, 공통 입력을 이용한 모델별 추출 품질 비교, 음성 입력.',
    ]),
]

# Column widths follow the HWP form (units are HWP's, scaled to a 17.4cm text width).
HWP_WIDTHS = [7555, 5043, 12052, 11486, 11488]
TEXT_WIDTH_CM = 17.4


def col_cm():
    total = sum(HWP_WIDTHS)
    return [TEXT_WIDTH_CM * width / total for width in HWP_WIDTHS]



def section_html(lines):
    parts = []
    for line in lines:
        if line.startswith('@image:'):
            parts.append(f'<img src="{(ROOT / line.split(":", 1)[1]).as_uri()}" alt="DAILY 구조도">')
        else:
            parts.append(f'<li>{escape(line)}</li>')
    html, items = '', []
    for part in parts:
        if part.startswith('<li>'):
            items.append(part)
            continue
        if items:
            html += '<ul>' + ''.join(items) + '</ul>'
            items = []
        html += part
    if items:
        html += '<ul>' + ''.join(items) + '</ul>'
    return html


def build_html(folder):
    h = HEADER
    widths = col_cm()
    br = '<br>'
    rows = [
        f'<tr><th rowspan="2">교과목명</th><th>국문</th><td colspan="3" class="c">{escape(h["course_ko"])}</td></tr>',
        f'<tr><th>영문</th><td colspan="3" class="c">{escape(h["course_en"])}</td></tr>',
        '<tr><th colspan="2">PBL 관련 능력단위<br>(능력단위코드)</th><th colspan="3">PBL 관련 능력단위요소 (능력단위요소코드)</th></tr>',
        f'<tr><td colspan="2" rowspan="2" class="c">{br.join(map(escape, h["unit"]))}</td><td colspan="3" class="c">{escape(h["elements"][0])}</td></tr>',
        f'<tr><td colspan="3" class="c">{escape(h["elements"][1])}</td></tr>',
        f'<tr><th colspan="2">학년 반</th><td class="c">{escape(h["grade"])}</td><th>조원</th><td class="c">{escape(h["team"])}</td></tr>',
        f'<tr><th colspan="2">프로젝트 주제</th><td colspan="3" class="c">{escape(h["topic"])}</td></tr>',
        f'<tr><th colspan="2">지도교수</th><td class="c">{escape(h["professor"])}</td><th>산업체 참가여부</th><td class="c">{escape(h["industry"])}</td></tr>',
        f'<tr><th colspan="2">참여학생</th><td colspan="3" class="c">{escape(h["students"])}</td></tr>',
    ]
    for name, lines in SECTIONS:
        rows.append(f'<tr><th colspan="2">{br.join(map(escape, name))}</th><td colspan="3">{section_html(lines)}</td></tr>')
    cols = ''.join(f'<col style="width:{w:.2f}cm">' for w in widths)
    css = ('@page{size:A4;margin:15mm 18mm}body{font-family:"Malgun Gothic",sans-serif;font-size:9.5pt;line-height:1.55;color:#111;margin:0}'
           'table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #444;padding:5px 7px;vertical-align:middle}'
           'th{background:#e7ecf4;font-weight:700;text-align:center}.c{text-align:center}ul{margin:0;padding-left:16px}li{margin:2px 0}'
           'tr{break-inside:avoid}img{display:block;width:72%;margin:6px auto}.title{border:1px solid #444;text-align:center;font-size:15pt;font-weight:700;padding:8px;margin:6px 0 12px}'
           '.sign{border:1px solid #444;border-top:0;text-align:center;padding:10px;line-height:2}')
    body = (f'<p><b>■ 서식 2 : 결과보고서 요약본</b></p><div class="title">Project Based Learning 결과보고서 요약본</div>'
            f'<table><colgroup>{cols}</colgroup>{"".join(rows)}</table>'
            '<div class="sign">2026 년 &nbsp;&nbsp; 월 &nbsp;&nbsp; 일<br>지도교수 &nbsp; 금 득 규 &nbsp;&nbsp;&nbsp;&nbsp; (인)</div>')
    path = Path(folder) / f'{OUT_NAME}.html'
    path.write_text(f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>PBL 결과보고서 요약본</title><style>{css}</style></head><body>{body}</body></html>', encoding='utf-8')
    return path


def build_pdf():
    browser = next((candidate for candidate in BROWSERS if candidate.exists()), None)
    if not browser:
        raise SystemExit('No Edge/Chrome found for PDF output.')
    folder = tempfile.mkdtemp(prefix='daily-form-')
    try:
        html_path = build_html(folder)
        subprocess.run([str(browser), '--headless', '--disable-gpu', '--no-first-run', '--allow-file-access-from-files',
                        f'--user-data-dir={Path(folder) / "profile"}', '--no-pdf-header-footer',
                        f'--print-to-pdf={ROOT / (OUT_NAME + ".pdf")}', html_path.as_uri()],
                       check=True, timeout=60, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        shutil.rmtree(folder, ignore_errors=True)


if __name__ == '__main__':
    build_pdf()
    print(f'Built {OUT_NAME}: PDF')
