# Proposal: ui-results-attempts-hidden (#597)

## Clarifications

Unattended run. The engineer delegated the gates and the questions of this issue to the main agent. Q1-Q8 and O1-O3 are the questions of `frontend-researcher-1`.

Decisions 1-11 are **decided by the main agent on the engineer's delegation**. Decision 11 replaces the icon in decision 1.

1. Q1, Q2: the marker stands under the h2, before the result. It is the same neutral badge, icon and key (`items.hidden.label`) as in #486, which is built first; this change reuses them and creates no second copy. If #486 is parked, this change creates them.
2. Q3: the attempts are a muted line under the result word.
3. Q4: "Attempts: {{used}} of {{max}}" / «Попытки: {{used}} из {{max}}», no plural forms.
4. Q5: a number above the limit (a lowered limit, a homework redo) is shown as the server sends it.
5. Q6: the line shows whenever there is a limit, also for a correct answer. No limit: no line.
6. Q7, Q8: no new state, focus stop or ARIA; the texts wrap at 360 CSS px.
7. O1, "Engineer must look": the issue says that #493 and #481 get the line and the marker without a change. That is not so: the #493 endpoint sends the fields only for answered items and its screen must pass the new props; the rows of the #481 list do not have the fields. Log it in the PR.
8. O2: do not wait for #1047. It modifies R6 of `web-course-students`; this change only adds R15 and R16. Shared test and i18n files: minimal edits. Compare again before the spec, the code and the merge.
9. O3: the `design-code.md` text goes only into the PR block "Decisions to check"; the file is not edited.
10. Update 2026-12-25 (main 906a08162): #1047 is merged. Andrei's draft PR #1097 (ui-answer-review, #481) now edits the same files (`api/studentResults.ts`, `ui/AnswerResultItem.tsx`, their tests, `e2e/studentResults.spec.ts`, en/ru) and adds web-course-students R7 and following. Other requirements, so #597 goes on: smallest possible hunks, no moved or renamed code, own new test files where possible. #1097 puts verdict buttons and comments after the answer; the attempts line stays directly under the result line, so the two do not compete. Compare again before the spec, the code and the merge, and name the overlap in "Decisions to check".
11. The badge is text only (#486 D29), with the key `items.hidden.label`; no `eye-off` icon (replaces "icon" in decision 1).

Decisions 12-19 are **decided in the unattended run** (orchestrator, easiest to undo).

12. The badge passes `wrapLabelOnNarrow` and stands in a block wrapper in `AnswerResultItem`, so the grid does not stretch it; no change to `StatusBadge`.
13. The attempts line is outside `ResultLine` and outside the item boundary. `ResultLine` is shared with the student's pages and is not touched. The line and the badge stay when the type is unknown, draws nothing or throws, and when the result is unknown.
14. The parser gives `attempts: number | null`, `maxAttempts: number | null` (positive integers only, else null) and `teacherOnly: boolean` (only `true` is true). The line shows only when both numbers are present.
15. Numbers go through i18next `{{used, number}}` and `{{max, number}}` as other counts do. Key `lessonResults.attempts`.
16. No scenario says that the student's page never shows attempts: #596 will show them there in its own form. That this change adds nothing to the student's view follows from 13 and from the unchanged student tests.
17. The props of `AnswerResultItem` are optional, so the six test files of item types, some of them in other people's PRs, do not change.
18. `widenText` of `e2e/itemTeacherOnly.spec.ts` moves to `e2e/studentSetup.ts` beside `expectNoSideScroll`, and both specs import it. New e2e tests go to a new file, `e2e/studentResultsAttempts.spec.ts`; new Vitest cases to new files.
19. With widened text only the badge and the line are checked against the column; the check for side scroll of the whole page runs with normal text, because the frame of the page is not part of this change.
20. (decided in the unattended run) The claim that the texts wrap when they do not fit stays, and R16-S2 proves it: with 1em letter spacing at 320 the words cannot fit on one line with any font, so the containment check fails without `wrapLabelOnNarrow`. That the badge is not stretched is measured only at a 1280 px window, where the words fit on one line with any font. Reason: at the normal and the 0.2em spacing neither text wraps, so those checks alone would pass without the wrapping.

Research angles (agreed by the main agent on the delegation):

- frontend-researcher-1, the two texts on the results page, their place, look, copy and layout: the backend on main already sends `attempts`, `maxAttempts` and `teacherOnly`; the frontend parser drops them. The change is the parser and `AnswerResultItem`. Only the results page shows the entry today. Its text on an icon and on a key to create predates #486 (decision 11).

## Why

The teacher reads a student's answers but sees neither how many attempts a limited item has taken nor that an item is hidden from students now. The backend already sends both (#427, #430).

## What Changes

- An entry of the results page whose item is hidden gets the neutral text badge "Hidden from students" under its heading.
- An entry whose item has an attempt limit gets the muted line "Attempts: n of N" under its result line.
- Strings in `en` and `ru`; the badge reuses `items.hidden.label`.
- Other entries look as before. Nothing is added to the student's pages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-course-students`: ADDED R15 (attempts used and the hidden marker in an entry) and R16 (in Russian, on phones and by keyboard). R5 and R6 are not modified (#1097 modifies them).

## Impact

- Frontend only: `api/studentResults.ts`, `ui/AnswerResultItem.tsx` and its CSS, `pages/StudentResultsPage.tsx`, `i18n/en.json` and `ru.json`. No backend, API, migration, dependency or token change.
- Existing tests that change, two, no assertion removed or weakened:
  - `frontend/src/api/studentResults.test.ts`: the expected objects of the `toEqual` of the fallback test gain `attempts: null`, `maxAttempts: null` and `teacherOnly: false`.
  - `frontend/e2e/itemTeacherOnly.spec.ts`: `widenText` moves to `e2e/studentSetup.ts` and is imported; no assertion changes.
- No other test compares a whole parsed entry, and the other stubbed or real entries have no limit and are not hidden, so whole-text checks of an entry (`web-course-students` R6-S2 and R6-S7) stay true.
- Open PR #1097 edits the same files (see "Decisions to check").

## Out of scope

- The homework review screen (#493) and the "To check" list (#481).
- Attempts on the student's pages (#596).
- Changing a limit or the hidden flag from this page.
- Any backend change.

## Decisions to check

### Engineer must look

- **The issue's text about #493 and #481 is wrong.** It says they get the line and the marker without a change. The #493 screen is not built; its endpoint sends the fields only for answered items (so an unanswered hidden item gets no marker there), and the screen gets the texts only if it reads the fields and passes the new, optional props. The rows of the #481 list lack the fields. Options: log it, or widen this change. Choice: log it, with no comment on those issues. Undo: nothing to undo. Report: `.agents/reports/ui-results-attempts-hidden/frontend-researcher-1.md`.
- **The badge is text only**, against design-code Badge ("Icon + word"), as in #486 (its D29): the icon table has no fitting icon. Undo: add an icon to the table and pass it to the badge.
- **Overlap with #1097** (draft, same files): the `StudentResult` type and `toResult`; the props and the `ResultLine` area of `AnswerResultItem`; its call in `StudentResultsPage`; the `toEqual` objects of `studentResults.test.ts`; `lessonResults` in `en`/`ru`. Who merges second merges `main` and keeps both. With both, an entry reads: heading, badge, result line, attempts line, answer, then #1097's controls.

### Routine

- Numbers above the limit are shown as sent ("Attempts: 2 of 1"), not clamped (decision 4). Undo: clamp in the component.
- The line shows also for a correct answer (decision 5).
- The badge wraps below 64rem when its words do not fit (decision 12).
- A number that is not a positive integer, or a `teacherOnly` that is not `true`, shows nothing and no error (decision 14).
- The two existing tests under Impact change (decision 18).
- Proposed `design-code.md` text, not added; append to `#Components/Badge`: "On the teacher's results page an entry of a hidden item carries the neutral badge \"Hidden from students\" (ru «Скрыт от учеников»), text only, under its heading; an entry with an attempt limit has the muted line \"Attempts: n of N\" under its result."
