# The student does and sends a homework

## Why

A student sees the list of their homework (#494) but cannot open one: there is no page to read, answer or send it, although the backend has all of it (`homework` R4-R8, `answers`). Issue #495.

## What Changes

- A page `/student/homework/:homeworkId`: title, course, status, due date, the teacher's instruction and overall comment, the items with their stored answers, a "Your answers" panel and a sticky bar with "Send to <teacher>".
- Each item is saved on its own ("Save") with the existing answer endpoint; the send asks for confirmation and warns about unanswered and unsaved answers.
- A sent or completed homework is read-only; a returned one marks what to redo and can be sent again.
- In the list the row title becomes a link and the whole row is its hit area; an untitled homework is called "Homework of <created date>".
- Strings in `en` and `ru`; works at 360 CSS px and by keyboard.
- The shared answer frame gains optional props, the page's own save messages among them; the student's lesson page does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-homework`: ADDED R13 (read and answer), R14 (send), R15 (after a return), R16 (Russian, phones, keyboard). MODIFIED R11 (the row link, the untitled fallback, `createdAt`) and R12 (the fallback in Russian, the rows as tab stops).

## Impact

Frontend only: one route, two API functions (read, send) and `createdAt` in the list parser, one page, a panel with a disclosure and a bar, optional props of `AnswerFrame`, a link row in `ShortLinkList`, strings and tests. No backend change, no migration, no new dependency, token, radius or shadow. `web-homework` is already in `FRONTEND_CAPABILITIES`.

## Out of scope

- A warning before leaving with unsaved answers (D5).
- Showing `hint` and `maxAttempts`, and telling `NO_ATTEMPTS_LEFT` apart from a lock (#596).
- Saving label-pictures answers (#1098).
- Rewording the "send" and "lesson" strings inside the shared item views (D28, comment on #596).
- The teacher's earlier comment on an answer after it is redone (D24).
- Any backend change; editing `.agents/design/design-code.md` (D22, proposed text in design.md).

## Clarifications

### The engineer's written decisions

Issue #495, "Scope": the page with title, instruction, due date, `reviewComment` after a return or completion, the text column, the "Your answers" panel (number, state, link) and the sticky "Send" bar of the design code; items rendered with the #135 answer components and the teacher's verdict and comment as #482; each answer saved with the existing endpoint (`courseId` of the homework, `lessonId` of the item); "Send to <teacher>" asks for confirmation, warns about unanswered items (the send is allowed) and calls `POST .../send`, then the page is read-only with status "on review"; after a return `redo` items are marked and editable, `done` and locked items are read-only; an item of a closed lesson shows "not available now". The last requirement is "in Russian, on phones and by keyboard". Requirements `web-homework` R13-R16.

Issue #495, "Decisions": strings in `en` and `ru`; the backend checks access and the UI only hides; every screen works at 360 CSS px and by keyboard.

Comment of 2026-12-24: #494 showed plain rows; this issue turns the row title into the link and modifies `web-homework` R11.

Comment of 2026-12-24: the API now returns `createdAt`; in the list the fallback "Untitled homework" becomes "Homework of <created date>" in `en` and `ru`, with the wording of the teacher's pages, and this page uses the same fallback.

### Decisions D1-D25

Unattended run. Each was decided by the main agent on the engineer's delegation; [look] means the engineer must look, [routine] is routine.

- **D1** [routine] Everything under "Decided by sources" in the UI research is confirmed; the per-question "muted instruction" is left out (no such field). No new token, radius, shadow or dependency.
- **D2** [routine] The item button is "Save"/"Saving…", secondary, on this page only; "Send to <teacher>" is the only primary. The lesson page keeps its "Send".
- **D3** [routine] Unsaved answers: the confirmation adds a "not saved and will not be sent" line; the send stays allowed. An answer whose save is in flight counts as unsaved until the save succeeds.
- **D4** [routine] Bar: "Answered: n of m", plus "Not saved: k" only when k > 0. Available items only.
- **D5** [look] No leave guard, as on the student lesson page; departs from checklist "Forms". Follow-up: comment on #666.
- **D6** [routine] The "This item is in homework you sent" line is hidden where the page status says it; it still shows after a 409 `HOMEWORK_LOCKED` until the page has re-read.
- **D7** [routine] "Answer again" stays as on the lesson page wherever the item is editable, never on a read-only one.
- **D8** [routine] Panel states, no correct/wrong. While `on review` the raw `state` is not shown (it holds the teacher's unfinished marks): only Answered / Not answered / Not available now. In `returned`: "To redo" until the stored answer's `submittedAt` is later than the homework's `sentAt`, then "Redone"; "Done" for `done`. In `completed`: "Done" for `done`, otherwise Answered / Not answered. "Not saved" wins over the others on an editable item.
- **D9** [routine] In a returned homework the item in the text carries the badge "To redo", "Redone" or "Done", the same state as the panel.
- **D10** [look] Closed-lesson item: number, title, lesson name, lock icon and "Not available now", no controls. The backend does not say whether it was answered, so it is outside the counts and the unanswered warning. It does not block the send.
- **D11** [routine] Unanswered item on a read-only page: disabled controls, "Not answered" in the panel.
- **D12** [routine] List: the title is the link, its hit area covers the whole row; link name = the title.
- **D13** [routine] Back "Back: Homework"; loading h1 "Homework"; focus, heading and tab order as recommended (send success goes to the status line).
- **D14** [look] Copy as in design.md "Copy", `en` and `ru`.
- **D15** [routine] Label pictures render as on the lesson page and start saving when #1098 merges; no code for it here, a known limit until then.
- **D16** [routine] `createdAt` is required by both parsers (list and page); a missing or malformed one is an unusable response. Fixtures of existing tests gain it.
- **D17** [routine] Same-day untitled homework read the same; a plain date, as the issue says. The created day is the browser's local day, computed as the teacher's pages do.
- **D18** [routine] `hint` and `maxAttempts` are not shown: #596 does it on this page too. A 409 `NO_ATTEMPTS_LEFT` keeps the shared frame's behaviour until #596: known limit.
- **D19** [routine] Read-only follows the homework status first (`on review`, `completed`: everything), then `locked`, then `available`.
- **D20** [routine] After a 409 on a save or on the send, and after a send whose answer was lost, the page re-reads the homework; a re-read does not remount frames with typed values except after a successful send or a status change that makes the page read-only.
- **D21** [look] `web-homework` R12 is modified too (R12-S5: a row is now a tab stop); no open PR modifies R11 or R12.
- **D22** [look] The `design-code.md` line about the homework row is not edited here; the new text is proposed for the PR block, as #1095 does.
- **D23** [look] Existing tests change for R11-S3, R11-S8, R12-S5 and the `createdAt` fixtures (design.md "Existing tests this change edits"): the engineer's issue comments ask for the behaviour change.
- **D24** [routine] After the student saves a redo item the teacher's comment on the earlier answer is no longer shown (the backend moves it to `previous`, the shared frame does not show it): same as the lesson page, out of scope.
- **D25** [routine] The course `lang` for item content comes from `GET /api/student/courses` as on the lesson page; if that request fails the homework is still shown, without the course's `lang`, as the lesson page does (it then marks content with the UI language).

### Critic round 1: D26-D29 and fixes

Each was decided by the main agent on the engineer's delegation; [look] means the engineer must look, [routine] is routine.

- **D26** [routine] When the re-read after a save or restart 404/409 fails, the page and all typed values stay, no page banner; the item keeps its own line (404: the save error, "Save" stays usable; 409: the locked line, focus as today), and the next save or send reads again.
- **D27** [look] The homework page passes its own frame messages (save wording, no "lesson") through optional props, `en` and `ru`; the lesson page's strings stay.
- **D28** [look] The strings inside the shared item views ("then send", "You already sent a recording", "Reload the lesson") stay: a known limit recorded in design Risks, plus a comment on #596. Reason: a wording context changes `ViewProps` and nine views that #1094 and #1098 edit now. Undo: pass the context later.
- **D29** [routine] When no item is available the bar hides "Answered: 0 of 0"; the send stays allowed.
- **D30** [routine] The slices of tasks.md stay as they are (critique F17, root cause noted on #776): an assertion of R13-S26, S27 or S33 on the panel or on the confirmation is written in the slice that builds that part (3.2, 4.1).

### Code phase: a rule of `main` merged after the spec gate

- **D31** [look] #1106 (#943) hides the submit button of the shared answer frame while the stored answer is right and unchanged (web-student-content R4-S21, "in any capability"). The homework page follows it: no "Save" on a saved right answer until it is edited or "Answer again" is used. So a returned "To redo" item whose stored answer is right stays "To redo" until then; the send is not blocked. Rejected: such an item keeps "Save" until it is saved after the return (a new frame prop, a sentence in R15, a scenario and a new spec gate). Merge conflicts in `ui/AnswerFrame.tsx` (the comparison, the lock line, the button) and `busyLabels.test.ts` kept both sides; `sameAnswer` replaces the page's own comparison. Noted on #580.
- **D32** [routine] `keepFieldClear` moves unchanged out of `ui/EditorPane.tsx` and the homework layout uses it: on phone-safari a focused field stayed under the sticky bar (R16-S4).

Findings fixed as the critic proposed (`fix-in-spec`), refining the decisions above:

- D3: a `pending` voice or photo value counts as unsaved; the baseline after "Answer again" is empty; an item the student did not touch is never "Not saved".
- D8, D9: icons and tones: Answered `check`, Not answered `todo`, Not saved `info`, To redo `todo` neutral badge, Redone `check` neutral badge, Done `right` success badge, Not available now `lock`.
- D15: the spec text carves out a label-pictures item until the client has an answer form for the type (#1098).
- D20: `probe`, `onNotFound`, `reread` and `recheck` all read the homework again; only a 404 of the homework gives "This homework is not available", one closed lesson turns only that item into the closed state.
- `reviewComment` shows only in `returned` and `completed`.
- A state made after a re-read started is kept over that read.

### Research angles

Two angles, agreed under the delegation.

- **A1**, `researcher` (backend contract, spec conflicts). Conclusion: the backend is sufficient; reading has no side effect; numbering is the array index; a closed item has no content or answer; during `on review` the raw `state` holds unfinished marks; read-only must follow the status as well as `locked`; saving does not change `state`; `send` is not idempotent. Only `web-homework` R11 and R12 need a MODIFIED delta.
- **A2**, `frontend-researcher` (the page, the answer frame, design questions, visual plan). Conclusion: built on the existing answer frame with a few optional props; new are a two-column layout, a panel, a disclosure and a sticky bar; no new token or dependency.

Overlap check (2026-12-25, origin/main 1acaa68c2): R13-R16 are free on `main` and in all open PRs; no open PR modifies R11 or R12; #1091 modifies `web-homework` R1 and #1095 R18, neither touched here.
