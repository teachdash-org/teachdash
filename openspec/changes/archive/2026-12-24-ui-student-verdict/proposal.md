# Proposal: ui-student-verdict (#482)

## Clarifications

The run was unattended.

Engineer's decisions (the engineer's own answer of 2026-12-23, "Всё по рекомендациям", to the main agent's batch):

1. The result word stays "Not correct" / «Неверно» everywhere; no existing string or test changes for that word.
2. #483 (a later change) will modify `web-student-content` R4-S13 for locked items: this change does not touch R4-S13 or the `locked` handling.
3. No new dependency and no design-token, radius or shadow change: dates go through `Intl.DateTimeFormat` as existing pages do (`JoinLinkPanel.tsx`, `CoursePage.tsx`).

Decisions by the main agent on the engineer's delegation (unattended run; each is the `frontend-researcher-1` recommendation):

- **D1 Verdict line.** A muted `--text-base` paragraph under the result word, starting where the word starts (R5-S9 offset). Undo: a style change.
- **D2 Comment block.** A sunken box (`--color-surface-sunken`, `--radius`, `--space-group` padding) with a label line and the text in `--color-text`; no 3px bar. Undo: deleting the box CSS gives the unboxed variant.
- **D3 Copy** (keys under `studentLesson.review`): `checked` "Checked by your teacher" / «Проверено учителем»; `checkedOn` "Checked by your teacher on {{date}}" / «Проверено учителем: {{date}}»; `comment` "Comment from your teacher" / «Комментарий учителя»; `commentOn` "Comment from your teacher on {{date}}" / «Комментарий учителя от {{date}}». Neutral tone.
- **D4 Date.** `Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'long' })` in the browser time zone, as `CoursePage`. Undo: add a time to the options.
- **D5 States.** The verdict line shows only when the result is correct or wrong AND `checkedAt` is a non-empty string (auto-checked answers have null: no line; a stray `checkedAt` on `unchecked`: no line); an unparseable date string shows the line without the date; a non-string `checkedAt` parses to null (no line). The comment shows for any result, also an unknown one and also when the item changed (R5-S5; the rows stay dropped); the verdict line also shows on a changed item (D11); a blank or whitespace-only comment shows nothing; a null or unparseable `commentedAt` drops only the date. After a new send the re-read answer has no verdict and no comment (backend rule), so both are gone and the row shows waiting or the new result.
- **D6 Wrapping.** The comment keeps line breaks (`pre-wrap`) and wraps long words (`overflow-wrap: anywhere`), no clamp, plain text (no Markdown, no links), no `lang` attribute.
- **D7 a11y.** No new tab stop, no heading, no ARIA role, no new live region (the existing result announcement covers a re-send); reading order: result word, verdict line, rows, comment.
- **D8 Components.** `ResultLine` gets an optional `checkedAt`; a new presentational `src/ui/TeacherComment`; prop names follow the `previous` names of `answers` R22 so the homework page (#495) and #580's "Earlier check" can compose them. `previous` is NOT shown in this change.
- **D9 Test fixtures.** Existing unit-test fixtures that build `StoredAnswer` literals may gain the new fields, with no assertion change (listed in design.md "Engineer must look").
- **D10 End-to-end test.** The e2e uses a free-text answer with the verdict and comment set through the teacher endpoints; the expected date is computed in the test with the same `Intl.DateTimeFormat` options in the browser's time zone.
- **D11 Verdict line on a changed item** (fix round 1, same delegation). On a changed item (`itemChanged` true) with `checkedAt` set and the result correct or wrong, the verdict line shows, as the comment does; the rows stay dropped (R5-S5). Undo: hide the line on a changed item.
- **D12 Comment on an unknown result** (fix round 1, same delegation). A comment on an answer with an unknown `result` shows the comment box and no verdict line. Undo: hide the box.
- **D13 Proof of looks** (fix round 1). The colour, weight, offset, fill, radius and padding of R6-S1 and R6-S2 are proven in Playwright, as R5-S1 and R5-S9 are; Vitest keeps text and presence. Undo: cut them from the THEN of R6-S1 and R6-S2.
- **D14 Shot 1 split** (code phase, same delegation). Shot 1 cannot show three free-text items with their text boxes in 800 px, so it shows the first item (wrong, verdict line, two-line comment) and crop 1b shows the "Correct" answer with the verdict line and no comment; the waiting state is shot 4. Undo: drop crop 1b.
- **D15 Review round 1 fixes** (code phase, same delegation). Shot 3 is retaken with a paragraph longer than the column and a word of about 100 letters, and crops 4b (changed item) and 4c (unknown result with a comment) are added (visual-reviewer-1 F1, F2). The R7-S3 Vitest test sends for real and counts live regions before cleanup (code-gate-reviewer-1 F1). The date tests this change adds no longer depend on the machine time zone (code-gate-reviewer-1 F2, the part in this change's own tests); the shared Vitest time-zone pin and `CourseStudents.test.tsx` went to #911 as a comment. Undo: revert the fix commit.

### Research

One angle: `frontend-researcher-1` (`.agents/reports/ui-student-verdict/frontend-researcher-1.md`). Conclusion: the result block lives in `frontend/src/ui/AnswerFrame.tsx`; answers come from `listAnswers` in `frontend/src/api/studentLessons.ts`, whose `StoredAnswer` does not parse `checkedAt`, `comment` and `commentedAt` yet (backend `answers` R8, R11, R13); `StudentResultsPage` is the teacher's page and offers nothing to reuse except `ResultLine`. Two ADDED requirements fit; R4 and R5 stay as on `main` (R5-S1, S5, S7, S9 stay true).

## Why

The teacher's verdict and comment on a free-text answer exist in the backend (`answers` R11, R13) but the student's lesson page shows only the result word. The student cannot see that a person checked the answer, when, or what the teacher wrote (#482).

## What Changes

- The API client reads `checkedAt`, `comment` and `commentedAt` of each answer.
- A teacher-checked correct or wrong result shows a muted line "Checked by your teacher on <date>" under the result word.
- The teacher's comment shows in a box at the end of the result block, with its date, for any result.
- Russian copy, phone widths and keyboard order for both (new R7).
- Out of the picture: nothing in the result word, the rows, the note or the send flow changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-student-content`: ADDED R6 (the teacher's verdict and comment on the result), ADDED R7 (in Russian, on phones and by keyboard). No MODIFIED requirement.

## Out of scope

- The teacher-side display of verdict and comment (answers R9): one line for an existing teacher-results issue, not a new one.
- `previous` (answers R21, R22): shown by #495 and #580.
- `locked` and web-student-content R4-S13 (#483).
- Backend, API, auth, design files, tokens and dependencies.

## Impact

`frontend/src`: `api/studentLessons.ts`, `ui/ResultLine.tsx`, new `ui/TeacherComment.tsx` and `.module.css`, `ui/AnswerFrame.tsx`, `i18n/en.json` and `ru.json` (four keys), their tests, one Playwright spec. Open PRs #935 (web-client) and #932 (web-client, web-content-items, web-item-label-pictures, web-item-sort, web-item-word-box) share no requirement with this change.
