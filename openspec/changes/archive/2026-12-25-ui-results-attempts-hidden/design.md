# Design

## Context

The teacher's answers endpoint sends `teacherOnly`, `attempts` and `maxAttempts` with every entry (`answers` R9): `teacherOnly` and `maxAttempts` are the item's current values (`maxAttempts` null without a limit), `attempts` counts the stored submits, also without a limit. `api/studentResults.ts` drops all three. `ui/AnswerResultItem.tsx` draws one entry and `pages/StudentResultsPage.tsx` is its only production caller. #486 is merged: the key `items.hidden.label` and a text-only `StatusBadge` with `wrapLabelOnNarrow` exist. Draft PR #1097 edits the same files (compared at `4c31cf6cc`).

## Goals / Non-Goals

**Goals:** two texts in an entry, with the smallest hunks in the shared files; an entry without a limit and not hidden renders the same DOM as today.

**Non-Goals:** see proposal "Out of scope". No change to `StatusBadge`, `ResultLine`, `Section` or the item types.

## Decisions

### 1. Parser

`StudentResult` gains `attempts: number | null`, `maxAttempts: number | null`, `teacherOnly: boolean`. One local helper in `api/studentResults.ts` returns the value when `typeof value === 'number' && Number.isInteger(value) && value > 0`, else `null`; `teacherOnly` is `entry.teacherOnly === true`. Added lines only.

### 2. Component API

`AnswerResultItem` gains three optional props, `attempts?: number | null`, `maxAttempts?: number | null`, `teacherOnly?: boolean`. Optional, so its test callers do not change. `Body` is not touched. The page passes the three fields by name, as it passes the others.

The badge and the line stand outside `ResultLine` (shared with the student's pages) and outside `ItemBoundary`, so they stay when the type draws nothing or throws.

Order in `.body`:

1. if `teacherOnly`: `<div className={styles.marker}>` holding `<StatusBadge tone="neutral" wrapLabelOnNarrow>{t('items.hidden.label')}</StatusBadge>`;
2. if both numbers are present: `<div className={styles.result}>` holding `<ResultLine>` and `<p className={styles.attempts}>`; otherwise `<ResultLine>` alone, as today. No empty wrapper, which would add a grid gap, also for an unknown result;
3. the item boundary, unchanged.

### 3. CSS (`ui/AnswerResultItem.module.css`, added rules only)

- `.marker { display: flex; align-items: flex-start; }`: a block wrapper, so the `.body` grid stretches the wrapper and not the badge; a flex box adds no line gap under the inline badge.
- `.result { display: flex; flex-direction: column; gap: var(--space-adjacent); }`, as `ResultLine`'s `.group`.
- `.attempts`: `margin: 0; padding-inline-start: calc(var(--icon-size) + var(--space-inline)); color: var(--color-text-muted); font-size: var(--text-base); font-weight: var(--weight-regular); line-height: var(--line-height); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; text-wrap: pretty;`, so it starts under the result word, as `.verdict`.

Alternative rejected: the line inside `ResultLine` (it would reach the student's pages and vanish with an unknown result).

### 4. Files and hunks

| File | Hunk |
|---|---|
| `frontend/src/api/studentResults.ts` | the helper, three type fields, three lines in `toResult` |
| `frontend/src/ui/AnswerResultItem.tsx` | imports `StatusBadge`; three props; the JSX of decision 2 |
| `frontend/src/ui/AnswerResultItem.module.css` | three rules |
| `frontend/src/pages/StudentResultsPage.tsx` | three attributes on the `AnswerResultItem` call |
| `frontend/src/i18n/en.json`, `ru.json` | `lessonResults.attempts`, placed after `titleFallback`, away from the line #1097 changes |
| `frontend/src/api/studentResults.test.ts` | the three fields in the expected objects |
| `frontend/e2e/studentSetup.ts` | `widenText`, beside `expectNoSideScroll`, exported |
| `frontend/e2e/itemTeacherOnly.spec.ts` | its local `widenText` removed and imported |
| new `frontend/src/pages/StudentResultsPageAttempts.test.tsx` | R15-S5 (parser and page) |
| new `frontend/src/ui/AnswerResultItemAttempts.test.tsx` | R15-S6 |
| new `frontend/e2e/studentResultsAttempts.spec.ts` | R15-S1 to S4, R16-S1 to S3 |

The new e2e file seeds with `seedStudent`, sends answers with `putAnswer` and `putTextAnswer`, logs in as the teacher and opens the results address. `Seeded` has no part ids, so the file reads them from `GET /api/teacher/courses/{c}/lessons/{l}/parts`, then sends `PUT`/`DELETE` on `.../parts/{p}/items/{i}/attempts` (`{maxAttempts}`, 1 to 10) and `.../teacher-only`, with `csrf` of `itemSetup.ts`. It keeps its own small helpers rather than moving the local ones of `studentResults.spec.ts`, which #1097 edits.

### 5. Overlap with #1097

#1097 adds `itemId` and `children` to `AnswerResultItem`, moves the heading to `itemHeading`, gives the `h2` an `id` with `tabIndex={-1}` (a focus target, not a tab stop), adds review fields to the parser and rewrites the page's `AnswerResultItem` call. Its controls are `children` after the answer, so the order is: heading, badge, result line, attempts line, answer, its controls. Conflicts are textual; the second to merge keeps both.

## Risks / Trade-offs

- [#493 forgets the optional props and shows neither text] -> logged in proposal "Decisions to check".
- [A teacher reads "Attempts: 2 of 1" as a fault] -> it is a lowered limit or a homework redo; shown as sent (R15-S4).
- [The wider fonts of Linux break a layout check] -> R16-S2 compares boxes with no fixed width and no line count. It proves wrapping by containment with 1em letter spacing at 320 (without `wrapLabelOnNarrow` the badge leaves the column), and measures the badge's width only at 1280 px, against its own words plus its paddings.
- [A stale page] -> the values are those of the load; a reload shows the current ones, and so does #1097's re-read after a review write.

## UI design

Source: `.agents/reports/ui-results-attempts-hidden/frontend-researcher-1.md`, corrected for #486 (text badge, existing key, wrapping allowed).

### Screens touched

The teacher's results page of one student's lesson (`/teacher/courses/{c}/students/{s}/lessons/{l}`).

### Layout (desktop and 360 px)

One column of `--reading-width`, the same at 1280 and 360. An entry: `h2` title; badge (only if hidden); result group (result line, attempts line); the type's answer rows. A long title wraps above the badge. Below 64rem the badge's words wrap if they do not fit.

### States per screen

Loading, empty, load error and not found: unchanged (R5). Disabled and success: none, the page adds no control. Entry states: hidden and limited (badge, result, attempts); limit only (result, attempts); hidden only (badge, result); neither (as today); unknown result (no result line, the attempts line still shows).

### Copy

| Key | en | ru |
|---|---|---|
| `items.hidden.label` (existing) | Hidden from students | Скрыт от учеников |
| `lessonResults.attempts` (new) | Attempts: {{used, number}} of {{max, number}} | Попытки: {{used, number}} из {{max, number}} |

### A11y

Nothing focusable; the tab order is unchanged; no live region, the data arrives with the page. Badge and line are plain text with no `role` or `aria-label`; reading order is title, marker, result, attempts. The UI language, no course `lang`.

### Components and tokens

Reused: `StatusBadge` (neutral, no icon, `wrapLabelOnNarrow`), `ResultLine` (unchanged). New components: none. Tokens: `--space-adjacent`, `--space-inline`, `--space-group`, `--icon-size`, `--text-base`, `--text-small` (in the badge), `--weight-regular`, `--line-height`, `--color-text-muted`. New tokens: none.

### Visual plan

- Primary: title and result line. Secondary: the sent answer. Tertiary: badge and attempts line.
- Badge: neutral, text only; gap to the next block is the `.body` gap (`--space-group`); not stretched.
- Result group: `--space-adjacent` apart; the attempts line is muted, regular weight, indented under the result word; no icon, not a badge.
- Density: one extra line per limited entry, one per hidden entry; no box, divider or bar.

### Live-check items

- `/teacher/courses/{c}/students/{s}/lessons/{l}`, teacher, `ru`, 360 px: a hidden and limited entry with a long title; badge inside the column, no side scroll (a phone is not shot).
- Same, `ru` and `en`, 1280 and 360: «Попытки: 2 из 3» aligned under the result word.
- Same, 320 px, `ru`: the badge does not overflow (width not shot).
- Same, `en`, screen reader: order title, "Hidden from students", result, "Attempts: 2 of 3" (not visible in a shot).
- Same, the teacher lowers the limit below the count and reloads: "Attempts: 2 of 1" (covered by a test, not shot).
- `/student/courses/{c}/lessons/{l}`, a student of the course: no new text, no change of look.
- Results page, UI `ru` with an `en` course: badge and line in the UI language.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

The badge departs from the two "icon and word" rules below and wraps below 64rem (#486 D29, D32).

- design-code.md#Direction: "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- design-code.md#Components/Badge: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600, padding `--space-adjacent` by `--space-inline`, `--radius`, no wrapping. Tones: neutral, success, danger".
- design-code.md#Type: "Never below `--text-small`."; "Hierarchy comes from size, weight and colour, never a second typeface".
- design-code.md#Space and shape: "`--space-adjacent` inside a thing, `--space-inline` between siblings on a line, `--space-group` inside a group"; "Parents lay children out with `gap`; components do not carry outer margins."
- design-code.md#Components/Lesson and homework (student): "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral)."
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- design-code.md#Copy and languages: "UI copy is neutral, sentence case, second person, no apologies"; "Always write ё."; "Labels are not shortened to fit".
- design-code.md#Accessibility: "Icons that carry no information are `aria-hidden`."; "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language".
- project-rules.md#Base rules: "All colours, fonts, sizes, spacing, radii and shadows are tokens"; pages "import no CSS and set no `className`".
- refactoring-ui.md#1. Visual hierarchy: "Labels are secondary: form labels, table headers and metadata support the data, not compete with it".
- refactoring-ui.md#3. Typography: "Hints and metadata | `--text-base`, `--color-text-muted`".
- critique-rubric.md#4. Consistency and standards: "the same words for the same things throughout".
- checklist.md#Content Handling: "User-generated content: anticipate short, average, and very long inputs".
- visual-criteria.md#6. Density: "Does the screen show only what the task needs, with nothing that could be removed?"

### Shot list (1280x800)

1. Full: the results page, `en`: a hidden written answer (waiting), a limited gap-fill with "Attempts: 2 of 3", a plain entry. Reason: the three kinds of entry together.
2. Crop: one entry both hidden and limited, wrong (badge, result, attempts, rows). Reason: the full order and alignment.
3. Before crop: the same entry on `main`. Reason: the look changes.

More full screens are not needed: the other states of the page do not change. Not shot: an entry with an unknown result and one whose type draws nothing or throws, as the backend cannot produce an unknown result and these states need stubs; R15-S6 covers them.
