# One left edge for the head and the text of the homework layout

## Clarifications

Unattended run: the engineer delegated gates and questions to the main agent. No question was asked of the engineer. Source: `.agents/reports/ui-homework-layout-head-edge/clarify.md`.

1. **Right edge of the head in the affected range** (decided by the main agent on the engineer's delegation): the text column's (x=32 to 672 at a 1023 px window), by capping the live page's head at `--reading-width`. Not taken: the full main width less the gutter (long lines and banners wider than the text). Undo: remove the cap.
2. **The fix** (decided by the main agent on the engineer's delegation): inside the 59rem container query and the below-64rem media query of `HomeworkLayout.module.css`, `.head` and `.noPanel > .head` get `margin-inline-end: 0` and `padding-inline: var(--space-page)`; `LiveHead.module.css` `.head` gets `max-inline-size: var(--reading-width)`. No token is added, changed or deleted. Not taken: asymmetric padding or the head in column 1 (both break the full-width title bar); the panel beside the text only from 64rem (contradicts web-homework R13-S25). Undo: revert the two CSS edits.
3. **The student's homework page** (decided by the main agent on the engineer's delegation): no page-specific production change, because it shows no mismatch; a scenario with a test and live-check items prove its edges. The shared layout rule applies to it too. Not taken: a change in `StudentHomeworkDoPage.tsx`. Undo: a later change of that page. **Engineer must look:** the issue assumed the page is affected.
4. **Spec home** (decided by the main agent on the engineer's delegation): ADDED `web-client` R52, one requirement. Not taken: MODIFIED `web-homework` R13; ADDED `web-live-lesson` R19; MODIFIED `web-live-lesson` R2 (collides with PR #1326). Undo: move the requirement. Risk: another PR may take R52; `origin/main` and the open PRs are checked right before the spec gate request, and the next free number is taken if so.
5. **Tests** (decided by the main agent on the engineer's delegation): a CSS-text Vitest check in `HomeworkLayout.test.tsx` and Playwright geometry cases titled with the scenario IDs. The e2e cases are written and never run by the change. No existing test changes. Not taken: no option was recorded beyond this one. Undo: remove the tests.
6. **Shots** (decided by the main agent on the engineer's delegation): at 1023x800, plus one 1280x800 shot after, to show no change there. Not taken: the standard 1280x800 shots, where this change cannot be seen. Undo: retake. **Engineer must look:** a departure from the shot standard.
7. **Critique round 1** (decided by the main agent on the engineer's delegation): findings F1 to F6 of `frontend-spec-critic-1` are all fixed as the critic proposes; F1's widths 943 and 1280 also go into R52-S2, because the no-panel state has its own CSS rule. Not taken: no option was recorded beyond this one. Undo: shorten the scenarios.

## Research

One angle, run by the main agent with no engineer to agree it (unattended run). `frontend-researcher-1` (`.agents/reports/ui-homework-layout-head-edge/frontend-researcher-1.md`), the geometry of the homework layout, computed from the CSS with nothing rendered:

- On the teacher's live page the edges differ in windows of 944 to 1023 px (959 to 1023 px with a 15 px classic scrollbar), the same with and without a panel: the head starts at x = (W - 640) / 2 (191.5 at 1023), the text at x = 32. Outside that range they agree.
- On the student's homework page the head below 64rem holds only the full-width title bar, so there is no visible mismatch.
- The title bar stays full width only while the inline padding of the head is symmetric.

## Why

With the panel beside the text and a window below 64rem (for example 1023 px), the lines and buttons under the title of the teacher's live page start at x=192 while the lesson text starts at x=32 (#1176).

## What Changes

- In that range the head of the homework layout starts at the text column's left edge, with and without a panel.
- The head of the teacher's live page is no wider than the text column.
- The title bar stays as wide as the main area.
- The student's homework page does not look different; a test proves its edges.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: ADDED R52 (one left edge on pages with a side panel).

## Impact

Frontend only: no backend, API, migration or dependency change.

- Changed: `frontend/src/ui/HomeworkLayout.module.css`, `frontend/src/ui/LiveHead.module.css`, `frontend/src/ui/HomeworkLayout.test.tsx`, `frontend/e2e/liveLesson.spec.ts`, `frontend/e2e/studentHomeworkDo.spec.ts`.
- `LiveHead` is also used by the student's live page, where the cap has no visible effect.

## Out of scope

- Any change in `StudentHomeworkDoPage.tsx` or `LiveTeacherPage.tsx`.
- The width from which the panel stands beside the text, and the layout below 59rem and from 64rem.
- Colour, type, copy, ARIA and focus order.
