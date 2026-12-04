# VC

주차별(week) 실습 코드를 모아두는 저장소입니다.

## week03 — 손글씨 숫자 인식기

마우스로 그린 숫자(0~9)를 학습된 모델이 인식하는 프로그램입니다. 같은 모델을
두 가지 방식으로 사용할 수 있도록 데스크톱 버전과 웹 버전으로 나누어
구현했습니다.

- **`week03/desktop_version/`** — Tkinter GUI. 캔버스에 그리고 Predict
  버튼을 누르면 예측 결과가 표시됩니다.
- **`week03/web_version/`** — Flask + HTML5 Canvas. 브라우저에서 그려서
  같은 방식으로 예측합니다.

두 버전 모두 MNIST 데이터셋(28x28 손글씨 숫자, 약 7만 개)으로 학습한
scikit-learn `MLPClassifier`를 사용합니다.

### 실행 방법

각 폴더가 독립적인 프로젝트입니다. 폴더 안에서:

```
pip install -r requirements.txt
python train_model.py              # 최초 1회, 모델 학습 (인터넷 필요)
python digit_recognizer_gui.py     # desktop_version
python app.py                      # web_version (http://127.0.0.1:5000)
```

또는 각 폴더의 `Run_*.bat` 파일을 탐색기에서 더블클릭해도 됩니다
(모델이 없으면 자동으로 먼저 학습합니다).

### 더 자세한 내용

각 하위 폴더의 `claude.md`에 해당 버전의 기술 스택, 파일 구성,
전처리 방식(캔버스 이미지를 MNIST 형식에 맞게 정렬하는 방법) 등이
자세히 정리되어 있습니다.

## pbl — AI 타임트래커

하루 일과를 자연어로 적으면 AI(OpenRouter)가 시간대별로 정리해 다이어리
기록지에 채워주는 웹앱입니다. 직접 기록·수정, 검색, 주간 통계·목표, 기기 간
동기화를 지원합니다. 온라인 웹앱이나 `pbl/time_tracker/frontend/index.html`을 열어 실행합니다.

자세한 내용과 실행 방법은 [`pbl/time_tracker/README.md`](pbl/time_tracker/README.md)를
참고하세요.
