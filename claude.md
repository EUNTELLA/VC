# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository overview

This is a coursework repository ("VC") organized by week. Each `weekNN/`
folder holds that week's exercises. A week's exercises may be split into
independent sub-projects (e.g. a desktop version and a web version of the
same program), each in its own subfolder with its own `claude.md`,
`requirements.txt`, and dependencies. Always check for a `claude.md`
inside the specific subfolder you're working in — it documents that
sub-project's purpose, stack, and run commands more specifically than
this top-level file.

Current contents (see each path's own `claude.md` for details):
- `week03/desktop_version/`
- `week04/` (see `week04/PRD.md` too)
- `week06/web_version/` — desktop-layout variant of the `week04` to-do
  app, moved here from `week04/web_version/`
- `week07/quiz_app/` — 4-choice trivia quiz game, in progress (see
  `week07/PRD.md` and `week07/prompts.md`)
- `week08/` — presentation notes (`pre.md`, `presentation.md`), not a
  runnable sub-project
- `week12/` — AI empathy diary: write about your day, an LLM (OpenRouter,
  called from the browser) names the emotion and replies with empathy
- `week13/` — PDF summarizer: drop a PDF, text is extracted in the
  browser (pdf.js from CDN) and an LLM (OpenRouter, called from the
  browser) returns a Korean one-line summary, key points and keywords;
  open `week13/index_pdf.html` directly (see `week13/PRD.md`,
  `week13/claude.md`)
- `pbl/time_tracker/` — AI-chat time tracker: paste a whole day's
  activities in natural language, an LLM (called directly from the
  browser via OpenRouter, using a user-supplied key) extracts them into
  a timeline/untimed-activity list (see `pbl/time_tracker/report/PRD.md`)

## Commands

Python is not on PATH by default in a fresh shell in this environment.
If `python` is not found, refresh PATH in the current PowerShell session
before running any command below:
```powershell
$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')
```

Each sub-project is self-contained; see its own `claude.md` for exact run commands.

Each sub-project also has a `Run_*.bat`/`Open_*.bat` file (e.g.
`week03/desktop_version/Run_Digit_Recognizer.bat`) that can be double-clicked from Windows
Explorer instead: it trains the model on first run if missing, then
launches the app. These scripts call `python.exe` by absolute path
rather than relying on PATH, since Explorer may not see a PATH update
from a Python install done earlier in the same login session.

There is no repo-wide build, lint, or test command — each sub-project
manages its own dependencies and is run directly with `python`.

`train_model.py` scripts that use `fetch_openml` need internet access
and `pandas` (required by `fetch_openml` itself). If it fails with
`CERTIFICATE_VERIFY_FAILED`, the `pip-system-certs` package (in each
sub-project's `requirements.txt`) fixes it by making Python use the OS
certificate store — this is commonly needed on a fresh python.org
install on Windows.

## Coding rules

- All code and comments in this repository are written in English, even
  when instructions/discussion happen in another language. User-facing
  UI text (button labels, category names, etc.) may be Korean when the
  app targets a Korean-speaking user — see `week04/index.html`'s inline
  `<script>` (`CATEGORY_LABELS`) for the pattern: English identifiers
  internally, Korean strings only at the point they're shown to the
  user.
- Every new file must start with a comment stating its creation date and
  time (local time, `YYYY-MM-DD HH:MM:SS` format), e.g.:
  ```python
  # Created: 2026-09-17 10:31:27
  ```
  Use the appropriate comment syntax for the file type (`#` for Python,
  `//` for JS, `<!-- -->` for HTML/Markdown, etc.). Get the real current
  date/time rather than guessing it.
- Keep comments minimal: only explain non-obvious *why*, not *what* —
  existing scripts (`train_model.py`, `digit_recognizer_gui.py`) are the
  style reference (short module docstring at the top, constants in
  `UPPER_SNAKE_CASE`, no inline comments unless a step is genuinely
  surprising).

## ML/data conventions

- ML sub-projects in this repo train on the MNIST dataset (28x28
  grayscale digit images, ~70,000 samples) via `sklearn.datasets.
  fetch_openml`. An 8x8 `sklearn.datasets.load_digits` model was tried
  first for full offline use, but was dropped: it comes from a
  different low-resolution optical-scanner pipeline and generalizes
  poorly to real freehand mouse-drawn digits.
- Any prediction pipeline (e.g. a drawn image) must reproduce MNIST's
  own framing convention to get good accuracy: crop to the bounding box
  of the drawn strokes, scale the longest side to fit a 20x20 box
  (preserving aspect ratio), paste it centered onto a blank 28x28
  canvas, then scale pixel values from 0-255 to 0-1. A naive full-canvas
  resize to 28x28 performs noticeably worse.
- Trained models are saved with `joblib` to a `model/` folder local to
  each sub-project (not shared/committed across sub-projects).


## week07/quiz_app custom slash commands

`.claude/commands/` has custom slash commands for maintaining the
`week07/quiz_app` question bank and its teacher dashboard — check there
before hand-editing `QUESTIONS` or building similar features manually,
since one of these commands likely already covers it:

- `/quiz-add`, `/quiz-daily` — add a new question (daily variant also
  tops up under-represented categories).
- `/quiz-check` — verify a question's `answerIndex` is factually
  correct.
- `/quiz-validate` — check questions against the cross-verification
  guideline below.
- `/quiz-range` — read-only structure/distribution check over a number
  range.
- `/quiz-leaderboard`, `/quiz-stats` — inspect or extend the
  `LocalDataManager` leaderboard/stats methods and their UI.
- `/teacher-setup`, `/teacher-import`, `/teacher-roster`,
  `/teacher-compare`, `/teacher-report` — build out the teacher
  dashboard (PIN-gated entry, import/merge student exports, roster
  table, student comparison, CSV/print reports) one piece at a time.
- `/teacher-mode [PIN] [--from <step>] [--only <step>]` — runs the five
  `teacher-*` commands above in order as one pipeline.

Commands that modify `week07/quiz_app` record what they did in
`week07/quiz_app/claude.md`'s `## Progress`/`## Notes` sections — read
that file for the current state before resuming this work.

## 퀴즈문제 교차 검증 가이드라인

모든 문제 작성 시 확인 사항
1. 정답이 하나뿐인가?
	- 다른 해석 가능 시 조건 명시 (예: 면적 기준, 2024년 기준)
2. 최상급 표현에 기준이 있는가?
	- '가장 큰','최초의' 등 표현에 측정 기준 명시
3. 시간과 범위가 명확한가?
	- 변할 수 있는 정보는 시점 명시
	- 지리적 , 분류적 범위 한정
4. 교차 검증했는가?
	- 의심스러운 정보는 2개 이상 출처 확인
	- 논란 있는 내용은 주류 학설 기준
