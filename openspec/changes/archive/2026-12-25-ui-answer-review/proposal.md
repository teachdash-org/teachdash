# Review answers on the teacher's results page

Issue #481. Frontend only.

## Clarifications

Run: unattended. The spec gate, the code gate, the archived tick and all questions are
delegated to the main agent.

### The engineer's answers of 2026-12-24

- E1. No edit under `.agents/design/`. If the design code contradicts the issue, follow the
  issue and log it under "Engineer must look".
- E2. No new dependency: reuse the audio player and photo viewer of #479 and #480.
- E3. No new design token, no changed token, radius or shadow. If not buildable from existing
  tokens: QUESTION, the issue parks.

### Decided by the main agent on the engineer's delegation

Options and reasons: the frontend research, same Q numbers. Modified requirements are only
`web-course-students` R5 and R6 (no open pull request touches them; checked 2026-12-25).
`web-client` R36 and R49 are obeyed, not modified. Added: R7, R8, R9, R10.

- D1 (Q1). Three action buttons in the row: "Mark correct", "Mark not correct" (secondary) and
  "Take back verdict" (muted, only when `checkedAt` is not null). The state is the existing
  result line. Both mark buttons stay when a verdict is set; pressing the one already set sends
  the PUT again (`answers` R10 allows it, renews `checkedAt`). The buttons are shown exactly
  when `result` is `unchecked` or `checkedAt` is not null (the issue's data rule; the UI holds
  no list of types). No confirmation for take back.
- D2 (Q2). Row order: `h2`, result line, `AnswerResult`, verdict buttons, row status, comment
  block. The controls live outside the item boundary, so a failing or missing `AnswerResult`
  keeps them. Per-type `AnswerResult` components are shared with students and get nothing
  teacher-only. The student wording ("Checked by your teacher", "Comment from your teacher") is
  never shown to the teacher.
- D3 (Q3). Pending: words unchanged, the row's verdict and comment actions `aria-disabled` (not
  natively disabled), focus stays, presses ignored, a polite live line "Saving…" then "Saved.";
  failure is an alert in the row. After take back focus goes to "Mark correct" (its button is
  gone). Departs from `design-code.md` "States"; precedent R3-S6. No focus move when the teacher
  moved focus meanwhile. **Engineer must look** (D25).
- D4 (Q4). One request at a time per row (verdict and comment share it); other rows stay usable.
  The row is pending until the re-read that follows its 204 ends. A newer re-read replaces an
  older one and serves every row that waits; an old answer never overwrites a newer one.
- D5 (Q5). Comment: saved text in the existing box with a teacher-side label and date, muted
  "Edit comment" and "Remove comment"; without one a quiet "Add comment". The inline editor
  replaces the block; several rows may be open. Line breaks shown as typed. No autosave (each
  save notifies the student). Focus: to the field on open; to "Edit comment" after a save; to the
  button that opened it after Cancel.
- D6 (Q6). No client check, "Save" always enabled, the backend's 400 under the field, counter
  "n of 2,000" (UTF-16 units), no `maxLength`. Text sent exactly as typed.
- D7 (Q7). "Remove comment" asks first in a dialog (safe choice first). The issue says saving and
  failure show in the row, while the design code keeps a dialog's request error in the dialog: by
  E1 the issue wins, so confirming closes the dialog at once and "Saving…", "Saved." and the
  failure show in the row. Focus returns to "Remove comment", and after success goes to "Add
  comment". **Engineer must look.**
- D8 (Q8). Unsaved text: Cancel with changed text, and in-app leaving (back link, title-bar back
  button, "To check" links to another lesson, rail, menu) ask "Discard changes?" with a body of
  its own; reload and tab close get the browser prompt; browser Back is not covered (existing
  #666). A same-lesson link does not ask. Text equal to the saved one is not unsaved.
- D9 (Q9). `ANSWER_CHANGED`: alert "The student sent a new answer" in that row and the answers
  and list are read again (there is no single-row GET); an open draft stays, focus stays, the next
  Save uses the new `submittedAt`. Nothing is re-sent automatically. If that re-read fails, the
  alert stays with "The answers could not be reloaded." and "Try again".
- D10 (Q10). 404 on a PUT or DELETE: read again; a 404 there is the page's not-found state
  (R5-S7); the row gone gives the page alert "This answer no longer exists. The list has been
  updated." and focus on the `h1` (an open draft of that row is lost); row still there gives the
  generic error in the row. 401 is the session-ended flow. Any other failure (403, 409
  `ANSWER_AUTO_CHECKED`, 413, 500, network) gives the translated or generic error in the row,
  nothing changed, text kept. 204 then a failed re-read: "Your change is saved, but the answers
  could not be reloaded." and "Try again", which only reads. A re-read never sets the page to
  "Loading…", never blanks it and never loses another row's draft (rows keyed by `itemId`).
- D11 (Q11). "To check" is an `h2` section between the `h1` and the items, always there when the
  results are shown, also with "No answers yet.". It lists every entry of the endpoint (this
  student, this course, all lessons), oldest first, with the existing `List`/`ListItem`: item
  title (else the type's catalogue name) as link, lesson title, sent date. Count line "Answers to
  check in this course: n"; at 200 entries (the endpoint's cap) "Answers to check in this course:
  200 or more. The oldest 200 are shown.". Empty: "Nothing to check.". The scope "in this course"
  is the endpoint's (`answers` R14).
- D12 (Q12). A link's `href` is always the real address
  `/teacher/courses/c/students/s/lessons/l#answer-<itemId>` with the state `{lessonTitle,
  studentName (when known), userId}` (`web-client` R49). Same lesson, plain click: no navigation
  and no history entry, focus and scroll to that item's `h2`. Other lesson: navigation; the frame
  focuses the `h1` (`web-client` R36), and once the answers are shown focus goes to the item's
  `h2` only if it is still on the `h1`. A first load (pasted address, new tab) scrolls to the item
  and moves no focus (R36-S17). Missing target: nothing happens, no error. Modified clicks are
  the browser's.
- D13 (Q13). The list is fetched together with the answers under the one "Loading…"; its failure
  shows an error with "Try again" in the section while the results stay; its 404 is the page's
  not-found state (one alert, R49-S1); its 401 is the session end. Page failed or not found: no
  section. It is read again after every verdict, take back, `ANSWER_CHANGED` and 404 (a comment
  does not change the list, but the same re-read serves it).
- D14. `previous` and `itemChanged` stay unshown: the issue names neither (R6-S6 keeps that
  part).
- D15. The statement "leaves the heading and the result line only" in `web-item-free-text` R6,
  `web-item-voice-recording` R4-S3 and `web-item-photo-answer` R4-S4 is about what `AnswerResult`
  draws; the R6 text says so and that the controls of R7 and R8 still follow. Those specs are not
  modified.
- D16. Copy: the frontend research's table, except ru "Отметить как верный" / "Отметить как
  неверный", the capped count text of D11 and an added "The answers could not be reloaded." /
  «Не удалось обновить ответы.». Existing keys and existing ru wording win where there is one.
- D17. Existing tests are edited because the page now makes one more request and has new
  controls; no THEN of an unmodified scenario is weakened. They are listed in design.md; a fresh
  reviewer checks that test diff in the code phase.

- D18. The "Derived details" of design.md (focus after "Try again", a row pending during any
  re-read, the editor kept after a 204 with a failed re-read, typing during a pending save) are
  confirmed; the ru capped count line is the spec writer's.

### Decided by the main agent on the engineer's delegation, after spec critique round 1

All findings F1 to F12 are fixed as the critique recommends.

- D19 (F1). Any re-read, whoever started it, that brings a changed `submittedAt` for a row shows
  "The student sent a new answer" in that row (instead of "Saved."), keeps its open draft and
  moves no focus of its own (D28). This also covers a take back or comment DELETE answered 204
  after a resend. A row removed by a re-read: if it had a draft or focus, the page alert of D10 (D29); focus to the `h1`
  only if focus was in the row; its draft is forgotten and asks nothing any more. The alert stays
  until the next action in that row.
- D20 (F2). A re-read whose list request fails (answers 200): the row still reads "Saved.", the
  old list is replaced by the section error with "Try again". A list 404, on a re-read or on the
  list's own retry, is the page's not-found state. An older list answer never overwrites a newer
  one, the list retry included.
- D21 (F3). When the list above changes after an action, the acted row keeps its viewport position
  (tolerance stated in the scenario), on all three Playwright projects; instant, no animation.
- D22 (F4). Every focus move after a request happens only when the teacher has not moved focus
  meanwhile, save the exceptions of D27 and D28 and D19's move to the `h1`; proven in R7-S8, R8-S3
  and R8-S7.
- D23 (F7). A 404 on a write whose re-read fails: "The answers could not be reloaded." and "Try
  again" (never "saved"). A row's "Try again" that fails again keeps the message and focus; a press
  while it runs is ignored. The leave guard is off on the not-found state.
- D24 (F8). "Comment", "Save", "Cancel" and the row's "Try again" carry the item heading in the
  accessible name, visible word first. Two untitled items of one type and lesson keep the same
  link name in "To check": the sent date beside the link tells them apart (accepted).
- D25 (F12). D3 is added to "Engineer must look" next to D7, and both quotes are marked as
  departed from in design.md's excerpt.
- D26. When a re-read removes the element of the "To check" section that has focus, focus goes to
  the `h2` "To check" (never `<body>`; narrowed by D27). D21 holds
  "as far as the page can scroll", nothing is padded; tolerance 2 CSS px. The row's own status line
  may push "Add comment" down inside the row (accepted; the pressed button does not move).

### Decided by the main agent on the engineer's delegation, after spec critique round 2

Findings F13 to F16 are fixed as the critique recommends.

- D27 (F13, F15; narrows D26). Focus moves to the `h2` "To check" only when the element of that
  section that has focus is removed by the re-read (a link, or the section's "Try again"). It is a
  named exception to D22 together with D28. In every other case a list change moves no focus.
- D28 (F14; narrows D19). When a take back or a comment DELETE after a resend removes the pressed
  button that has focus, focus goes to the target of D3 / D7 ("Mark correct", "Add comment").
  Otherwise the new-answer alert moves no focus.
- D29 (F16). A removed row is announced by the page alert only when it had focus or a draft; any
  other removed row disappears without a message.

### Decided by the main agent on the engineer's delegation, after spec critique round 3

- D30 (F17; widens D28). Fixed in the code phase, no follow-up issue; the approved text of R7, R8
  and R10 already covers it. When a re-read removes any other focused control of a row that stays
  ("Take back verdict", "Remove comment", an editor that a later read closes), focus goes to that
  row's remaining control ("Mark correct" for a verdict control; "Add comment" or "Edit comment"
  for a comment control), else to its `h2`. Proven by runs added to the R7-S13 and R8-S13 tests.

### Decided by the main agent on the engineer's delegation, in the code phase

- D31. The link name in "To check" is composed in the component from the item and lesson titles, as
  R9-S1 says, with no i18n key: `web-client` R15-S5 refuses a Russian value without a Cyrillic
  letter, and there are no words to translate.

- D32. A row's "Try again" that succeeds after a saved write also shows "Saved.".
- D33. The page alert of D10 stays until the page is left: clearing it on the next press would move
  the pressed button.

- D34. The existing test `src/i18n/copyRules.test.ts` (`web-client` R15-S5) gains the key
  `lessonResults.review.tooLong` in its list of values with a number and a unit; nothing is
  removed. The Russian text has U+00A0 between 2000 and the unit, as R15-S5 asks.
- D35. "Cleared by the row's next action" does not cover the "could not be reloaded" alert: it
  stays on Add, Edit, Remove and Cancel, because its "Try again" is still needed.

- D36. `main` was merged twice after the last slice, before the full run, the shots and the reviews
  (`cdb45e618`, no conflict; then with PR #1107, `web-course-students` R15 and R16). The conflicts
  of the second merge (`studentResults.ts` and its test, `StudentResultsPage.tsx`,
  `AnswerResultItem.tsx`) were independent additions and both sides are kept: the badge, result
  line and attempts line of R15 stand above the answer, the review controls below it. R5 and R6
  are unchanged on `main`; no open pull request modifies them.

- D37. After the merge, main's `e2e/studentResultsAttempts.spec.ts` R15-S1 expects "Add comment" at
  the end of the "Cats" entry, because R15-S1 says the rows are those of R6-S1 and this change's
  R6-S1 adds that button. No assertion is removed; R15 and R16 are not modified.

### Decided by the main agent on the engineer's delegation, after code review round 1

The findings of the three reports are fixed as the reviewers recommend; none needs a change of the
spec delta.

- D38 (visual F1; amends the layout of D2). After a comment save or removal the row's status line
  stands below the comment block, where its alerts already go, so the field and the pressed
  button do not move. After a verdict it stays under the verdict buttons. It is one always
  rendered `role="status"`.
- D39 (code F1; amends D35). A row's "could not be reloaded" alert and its "Try again" end as after
  a successful "Try again" when any newer read of the answers is applied, also one that another row
  started. Focus moves only if it was on the removed "Try again": to the row's `h2` (D30).
- D40 (code F4, F5; narrows D21). When a re-read sends focus to the `h1`, the acted row is not kept
  in place, so the heading and the page alert are in view. A second gone answer is announced
  again; the alert's look and place do not change (D33).
- D41 (visual F4). "The student sent a new answer" stays without a full stop, as issue #481 and
  R7-S6 word it; the engineer decides whether to change it.

- D42 (code F6). `DiscardChangesDialog` moves unchanged from `src/pages` to `src/ui`; three existing
  tests change their import path only.

- D43 (code review round 2, F8, low). A row `h2` or comment control that gets focus from a re-read
  can still end out of view when another row is kept in place. It is the same class as F4, so by
  the re-review rule it is not fixed in another round here: the root cause is a comment on #580,
  the next change of the same page.

### Overlap check (2026-12-25)

Open pull requests 1095, 1094, 1093, 1091, 1062 and 1045 touch `web-homework`,
`web-teacher-students`, `web-vocabulary`, `web-content-items`, `web-item-dropdown`,
`web-item-numeric`, `web-item-word-box`, `accounts` and `student-enrolment`. None touches
`web-course-students`. `web-course-students` R7 to R10 are free on `main` (1acaa68c2).

## Research

- UI of the review controls, comment and "To check" list (`frontend-researcher`): buildable from
  existing components and tokens; audio, photos and free text already show to the teacher, so the
  work is the verdict buttons, an inline comment editor and a course-wide list whose links may
  cross lessons.
- API contract and contradicted requirements and tests (`researcher`): verdict and comment PUT
  and DELETE answer 204 with no body; `submittedAt` of a PUT goes back verbatim; DELETE takes
  none; no single-entry GET; the unchecked list covers one student and one course, all lessons,
  at most 200; R5 and R6 of `web-course-students` must change; no media work is needed.

## Why

A teacher sees voice, photo and written answers but cannot say whether they are right or comment
on them, and cannot find the answers that wait.

## What Changes

- Verdict buttons on each answered item that waits for a check or was checked by the teacher.
- A comment on any answered item: add, edit, remove.
- A "To check" list of this student's unchecked answers in this course, linking to each.
- The same in Russian, on phones, by keyboard and at 200% zoom.

Student audio and photos stay on the existing `/api/media/{id}` with the backend's access check
(`answers` R9-S4). No other way to reach them is added.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-course-students`: ADDED R7 (verdict), R8 (comment), R9 ("To check"), R10 (Russian,
  phones, keyboard); MODIFIED R5 and R6.

## Out of scope

- Any backend, API or database change.
- Review of other courses or other students from this list; paging past 200.
- Showing `previous` and `itemChanged` to the teacher.
- Guarding browser Back with unsaved text (#666).
- New dependencies, tokens, radii or shadows; edits under `.agents/design/`.

## Impact

`frontend/` only: the teacher's results page, its loader and API module, a few `ui/` components,
`en.json`, `ru.json`, and the existing tests listed in design.md.
