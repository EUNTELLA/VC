<!-- Created: 2026-10-08 10:19:46 -->
# week06/web_version — To-Do App (Desktop Layout)

## Purpose
Desktop-optimized variant of the week04 to-do app (originally created
under `week04/web_version/`, since moved/renamed to this path). The original
`week04/index.html` uses a single narrow centered card (max-width
520px), which was designed mobile-first and leaves most of a desktop
window empty. This version uses the full browser window on wide
screens: a sticky sidebar (progress bar, add-todo form, category
filters) plus a main content area where todos render as a responsive
multi-column card grid instead of a single-column list.

Same data model, same `localStorage` key (`week04_todos`), same
features as `../../week04/index.html` and `../../week04/PRD.md` — only
the layout/CSS changed. Below an 860px viewport width it falls back to
the original single-column mobile layout, so the app is still usable
on phones.

## Tech stack
Plain HTML/CSS/JS split into three files (unlike `../../week04/index.html`,
which keeps everything inline in one file) — no framework, no build
step, no dependencies.

## Files
- `index.html` — markup only; links `style.css` and `script.js`.
- `style.css` — all layout/styling (sidebar grid, card-style todo
  items, the 860px mobile-layout fallback).
- `script.js` — app logic: todo CRUD, rendering, `localStorage`
  persistence, and keyword-based category auto-detection
  (`CATEGORY_KEYWORDS`/`detectCategory`) — as the user types a title,
  the category `<select>` auto-switches to the first matching category
  (checked in order work → personal → study); the user can still
  override it manually before submitting.
- `Open_App.bat` — double-clickable launcher (Windows Explorer): opens
  `index.html` directly in the default browser.

## How to run
Open `index.html` in a browser (double-click it, or double-click
`Open_App.bat`). No server or install step needed.

## Notes
- Todo CRUD/rendering/persistence logic matches
  `../../week04/index.html` — only the file split, the sidebar/main
  HTML structure, the grid-layout CSS, and the keyword-based category
  auto-detection differ (the mobile-first `week04/` version has none of
  the latter).
- See `../../week04/PRD.md` for the full product requirements and
  `../../week04/claude.md` for the data model shared with the original
  mobile-first version.
