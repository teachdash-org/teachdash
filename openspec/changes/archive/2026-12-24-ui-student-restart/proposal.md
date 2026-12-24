# The student starts an item or a lesson again

## Clarifications

Unattended run (issue #483). Sources: `scripts/flow/issue-brief 483`, `.agents/reports/ui-student-restart/clarify.md` and `.agents/reports/ui-student-restart/frontend-researcher-1.md`. The `en` and `ru` copy (design.md "Copy") is a draft the engineer has not read.

### Decisions of the engineer (his own answer of 2026-12-23, "Всё по рекомендациям", to the main agent's batch)

1. Q: May #483 modify `web-student-content` R4-S13 and its existing tests? A: Yes. A 409 `HOMEWORK_LOCKED` shows the line "This item is in homework you sent" instead of the danger banner "This answer can no longer be changed.", and the answer form is read-only from `locked: true` of the answers entry (today R4-S13 says `locked` "is not read"). The 413, 500 and network banners of R4-S13 stay as they are. Undo: restore the old R4-S13 text and the key `studentLesson.locked`.
2. Q: Is deleting the student's answer, the teacher's verdict and the comment, with no history, a "deleting real data" stop? A: No: it is the design of the restart (the issue, `answers` R15). Undo: not needed.
3. Q: Does the result word change? A: No: it stays "Not correct" / «Неверно»; no existing string or test changes for it.
4. Q: New dependency or token? A: None is expected; the dialog reuses `frontend/src/ui/Dialog.tsx`.

### Decisions of the orchestrator (decided by the main agent's orchestrator on the engineer's delegation, unattended run; each is the recommendation of `frontend-researcher-1` unless marked)

5. D1. The item's "Start again" («Начать заново») (label changed by D23 to "Answer again" «Ответить заново»): a `muted` word button after the result block, inside the form, shown only when a stored answer is shown and the item is not locked, not held, not busy. Tab order View, Send, Start again (stated in R8 and R9-S7; R4-S15 adds it too, D16). Undo: one prop (`secondary`), or a move.
6. D2. "Start the lesson again" («Начать урок заново»): a `muted` button in a footer after the last part (margin-top `--space-section`), shown iff at least one stored answer is unlocked and the answers read did not fail. Undo: a move.
7. D3. The dialog: `Dialog` and `DialogActions` as `UnassignStudentDialog`: "Cancel" («Отмена», secondary, initial focus), then the danger confirm labelled like the trigger, busy "Removing…" («Удаление…»); Cancel and close disabled and Escape stopped while busy; the error is a danger `StatusMessage` inside the dialog with focus kept on the confirm. Chrome's second-Escape close is already guarded by `Dialog.tsx`.
8. D4. Copy under `studentLesson.restart.*` (design.md "Copy"): one "done" message for the lesson always ("Your answers are removed."); the variant "Locked items keep theirs" is not taken (simpler). The button has the accessible name "Start again: <item title>" (label changed by D23) only when the item has a title. The lesson text does not promise to keep typed, unsent values.
9. D5. Locked state (`locked: true` on the answers entry; absent or false means not locked): the `View` is disabled as in the held state, no "Send" and no "Start again", and one neutral line "This item is in homework you sent" («Этот элемент входит в отправленное домашнее задание») with the info icon in the send row's place; the result block stays. The key `studentLesson.locked` gets the new text (decision 1). A full stop is added only if the i18n copy tests require one (they do not: no full stop). Defined in R8; R4-S13's 409 run points to it.
10. D6. A 409 `HOMEWORK_LOCKED` on a send switches the frame to that state; focus moves to a `tabIndex=-1` wrapper of the line (never `<body>`); a double announcement is accepted.
11. D7. Item restart: 204 resets that frame locally (no re-read, other items keep their typed values), the page's stored map drops the entry (so D2's visibility stays right), focus on that item's "Send", its live region announces "Answer removed. You can answer again."; 409 closes the dialog, locks the frame and puts focus on the line; 404 is the R4-S12 re-read (lesson gone: not-available state, focus on the h1; otherwise the dialog error); 500 or a network failure is the dialog error.
12. D8. Lesson restart: 204 re-reads the lesson and the answers (the frames remount; locked items keep their answers), focus on the h1, a page-level status announces "Your answers are removed."; 404 is the R4-S12 re-read as in D7; 500 or a network failure is the dialog error.
13. D9. A lesson restart while an item send is in flight is not specified (the backend order is safe).
14. D10. Existing tests changed by decision 1: `StudentLessonPage.test.tsx` R4-S13 (the 409 run) and its copy-key test, `e2e/studentLesson.spec.ts` R4-S13, `e2e/answerResultLayout.spec.ts` (the 409 stub of R4-S19). Any other existing test change is a run decision logged later.
15. D11. The e2e test of the locked state uses a real homework: the student answers, the teacher creates a homework with the item (`POST /api/teacher/courses/{c}/students/{s}/homework`), the student sends it (`POST /api/student/homework/{id}/send`).

### Found while writing the spec

16. R4-S19 names a 409 `HOMEWORK_LOCKED` as its way to show a banner; after decision 1 a 409 shows no banner, so the delta changes that one phrase to a 500 (the same banner, the same spacing), the matching change of D10's `answerResultLayout` stub. R4-S15 lists the tab order without "Start again": modified by D16 (the question to the engineer is closed). Undo of the R4-S19 edit: restore the 409 phrase and keep a 409 stub in the e2e test.

17. D12 (decided by the main agent's orchestrator on the engineer's delegation, unattended run; options: (a) modify all nine item-type scenarios, (b) change only tests, (c) keep the old banner for a 409 on a send, against decision 1): MODIFY only `web-item-dropdown` R5, `web-item-matching` R5 and `web-item-free-text` R5 (copied whole from `main`), whose scenarios quote the old banner or say focus stays on "Send" in every run. The six capabilities that cite R4-S13 by reference (sort, word-box, reorder, numeric, test, true-false) stay unmodified (sort and word-box would overlap open PR #932). Their existing tests that assert the old banner for a 409 change to the locked line, as decision 1 requires, and are logged under "Engineer must look". Undo: revert the three deltas and the test edits.
18. D13 (same authority): R4-S19's banner trigger moves from a 409 to a 500 with its e2e stub; the scenario checks the same layout. Logged under "Engineer must look". Undo: restore one phrase and one stub.
19. D14 (same authority; replaced by D16): was: R4-S15 not modified. Now R4-S15 and R4-S1 are modified (D16); R8-S1 and R9-S7 still state the full order with "Start again".

### Decisions of the orchestrator after the critic's round 1 (`frontend-spec-critic-1.md`; decided by the main agent's orchestrator on the engineer's delegation, unattended run)

- D15 (F1): each frame reports its stored state (has a shown stored answer, locked) to the page through a callback after a send, a 409 lock and an item restart; the lesson button's visibility reads that state. R9-S1 gets runs (g) an empty lesson after the first send and (h) a 409 locking the last unlocked answered item; run (f) holds the item restart. Undo: drop the callback and the runs.
- D16 (F2, replaces D14): R4-S1 and R4-S15 are modified inside the R4 delta (no open PR touches R4): R4-S1's "one primary button per answerable item" excepts a locked item (no Send); R4-S15's order adds "Start again" after "Send" when it is shown. Undo: revert two phrases.
- D17 (F3): a 404 on either delete whose lesson re-read answers 200 closes the dialog and re-reads the page as "Reload" does (R4-S11: lesson and answers, focus on the h1), so a gone or hidden item leaves the page; a lesson re-read 404 gives the not-available state; a failed re-read (500 or network) keeps the dialog with its error. R8-S5 loses its 404 run; R8-S6 and R9-S4 state the three outcomes. Undo: keep the dialog error on 200.
- D18 (F4): R4-S13's title should no longer call the 409 outcome a banner. `openspec validate --strict` refuses a MODIFIED scenario whose title differs from `main` (it reads it as a dropped scenario), so the title stays and the first THEN says "no banner: the title names the other failures"; a title change would need a RENAMED step outside this change. The six capabilities that cite R4-S13 stay as D12 says.
- D19 (F5): the busy dialog ("Removing…") is a second crop of shot 3 (the limit of 5 shots stays); the line wrapper focused after a 409 has the same focus look as the page's other programmatic focus targets (the h1), existing tokens only.

### Decisions of the code phase (decided by the main agent's orchestrator on the engineer's delegation, unattended run)

- D20 (changed existing tests, per D10, D12, D13, D16): the 409 runs of R4-S13 (Vitest and e2e) and of the item-type tests (dropdown, free-text, matching, numeric, test, true-false: run moved out of the loop; sort, reorder, word-box: `test.each` row moved to its own test with the same ID; e2e item-test and true-false: run moved last) assert the line, no alert, no Send, kept input and focus on the line wrapper; the R4-S13 copy-key test also checks the `locked` text; R4-S1 (Vitest) counts 3 status regions (the new page-level one) plus 2 inside forms; `listAnswers` expectations gain `locked`; R4-S15 e2e adds "Start again" and the lesson button to the Tab walk; R4-S19 e2e stubs a 500 and its `edges` helper picks the result block by its list, since "Start again" is now the last form child. A fresh `reviewer` found no weakening (`.agents/reports/ui-student-restart/reviewer-1.md`, 0 findings). Undo: revert those test hunks with the code. R4-S1 has no e2e test, so task 4.3's R4-S1 part was not needed.
- D21: Vitest flakes under load in files of other changes and one of this change (`StudentLessonsPage` R49-S2, `InlineAnswerInput.props`, `StudentLessonPage` R4-S6; all pass on rerun) were added as a comment to the open issue #911, not fixed here.
- D22 (changed existing test): the full 3-project e2e run failed only in `e2e/itemWordBoxAnswer.spec.ts` `[web-item-word-box/R5-S4]` (all three projects, not a flake): its last Tab walk, after the send, found the new restart button "Start again: <title>" after "Send" (R4-S15, R8-S1). Fixed in this PR (d86641c0): that walk lists the button as its last stop; the "nothing stands after" check stays, no assertion dropped. A fresh `reviewer` found no weakening (`.agents/reports/ui-student-restart/reviewer-2.md`, F1 low `issue`: the word-box R5-S4 text still ends its walk at "Send" and this change has no word-box delta, D12; filed as #965). After the fix the file passed on all three projects (`--workers=2`). Undo: revert d86641c0 with the restart button. A one-time failure of `[web-content-items/R2-S22]` under load (passed on rerun and in the second full run) was added as a comment to #952.
- D23 (code-gate-reviewer F1, visual-reviewer F1, class "duplicate action label"): the one-item restart button gets its own label so it no longer repeats the item types' own local reset "Start again" (word-box, sort, reorder, picture labels). Options: (a) a new label for the restart only; (b) rename the four item types' local resets (four more capabilities' specs, about 113 spec lines); (c) keep the visible text and make only the accessible names distinct (two equal visible labels remain). Choice (a), easiest to undo and inside this change: `studentLesson.restart.item.action` "Answer again" / «Ответить заново», `item.actionFor` "Answer again: {{title}}" / «Ответить заново: {{title}}», `item.title` "Answer this item again?" / «Ответить на этот элемент заново?»; the dialog's confirm still reads like its trigger; the body, `failed`, `done`, `confirming` and all lesson keys ("Start the lesson again") are unchanged. Deviation from the issue, which names the item button 'Start again': logged for the engineer. Undo: revert the keys, the delta text and the test strings.
- D24 (code-gate-reviewer F2): the item's restart button is not shown while the item's "Reload" re-read is in flight, and a dialog that is no longer mounted does not report its result (`onDone`/`onLocked`); one R8-S1 run checks it.
- D25 (code-gate-reviewer F3): a re-read after a 200 (or the "Try again" re-read) that returns `locked: true` is treated like a 409 on a send: the locked line shows and focus goes to its wrapper (R8-S9 gains this run).
- D26 (code-gate-reviewer F4): `ui/AnswerFrame.tsx` no longer imports from `src/pages`: `RestartDialog.tsx` moves to `src/ui/` (design.md's "New: one page file" becomes a file in `src/ui`), and the submit hooks it needs move with it if they import nothing from `src/pages` (the old path re-exports them); the implementer reports the final layout.
- D27 (visual-reviewer F2, F1's retake, F3): the shot list keeps 5 shots and gains two crops: shot 1 a crop of an answered word-box item (its own "Start again" and the restart "Answer again"); shot 2 a crop of the locked line focused after a keyboard send answered 409 (the h1's focus look, D19). visual-reviewer F3 (low, `issue`): the centred dialog grows when the error shows; shared `src/ui/Dialog` behaviour, added as a comment to #869; not changed here.

## Research

- `researcher` (code and API, 2026-12-24): the answers read has `locked` on every entry as a boolean, answered items only (`answers` R8, `homework` R6); the backend `AnswerRestartController` answers the item `DELETE` with 204, 409 `HOMEWORK_LOCKED` or 404, and the lesson `DELETE` with 204 (never 409); the frontend has no `DELETE` helper and `listAnswers` drops `locked`; `AnswerFrame.tsx` maps any 409 to the old banner; `StudentLessonPage` `load(true)` re-reads and bumps `generation`, which remounts every frame.
- `frontend-researcher-1` (UI): all design sources read; the visual plan, live-check items and shot list are in design.md "UI design". Only R4-S13 changes; no token and no dependency.
- Scope check: no open PR modifies R4; the unmerged #936 only ADDS R6 and R7 (the result block of a verdict), so R8 and R9 stand on `main` without them.

## Why

A student who answered an item cannot start it again, and a student cannot start a whole lesson again. The backend has the two deletes (`answers` R15); the lesson page has no way to call them. An item in sent homework is locked, and the page tells the student only after a failed send.

## What Changes

- The lesson page gets "Answer again" on every answered, unlocked item and "Start the lesson again" after the last part; each opens a confirmation dialog that says what is removed, and confirming calls the delete.
- An item whose answers entry has `locked: true`, and an item whose send or restart gets 409 `HOMEWORK_LOCKED`, becomes read-only with the line "This item is in homework you sent" (replaces the danger banner of R4-S13).
- New strings in `en` and `ru` under `studentLesson.restart`; the text of `studentLesson.locked` changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-student-content`: ADDED R8 (start one item again, the locked state) and R9 (start the lesson again; Russian, phones and keyboard for both); MODIFIED R4 (R4-S1, R4-S13, R4-S15 and R4-S19; copied whole from `main`).
- `web-item-dropdown`: MODIFIED R5 (R5-S7, the 409 run shows the locked state of `web-student-content` R8; copied whole from `main`).
- `web-item-matching`: MODIFIED R5 (R5-S7, the same).
- `web-item-free-text`: MODIFIED R5 (R5-S9, the same; focus is on the line in the 409 run).

## Out of scope

- The result block of a verdict and a comment (R6, R7 of #936) and the voice, photo and other answer types of #485 (R12, R13): they follow on the same capability.
- The sentence about homework in the restart dialog that #580 adds.
- Any backend change: the two endpoints, `locked` and the 409 exist (`answers` R8, R15; `homework` R6).
- A history or an undo of a removed answer; a teacher screen.
- A lesson restart while an item send is in flight (D9).

## Impact

- `frontend/src/api/studentLessons.ts` (`locked` on `StoredAnswer`, two `DELETE` helpers), `ui/AnswerFrame.tsx`, a new restart dialog, `pages/StudentLessonPage.tsx`, `i18n/en.json` and `ru.json`, and their tests. No dependency, no token, no Flyway migration, no backend change.
