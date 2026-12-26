# Design: ui-sent-answer-measure

## Context

See proposal.md "Why". The "Sent answer" box is `.sentBox` of `frontend/src/items/free-text/entry.module.css`, drawn by the `AnswerResult` of the `free-text` entry. It holds the sent text itself, with no inner element. It fills its column on four pages: the student lesson and homework pages and the teacher's lesson results and homework review pages. `.sentBox` sets `--text-base` itself. The scenarios are in the delta spec (web-item-free-text R6).

## Goals / Non-Goals

Goals: lines of the sent text of at most about 80 characters on a wide screen, in `en` and `ru`, with one CSS declaration.

Non-goals: proposal.md "Out of scope". No new token, no new dependency (constitution section 7), no Flyway migration, no backend, data or logging change (sections 5 and 8), no copy change (both languages stay, section 9), nothing new loaded from outside (section 10).

## Decisions

1. **End padding on the box (D1).** After `padding`: `padding-inline-end: max(var(--space-group), 100% - 50ch - var(--space-group));`. The text width is then `min(box - 2 * --space-group, 50ch)`. `100%` is the width of the box's containing block, which the box fills, and `ch` is of the box's own font. A one-line CSS comment says why, so that nobody folds the two paddings into one. Alternatives:
   - `max-inline-size` on the box: the sent box (528 px) would be narrower than the comment box under it (640 px) and R6-S2 "as wide as the item column" would be false.
   - An inner element with the cap (as #956 has): needs a TSX change and breaks the "no element is made from them" checks of R6-S2.
   - A one-column grid on the box: a whitespace-only answer would make no grid item and the box would collapse (from the CSS Grid specification, not measured).
2. **`50ch` (D2).** 1ch is 10.08 px (Chromium) / 9.77 px (WebKit) at 16 px, so `50ch` is about 504 / 488 px. A literal, as in `TeacherComment.module.css`; `check-design-tokens.mjs` does not check `ch` (the researcher ran it on a scratch copy: exit 0). The text column ends at the same x as the comment text, which has the same face and size.
3. **Measurement.** Characters on the fullest line, `en` / `ru`, on a standalone page with the real `tokens.css`, `base.css` and module CSS, macOS fonts (not the running app):

| column (surface) | today | with the cap, Chromium | with the cap, WebKit |
|---|---|---|---|
| 640 (lesson, both teacher pages) | 90 / 76 | 74 / 63 | 71 / 58 |
| 588 (student homework) | 82 / 70 | 74 / 63 | 71 / 58 |
| 336 (360 px lesson) | 45 / 40 | unchanged | unchanged |

4. **All four pages (D3).** One module rule; pages may not import each other's CSS and no page file changes. The two homework pages get no test of their own: the Vitest guard proves the shared rule, a shot shows the student homework page (another column and layout) and live-check item 2 looks at the teacher's.
5. **Proof (D5, D6).** R6-S8 is a new Playwright test in `frontend/e2e/itemFreeTextAnswer.spec.ts`: it seeds its own item with the limits 5 and 5000 (the maximum of `day()`, 500, would refuse the answer), resolves `50ch` with a probe in the box's font (as `studentVerdict.spec.ts` does for web-student-content/R6-S10), asserts that the width of the box's rect less its two computed inline paddings equals it within 0.5 CSS px (not `clientWidth`, which is rounded) on a column wider than the cap, and asserts no character count. It runs on `main` after the merge. Before the merge, a Vitest test in `items/free-text/AnswerResult.test.tsx` reads the CSS file and asserts the declaration in `.sentBox`, after `padding` (jsdom cannot lay it out).

## Risks / Trade-offs

- [The declaration is folded into `padding` or moved before it] → the CSS comment and the Vitest guard.
- [The formula relies on the box filling its containing block] → a later narrower box would get too much end padding; R6-S8 checks the box's width on two pages.
- [`ch` depends on the font] → only macOS fonts were measured; the character count is a live-check item, not a CI assertion.
- [A long answer grows about 20 percent taller on desktop (349 to 418 px for the `en` sample), with about 124 px of fill left at its end] → accepted, as in #956.
- [The text area above stays uncapped, so the sent text wraps differently from the typed text] → out of scope.

## UI design

### Screens touched

The "Sent answer" box on `/student/courses/:courseId/lessons/:lessonId`, `/student/homework/:homeworkId`, `/teacher/courses/:c/students/:s/lessons/:l` and `/teacher/courses/:c/students/:s/homework/:h`. No page file changes.

### Layout (desktop and 360 px)

Desktop (1280x800): the box keeps its column (640 px; 588 px on the student homework page) and the edges of the comment box; the text is at most `50ch` from the start padding, with a strip of sunken fill after it when the text is long. A short answer looks as today. 360 and 320 px: unchanged, the column is under the cap and the end padding is `--space-group`. 200% zoom (about 640 CSS px): the box is full width, the text capped.

### States

Not a string, or an item changed by the teacher on the student page: no box, as today. Empty string: the box, as today. Loading, error, disabled and success: none added or changed.

### Copy

No copy and no i18n key.

### Accessibility

No change of focus order, keyboard or `aria-*`: no tab stop, role or live region added. Reflow at 360 px and zoom stay; no height is fixed.

### Components and tokens

`items/free-text/entry.module.css` only. Reused: `--space-group`, `--color-surface-sunken`, `--radius`, `--text-base`, `--line-height`, `--space-adjacent`. New tokens: none (a literal `50ch`).

### Visual plan

Hierarchy, tokens and density are the same on every screen; no new token. Reused: `--space-group`, `--color-surface-sunken`, `--radius`, `--text-base`, `--line-height`, `--space-adjacent`; `50ch` is a literal.

**Student lesson page, long sent answer (1280):** primary is the result line (clock or verdict, 600); secondary the "Sent answer" label (600) and its text; tertiary the comment label (muted) and the earlier check. Box 640 px, text at most 50ch from the left padding; same edges as the comment box below.
**Same, short answer:** unchanged. **360 / 320 px:** unchanged (column under the cap).
**Teacher results page:** heading primary, result line, label and box as above, review controls after; only the text's line length changes.
**Student homework page (box 588 px) and teacher homework review (640 px):** same rule, same look.
**States:** not a string or `itemChanged` on the student page: no box, as today. Loading, error, disabled, success: none added. No focus stop, role or live region added.

### Live-check items

1. `/student/courses/<id>/lessons/<id>`, student, `ru`, a 2000-character answer and a long comment, 1280 and 1920: both texts end at the same right edge, boxes equal width. Not a shot: locale and 1920.
2. `/teacher/courses/<c>/students/<s>/homework/<h>`, teacher, `en`, a saved free-text homework answer of about 900 characters, 1280: text capped. Not a shot: same column and component as the results page.
3. Lesson and results routes, the student on the lesson and the teacher on the results, `en` and `ru`, 360 and 320 px, a stored long answer with a 60-letter word: unchanged, no horizontal scroll. Not a shot: phone widths.
4. `/student/courses/<id>/lessons/<id>`, student, `en`, a stored answer of about 900 characters, at 200% zoom (about 640 CSS px): box full width, text capped. Not a shot: zoom.
5. `/student/courses/<id>/lessons/<id>`, student, `en` and `ru`, a stored answer of about 900 characters, Safari and a Windows or Android font at 1280: no line over about 80 characters. Not a shot: browser and font.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Default to line lengths of less than 80 characters." (`frontend-design-principles.md#Design principles`)
- "Keep prose in the 45-75ch range. Tune line height inversely with measure" (`visual-type.md#Apply`)
- "Are body lines shorter than about 80 characters, with comfortable line height?" (`visual-criteria.md#3. Type scale`)
- "Constrain widths: text and forms sit inside `--content-width` (short lines, under about 80 characters); full width is almost never right" (`refactoring-ui.md#2. Spacing and sizing`)
- "CSS has no raw colours and no raw px or rem lengths" (`project-rules.md#Base rules`); "Other units (em, %, vw, ...) are not checked" (`frontend/scripts/check-design-tokens.mjs`, header)
- "Reuse an existing token first; add a new token only when none fits" (`project-rules.md#Resolved conflicts`, C3)
- "A box is a surface fill plus a divider; a card is not wrapped around everything." (`design-code.md#Space and shape`)
- "`--color-surface-sunken` ... hover fill, read-only boxes, preview box" (`design-code.md#Tokens/Colour`)
- "Text wraps and is never truncated" (`design-code.md#Copy and languages`); "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping" (`design-code.md#Layout and screens`)
- "Content blocks in a lesson carry the course's `lang`" (`design-code.md#Accessibility`)
- "User-generated content: anticipate short, average, and very long inputs" (`checklist.md#Content Handling`)
- "Zoom: Content usable at 200% zoom"; "Reflow: No horizontal scroll at 360 px" (`accessibility.md#Testing checklist`)
- "Long text remains comfortable across relevant widths and languages." (`visual-type.md#Verify`)
- Precedence: spec > design code > project rules > `visual-criteria.md` > vendored sources (`index.md#Precedence`)

### Shot list

Three full screens: the two pages the issue names and the student homework page, which has another column and layout.

Desktop 1280x800, `en`, into `frontend/screenshots/ui-sent-answer-measure/`; answer of about 900 characters with line breaks.

1. `before/result-box-lesson.png`: crop of the box and comment box on the lesson page from `main`. Reason: the look changes.
2. `lesson-long-answer.png`: full student lesson page, long answer and long comment. Reason: the screen the issue names; alignment with the comment box.
3. `before/result-box-results.png`: crop of the box on the teacher results page from `main`. Reason: the look changes.
4. `teacher-results-long-answer.png`: full teacher results page. Reason: the second named page, with the review controls below.
5. `result-box-short.png`: crop with a one-line answer. Reason: short answers must not change.
6. `homework-long-answer.png`: full student homework page, long answer. Reason: the 588 px column and the question grid.

No teacher homework shot: its column (640 px) and component match the results page (live-check 2). No phone or `ru` shots.
