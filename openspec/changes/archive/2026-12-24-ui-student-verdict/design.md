# Design: ui-student-verdict

## Context

See proposal.md "Why". All behaviour sits in the student's lesson page: `frontend/src/api/studentLessons.ts` (`StoredAnswer`, `listAnswers`), `frontend/src/ui/AnswerFrame.tsx` (the `.result` block), `frontend/src/ui/ResultLine.tsx`, and one new `frontend/src/ui/TeacherComment.tsx`. The scenarios are in the delta spec (web-student-content R6, R7). The backend already sends `checkedAt`, `comment` and `commentedAt` (`answers` R8, R11, R13); nothing in the backend changes.

## Goals / Non-Goals

Goals: show the verdict line and the teacher's comment in the existing result block.

Non-goals: proposal.md "Out of scope". No new dependency (constitution §7), no new token, radius or shadow, no backend, auth or data change (the answers stay private to the student and the teacher, §8). Both UI languages ship (§9).

## Decisions

### 1. Parse in `listAnswers`

`StoredAnswer` gains `checkedAt`, `comment` and `commentedAt`, each `string | null`: a string stays, anything else becomes `null` (as `submittedAt`). The three are written in the same mapping object as the existing fields, so #483's `locked` lands beside them. Nothing about `previous` or `locked` is parsed here.

### 2. `ResultLine` takes an optional `checkedAt`

`ResultLine({ result, checkedAt })`: when `result` is `correct` or `wrong` and `checkedAt` is a non-empty string, a second paragraph follows the word line, muted `--text-base`, regular weight, `--space-adjacent` under the word, `padding-inline-start: calc(var(--icon-size) + var(--space-inline))` (the offset of `ResultRows.module.css`, no new token). Text: `studentLesson.review.checkedOn` with the date, or `studentLesson.review.checked` when the string is not a date. The teacher's results page passes no `checkedAt`, so it does not change. Alternative, one `TeacherReview` after the rows: simpler markup, but it separates the verdict from the word and is harder to reuse for `previous`.

### 3. `TeacherComment`, a presentational component

`TeacherComment({ comment, commentedAt })` returns nothing when `comment` is not a string or is blank after `trim`. Otherwise a `<div>` box: a muted label line (`studentLesson.review.commentOn` with the date, or `comment` without it) and a `<p>` with the text. Styles in `TeacherComment.module.css`: `--color-surface-sunken`, `--radius`, `padding: var(--space-group)`, gap `--space-adjacent`, text `--text-base` `--color-text` `--line-height`, `white-space: pre-wrap`, `overflow-wrap: anywhere`, `min-inline-size: 0`, `text-wrap: pretty`. No clamp, no `lang`, plain text: React escapes it, and there is no Markdown or link parsing. No state, no fetch. Its props are named as the `previous` fields of `answers` R22 (`comment`, `commentedAt`), so #495 and #580 compose it. The page sets no `className`.

### 4. `AnswerFrame` placement

Inside the `.result` block: the `itemChanged` note, `ResultLine` with the entry's `checkedAt`, the `AnswerResult` rows, then `TeacherComment`. On a changed item (`itemChanged` true) the verdict line still shows when `checkedAt` is set and the result is correct or wrong (the teacher checked the stored answer, D11); the rows stay dropped. A comment on an unknown `result` shows the box with no result line and no verdict line (D12). The `partial` branch (PUT 200, re-read failed) keeps showing `ResultLine` alone, with no `checkedAt` and no comment. During a re-send the old block stays with `aria-busy` (R4-S5) and loses both with the re-read. The `LiveStatus` message stays the result word only; no live region is added.

### 5. Dates

One helper formats a date string: `new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'long' })` in the browser time zone, as `CoursePage.tsx`; an invalid date (`Number.isNaN` on the parsed time) gives `undefined` and the text without the date is used. No hard-coded format, no time of day. Undo: add `timeStyle` to the options.

### 6. Copy

Keys `studentLesson.review.checked`, `checkedOn`, `comment`, `commentOn` in `en.json` and `ru.json` with the texts of proposal.md D3; `copyRules.test.ts` and `parity.test.ts` apply.

## Existing tests that change

| Test | Change | Reason |
|---|---|---|
| Unit tests that build `StoredAnswer` literals (found by `tsc`) | the literals gain `checkedAt: null, comment: null, commentedAt: null`; no assertion changes | the three fields are required (decision 1); most tests mock `fetch` and need nothing |

No other existing test changes. If another one fails, the implementer stops and reports it.

## Open PRs

| PR | Its requirements | Shared files | Note |
|---|---|---|---|
| #935 ui-student-nav-overflow | web-client | `en.json`, `ru.json` possible | text merge only |
| #932 ui-item-label-pictures | web-client, web-content-items, web-item-label-pictures, web-item-sort, web-item-word-box | `en.json`, `ru.json` | text merge only |

#483 and #485 (later, same page) and #580 are sequenced by the orchestrator; #483 modifies R4-S13, which this change does not touch.

## Test runs

Every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`. The full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background; targeted Playwright runs take no lock and use `--workers=2`. The stack is compose project `teachdash-d`, web on 38081 and backend on 38080, never the default ports.

## Engineer must look

- The result word stays "Not correct" / «Неверно» (decision 1 of the engineer); nothing here renames it.
- Existing unit-test fixtures that build `StoredAnswer` literals gain the three new fields, with no assertion change (D9).
- The date is the date only, in the browser time zone: two events on one day cannot be ordered; undo is one options object (D4).
- A re-send drops the verdict and the comment silently: a screen reader hears only "Waiting for the teacher".
- The comment is shown for every result (also an unknown one, D12), also on a changed item; the verdict line also shows on a changed item (D11); rows stay dropped.
- The teacher's results page shows neither verdict nor comment (out of scope).

## Risks / Trade-offs

- [A 2000-character comment at 360 px is about 40 lines] → never clamped; `overflow-wrap: anywhere` and `min-inline-size: 0` keep the box in the column (R6-S7, R7-S2).
- [The Redesign plan lists "the checked result shown three times"] → the verdict line holds no result word (R6-S1).
- [Required fields on `StoredAnswer` break fixtures] → one mechanical edit, `tsc` finds them.
- [The 13px student text is a known review item] → the new lines use `--text-base` like the right-answer lines.

## Migration Plan

Static frontend deploy; no data change, no Flyway migration, no new dependency. Rollback is a revert.

## UI design

### Screens touched

`/student/courses/:courseId/lessons/:lessonId` (student): the result block of an answerable item inside `AnswerFrame` (`.result`, column gap `--space-group`, under the send row, column at most `--reading-width`). The teacher's results page is unchanged.

### Visual plan

- State teacher-checked (free-text, result wrong or correct, `checkedAt`, comment, `commentedAt`): primary = result word (icon + word, 600, success or danger text; unchanged). Secondary = the comment text (`--text-base`, `--color-text`, regular, `--line-height`, `pre-wrap`). Tertiary = verdict line and comment label (muted `--text-base`, regular).
  - Order: [itemChanged note] / result word / verdict line (`--space-adjacent` under the word, starts under the word: `padding-inline-start: calc(var(--icon-size) + var(--space-inline))`) / `AnswerResult` rows / comment box.
  - Comment box: `--color-surface-sunken`, `--radius`, `--space-group` padding, `--space-adjacent` between label and text, full column width, no border, no shadow, no bar.
  - Density: two extra lines plus the box; one box per answer at most.
- State waiting (`unchecked`, no verdict): as today (clock icon + "Waiting for the teacher"); with a comment, the box follows. No verdict line.
- State auto-checked with a comment only (gap fill, `checkedAt` null): result word + rows as today, then the comment box; no verdict line.
- State re-sent: verdict and box gone; the block shows the waiting line or the new result; the old block stays during the send with `aria-busy` and no dimming (R4-S5).
- Comment text: plain text, newlines kept, long words break (`overflow-wrap: anywhere`), no clamp; 360 px: the box fills the column (`--space-group` gutters), no horizontal scroll, a 2000-unit comment scrolls with the page.
- Russian: longer lines wrap under the word offset; the date «23 декабря 2026 г.» wraps as text.
- Tokens: all reused (`--color-text`, `--color-text-muted`, `--color-surface-sunken`, `--radius`, `--space-adjacent`, `--space-group`, `--space-inline`, `--icon-size`, `--text-base`, `--line-height`, `--weight-regular`); new tokens: none, because every value has an existing token (muted on sunken 6.0:1, text on sunken 14.3:1). Hover, focus and active: none (static text, no control).
- Components: `src/ui/TeacherComment` (new), `ResultLine` (optional `checkedAt`), nothing else touched.

### Shot list

Desktop 1280x800, `en`, student account, real or mocked lesson with free-text and gap-fill items:

1. Full screen: the lesson page with three answered items: free-text "Not correct" with verdict line and a two-line comment; free-text "Correct" with verdict line and no comment; free-text waiting. Reason: hierarchy and alignment of the verdict line under the word across states on one screen.
2. Full screen: the lesson page with a gap-fill item (rows, result "Not correct", no verdict line) with a comment-only box under the rows. Reason: the order rows then comment, and the auto-checked case.
3. Crop (element): the result block of a teacher-checked answer with a long multi-line comment (about 12 lines, at least one paragraph longer than the column so it wraps, and one word of about 100 letters that must break). Reason: wrapping and box padding.
4. Crop (element): the waiting state with a comment (no verdict line). Reason: comment on a waiting answer.
1b. Crop (element): the result block of a free-text "Correct" answer with the verdict line and no comment. Reason: shot 1 cannot hold three free-text items with their text boxes in 800 px (D14), so this state gets its own crop.
4b. Crop (element): a changed item (D11): the changed-item note, the result word, the verdict line and the comment box, with no rows. Reason: a new layout of `AnswerFrame` (visual-reviewer-1 F2, D15).
4c. Crop (element): an answer with an unknown result and a comment (D12): the comment box alone, with no result line and no verdict line. Reason: a new layout of `AnswerFrame` (visual-reviewer-1 F2, D15).
5. Crop "before" (element): the result block of a teacher-checked free-text answer as `main` shows it today (word only). Reason: the look of this block changes.

No Russian or 360 shots (phone Playwright assertions and the live check cover them). More shots only with a written reason.

### Live-check items

- `/student/courses/<id>/lessons/<id>`, student, `ru`, 360 px: a free-text answer with a verdict and a comment of 2000 characters with newlines, an emoji and a 60-letter word without spaces; no horizontal scroll, nothing clipped, last row clear of the tab bar. Not a shot: phone and other locales are not shot.
- Same page, `en`, 360 px and 200% zoom: verdict line and box wrap; the box does not widen the column.
- Same page, `ru` and `en`, desktop: browser time zone far from UTC (e.g. Pacific/Auckland) with a `checkedAt` just before midnight UTC: the date shown is the local date, as on the course page. Not a shot: zone dependent.
- Same page, student, real backend: teacher sets a verdict and a comment, student re-sends: the block loses both and reads "Waiting for the teacher"; a screen reader (VoiceOver or NVDA) announces the result word once and reads result word, verdict line, comment label, comment text in this order.
- Keyboard: Tab order of the page unchanged (no new stop in the block); Shift+Tab back from "Send" never lands in the block.
- Gap fill with a teacher comment only, `ru` and `en`: no "Checked by your teacher" line; comment box under the rows. Not a shot: variant of the shot list state.
- A `checkedAt` or `commentedAt` the backend never sends (invalid string) is covered by a unit test, not a live check.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- Precedence: spec > design-code > project-rules > visual-criteria > vendored (`index.md#Precedence`).
- Tokens only; no raw colour, px or rem; a font is one `var(...)`; pages import no CSS and set no `className`, they use `src/ui/` components; reuse an existing token first, a new one is role-named and listed in "UI design" (`project-rules.md#Base rules`, C3, C5).
- One `--radius`, shadow on overlays only, no card around everything; a box is a surface fill plus a divider (`design-code.md#Space and shape`, C21). The 3px bar is reserved for current place and selected, never decoration (`design-code.md#Direction`).
- Status is never colour alone: icon and word (`design-code.md#Direction`; `#Colour use`). Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral) (`design-code.md#Components/Lesson and homework (student)`). The accent is never for status.
- Type: body `--text-base`; student reading text `--text-reading`; never below `--text-small`; "student content is never small"; labels 600; sentence case; paragraphs `text-wrap: pretty` (`design-code.md#Type`). The 13px student text is a known review item (`design-code.md#Redesign plan`, #134/#135 line).
- Space by role: `--space-adjacent` inside a thing, `--space-group` inside a group, `--space-block` between blocks; parents lay out with `gap` (`design-code.md#Space and shape`).
- Colour pairs: text and muted text pass 4.5:1 on surface, background, sunken, rail (`design-code.md#Colour use`); `--color-surface-sunken` is for hover fill and read-only boxes (`design-code.md#Tokens/Colour`).
- Never truncate body text or user content; wrap with `overflow-wrap: anywhere`, flex children `min-width: 0` (`checklist.md#Content Handling`, `refactoring-ui-patterns.md#Text wrapping and truncation`); Russian runs 20 to 40 percent longer, layouts absorb it by wrapping (`design-code.md#Layout and screens`).
- Dates: `Intl.DateTimeFormat`, never a hard-coded format (`checklist.md#Locale & i18n`). All copy through i18n; en curly quotes, ru «» (C11); `…` not `...`; Russian: formal «вы», «учитель», always ё, U+00A0 after a one-letter word (`design-code.md#Copy and languages`).
- Copy is neutral, sentence case, second person, no apologies (C1, C10); no middle-dot meta strings, no "WORD — fragment" labels (`frontend-design-principles.md#Process`).
- Native elements first; no ARIA where HTML does it (`accessibility.md#ARIA usage`); no key handler on a `<button>` (C7); icons that carry no information are `aria-hidden` (`design-code.md#Accessibility`).
- Live regions: a success or neutral message needs a region present before its text changes; one `role="status"`; do not add competing live regions (`accessibility-patterns.md#Live regions and notifications`, `StatusMessage.tsx` comment, ui-ux-pro-max "Contextual Live Badge Updates").
- Headings hierarchical (`checklist.md#Accessibility`); an item title is an `h3` (`ui/LessonItem.tsx`).
- Target size floor 24 CSS px; reflow at 320 CSS px; 360 px is proven by phone Playwright assertions and the live check, desktop only is shot (`accessibility.md#Testing checklist`, `index.md#Visual sources` note).
- Focus not obscured: the fixed phone tab bar reserves its height (`design-code.md#Accessibility`, `scroll-padding-bottom`).
- Reduced motion keeps state feedback; no motion is added here (C6).
- Hierarchy by size, weight and colour, one primary per group; check in grayscale first (`refactoring-ui.md#1. Visual hierarchy`, `visual-criteria.md#1. Hierarchy`).
- Self-critique before the code gate: squint test, reading order equals DOM order, density equal to comparable screens (`visual-layout.md#Layout assessment`, `visual-criteria.md#6. Density`).
