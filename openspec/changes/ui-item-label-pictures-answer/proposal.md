# Picture labels item: student answer and result

## Clarifications

Unattended run (orchestrator mode). The issue's Scope, Contract and Decisions (#540) are the engineer's own and win over any point below. No question was put to the engineer; every point below was decided without an answer, as marked. The sources are `.agents/reports/ui-item-label-pictures-answer/clarify.md` (D1 to D11, D14 added after the merge of #1106) and `frontend-researcher-1.md`; where the researcher's report differs from a decision of `clarify.md`, the decision wins (D10: R4 stays unmodified, the frame's `disabled` and the reporting of "Start again" are new R6 scenarios). The model is the archived `ui-item-photo-answer` (#480) and the multi-unit types (matching, sort, dropdown), whose review findings are applied up front (the lessons are named in design.md).

### The engineer's written decisions (issue #540, "Scope", "Contract", "Decisions")

- The student sends the answer of a `label-pictures` item from the lesson page and reads the result; this change adds only the type's answer body and result view to the generic frame of #135 (check button, busy state, 404/413/400 handling, stored answers, `itemChanged`).
- Check (the issue says "Send"; renamed by #1106, D14) is possible when every picture has a label; the first without one gets "Label this picture" and focus.
- A 400 shows messages at the picture by path `answer[i]`; 404 and 413 follow the frame of #135.
- The result is `correct` only if every picture is right (in the type mode the typed text is compared after the answer normalisation of answers R4 and R5, so case and spacing do not matter); on `wrong` each picture shows its mark and the right label (a mark per unit and the right answer come from the backend result).
- After a reload the stored labels are placed; the `labels` list is reshuffled by the backend on every read, so the position of labels in the pool may change between visits (stated in the spec).
- Contract: `PUT .../items/{itemId}/answer` returns 200 `{itemId, result, submittedAt}`; one identical 404 `NOT_FOUND`; 400 `VALIDATION_FAILED` with `errors`; 413 over 64 KiB; 403 for a teacher or admin; the answers entries `{itemId, result, answer, submittedAt, itemChanged, acceptedAnswers, marks}` and the teacher's with `item`; the answer body `{answer: [string|null per picture]}` for every mode, pictures in stored order, up to 100 UTF-16 units, a blank is unanswered; `acceptedAnswers` per picture `[label]`.
- UI strings in `en` and `ru`; result lines are icon plus word (`right`, `wrong`, `clock`), never colour alone; the answer is sent only on the frame's button ("Check", D14); while the request runs the controls are disabled and the button shows a busy label; the answer can be sent again (after a right answer only after an edit or "Answer again", D14); the frame is #135's; the answer body, check and results projection are #544's, used exactly as defined there; the frontend never compares answers itself.
- Size: 3 requirements: R5 typing and picking, R6 placing, R7 the result and the stored answer.

The engineer's own message of 2026-12-25, answering the question about the red CI on PR #1098 after `main` was merged into the branch (quoted):

- "option 1 ... Adapt so that the homework page offers the label-pictures answer form. This changes web-homework R13 (the scenario R13-S34 from #495, "a label-pictures item has no answer form"): change the requirement and its scenarios in this change, and say in the proposal that #540 replaces that rule on purpose, by my decision of 2026-12-25."
- "Fix the two teacher-results tests of #540 against the merged results page the same way: the merged page stays, your tests and code adapt to it."

**#540 replaces the `web-homework` R13 rule of #495 ("a label-pictures item has no answer form") on purpose, by the engineer's decision of 2026-12-25.**

### Decided by the main agent on the engineer's delegation (unattended run)

Each point below is "decided by the main agent on the engineer's delegation (unattended run)". design.md "Decisions to check" gives the question, the options, the reason and the undo of each.

**Engineer must look: D1, D2, D6, D14 and D16.**

- **D1 R1 and R3 of `web-item-label-pictures` are MODIFIED (Engineer must look).** R1-S1 (the entry now has `check` and `AnswerResult`, still no `answerBody`); R3's text (local state only without `onAnswer`) and R3-S9 (the lesson-preview half stays; the student-page half's "no Send button and no result" (main's wording; the lesson-preview half now says "Check") becomes "the view is in the answer frame (R5)"). Each is copied whole from `main`; every scenario ID is kept and R3-S7 (reset) stays for the preview. Changed approved tests: `items/labelPictures/entry.test.tsx` R1-S1 and `e2e/itemLabelPictures.spec.ts` R3-S9; not a weakening: the replaced THENs describe the behaviour the issue's written scope replaces, and R5 to R7 assert the new behaviour with more checks. A fresh `reviewer` checks the test diff in the code phase.
- **D2 Drag mode: the mark stands on the picture's cell group (Engineer must look).** The group is a `div` (`role="group"`, always `tabIndex=-1`) around the button inside the `li`; `aria-invalid` only while marked, as Sort, because the empty "Put here" is natively disabled and cannot take the frame's focus.
- **D6 A `media` slot in the shared `ResultRow`, a capped thumbnail (Engineer must look).** One optional prop (undefined by default, no change for other types); the thumbnail is the type's 4:3 `PictureFrame` on a line with `width: var(--thumbnail-width); max-width: 100%`, its own line under "Picture n". It departs from design-code "an image keeps its own aspect ratio" and from the token's stated use, as photo-answer D15.
- **D3** The check marks every unlabelled picture and focus goes to the first.
- **D4** One `fit` for the stored answer (pad or cut to the picture count; type keeps the text; pick keeps a text equal to a pool label; drag keeps a text only if an unused pool entry with exactly that text exists, in picture order); a text not in the pool shows unlabelled and `check` refuses it; the View reports `fit` when it differs from `answer`; the pool order never matters, so the reshuffle on a reload is harmless.
- **D5** R3-S7 stays for the preview; in controlled mode the View never resets the frame's answer; only the selected drag label is cleared when the `labels` list changes (with a named focus target, design.md).
- **D7** A mark leaves when its picture's value changes, once for each `errors` object (photo-answer F1).
- **D8** A typed text over 100 UTF-16 units (raw length, as the backend) gets `check` `TOO_LONG` with a fix-it message; no `maxLength`.
- **D9** "Right answer" only for wrong pictures; a blank stored picture reads "No label"; the item result line is the frame's.
- **D10** R2 and R4 are not modified.
- **D12 Critic round 1 fixes (`frontend-spec-critic-1.md`, F1 to F11).** The cell group element and its always-focusable group (F1, F2), the pool-set report in R5-S1 (F3), the new file `answerMessages.ts` (F4), no containment on rows without `media` with a check (F5), the thumbnail as its own line starting at the result word's x (F6), and the scenario, shot-list and live-check fixes (F7 to F11); the thumbnail line's width is `--thumbnail-width` with `max-width: 100%`, not a percent of the shrink-to-fit body (F13, round 2); the full text is D12 of design.md. F12 (`issue`, info only) is not filed: the issue's own scope includes the teacher's results page, so no follow-up work exists. Decided by the main agent on the engineer's delegation (unattended run).
- **D13 Focus after a re-read that takes the focused control away.** In drag, when a new `labels` list or picture count leaves the focused control gone or disabled (a "Put here" disabled by the cleared selection, a placed button whose label left the pool, a label of the list that left the pool, "Start again" disabled, a control of a removed picture), focus goes to the first label of the list, else the cell group of that control's picture, else of the first picture; in type and pick, a removed picture's input or select moves focus to the last remaining picture's input or select. R6-S6 and R5-S1 are extended; While the frame has the View disabled (a `PUT` runs), a re-read moves no focus inside the View; the frame's restore applies after the request and falls back to "Check", else the result line, when the control that had focus at the send is gone.  no requirement is added. Decided by the main agent on the engineer's delegation (unattended run). Undo: send focus to "Check" instead.
- **D11** No change to `web-content-items`, `web-student-content`, `web-course-students`, `ui/AnswerFrame.tsx` or `api/studentLessons.ts`; `web-item-label-pictures` is in `FRONTEND_CAPABILITIES` already. After the merge of `main`, `web-homework` R13 does name the type and is MODIFIED (D16).
- **D14 Adapt to the #1106 frame (Engineer must look).** Question: this change's delta was written against the old frame ("Send", sending again after any result); `ui-answer-check-button` (#1106, #943, merged into `main`) changed the frame for auto-checked items: the button reads "Check" (busy "Checking…"), there is no button after a right answer (R4-S21), a stale result is kept and marked "Result of your previous answer" (R5-S6), and focus after a request follows R4-S26. Options: (A) rename every "Send" to "Check" and "Sending…" to "Checking…" in the delta, design, proposal and tasks and change the behaviour clauses that no longer hold; (B) rename only what is wrong by behaviour and rely on R4's naming sentence. Choice: A, as #1106 did for the sister types. Deviation from the issue's written scope, by #1106's decision (its proposal item 13): "the answer can be sent again" now holds after a right answer only after an edit or "Answer again"; the button reads "Check" and the busy label "Checking…". The runs of R5-S2, R6-S7 and R7-S8 keep the wrong-result run and add an edit-after-a-right-result run; focus after a right result is a reference to web-student-content R4-S26, not a new rule. `web-student-content` and `ui/AnswerFrame.tsx` are not edited. No requirement is added; every scenario ID is kept. Decided by the main agent on the engineer's delegation (unattended run). F15 to F22 (critic round 5): the Russian busy label is the frame's «Проверка…»; R5-S7 and R6-S5 run with every picture labelled or placed, once with a wrong and once with a right result, focus as R4-S26; after a refused Check on an edited right answer "Check" stays shown until the next send, though the View dropped the mark (R4-S24); R3-S2 reads "Check"; R7-S8 names the changed picture; R7-S6 asserts no previous-answer line. Undo: revert the delta commit.
- **D15 Code-phase run decisions after D14 (Routine).** (a) origin/main moved again before the new PR-level reviews (PR #1112 `ui-item-wordlist`, #500): merged with a plain merge commit (7b184863b), no conflict, no requirement this change modifies or depends on changed; its one line in `items/labelPictures/entry.test.tsx` (the registry length 19 to 20) is main's. (b) Two extra final shots for the right-result states of D14, `student-drag-right.png` and `student-pick-edited.png`, beside the 13 of design.md "Shot list"; full screens 1, 2, 3, 5, 14 and 15 use 2-picture items scrolled to the item end so the button and the result fit the 800 px viewport. (c) The test-diff reviewer's low F1 (`reviewer-2.md`, a dropped body assertion in R5-S7) fixed in 7cc8597d5. (d) Live-check items LC9 (an edit after a right result) and LC10 ("Answer again" after a right result) added to the PR block. Decided by the main agent on the engineer's delegation (unattended run). Undo: drop the two shots and LC9, LC10.
- **D16 The homework page offers the answer form (Engineer must look).** By the engineer's decision of 2026-12-25 above: `web-homework` R13 is MODIFIED (its clause on label-pictures, and the steps of R13-S34), so #540 replaces that rule of #495 on purpose. R13-S34 keeps its ID and also its old title, "A label-pictures item has no answer form": `openspec validate --strict` and archive match scenarios by title and refuse a renamed one. The steps, not the title, are the rule. The archive task renames the title in `openspec/specs/` after the sync (the ID and steps unchanged), as #534 and #535 did. No production change: the homework page draws every type that has an `AnswerResult` in the answer frame. The existing approved test `StudentHomeworkDoPage.test.tsx` [R13-S34] is rewritten to the new text; its THEN changes by the engineer's own decision, so this is not a stop-list item. A fresh `reviewer` checks the test diffs in the code phase.
- **D17 R7-S7 and the merged results page (Routine).** The merged page stays. R7-S7's text is unchanged: the clash was only the test's missing stub route `.../answers/unchecked` and a "no main button" assertion broader than the scenario, which hits the teacher's comment button of `web-course-students`. The stub gets the route and the button query is scoped to the item's result rows. This is no weakening: R7-S7 says "no View", which stays asserted (no field, no select, no form; no button in the rows). The test file was added by this change. Decided by the main agent on the engineer's delegation (unattended run). Undo: none short of hiding the teacher's controls.
- **D18 One more shot and live-check item (Routine).** A final shot `homework-label-pictures.png` (1280x800, `en`, a `new` homework, a drag item with an unsaved placement) and live-check item LC11 for the homework page (`ru`, 360 px). Decided by the main agent on the engineer's delegation (unattended run). Undo: drop both.
- **D19 Test runs of #1119 (Routine).** The merge brought "Test runs" of `openspec/workflow.md`: agents run no e2e, one `scripts/full-build` replaces the full runs, a change writes no locks of its own. It applies to the open tasks; the ticked tasks stay as history. Decided by the main agent on the engineer's delegation (unattended run). Undo: none, it is the workflow.

### Research angles agreed

Decided by the orchestrator, unattended: a code `researcher` (registry contract of an answerable type, the #473 code, the frame, the #544 contract as built, the requirements to modify, the tests to change, the open-PR overlap) and one `frontend-researcher` (the whole UI of the answer mode in the three modes, state and focus tables, copy, visual plan, shot list, live-check items). Their conclusions are folded into the decisions above and into design.md "UI design"; the reports are `.agents/reports/ui-item-label-pictures-answer/clarify.md` and `frontend-researcher-1.md`.

### Readings where the issue and the log are silent (not decisions; each is one line to change)

The five readings of design.md (an emptied input reports `null`; a blank text is unlabelled; pool texts are compared exactly; the row label and the thumbnail name; a pool with repeated texts, only a corrupt item).

## Why

The `label-pictures` item (registered by #473, interactive in the type, pick and drag modes) is not answerable in the client: the student labels the pictures but cannot send, and the teacher's results page cannot show the answer. The backend built the check in #544 (item-label-pictures R4: `{answer: [string|null per picture]}`, a mark and the right label per picture). This change adds the student's side to the generic answer frame of #135: the controlled View, the check before "Check", the 400 mapping, the stored answer after a reload and the type's `AnswerResult`.

## What Changes

- The type's `View` becomes controlled when the frame passes `onAnswer`: the answer is one `string | null` per picture in every mode, shown by a text-based `fit` against the (reshuffled) pool, reported on every change; without `onAnswer` it stays the uncontrolled preview View of R3 and R4.
- A `check` before the send: every unlabelled picture is marked "Label this picture." and the first takes focus (the input, the select, or the picture's cell group in the drag mode); a typed text over 100 units is marked too; a 400 at `answer[i]` is shown at picture i; 404 and 413 are the frame's.
- The frame's `disabled` disables every control natively (selection kept); placing, taking back and "Start again" report the new array.
- The type's `AnswerResult`: a row per picture with the mark (icon and hidden word), "Picture n", the thumbnail on its own line, "Your label"/"No label" and, for a wrong picture, "Right answer"; exported for the teacher's pages (#481, #495). The shared `ResultRow` gets one optional `media` slot.
- New strings under `items.labelPictures` in `en` and `ru`.
- The student's homework page offers the same answer form with "Save", with no production change (D16). This replaces on purpose the #495 rule of `web-homework` R13 that a label-pictures item has no answer form.

## Capabilities

### New Capabilities

None. `web-item-label-pictures` exists (#473) and is in `FRONTEND_CAPABILITIES`.

### Modified Capabilities

- `web-item-label-pictures`: ADDED R5 (type and pick modes: controlled View, the check before "Check", 400 at `answer[i]`, `disabled`, frame errors), R6 (drag mode: placing, "Start again", cell-group marks, frame `disabled`, focus), R7 (the stored answer, `AnswerResult`, the teacher's page, "Answer again"); MODIFIED R1 (R1-S1: the entry now has `check` and `AnswerResult`) and R3 (text and R3-S9: local state only without `onAnswer`; the student page is the answer frame).
- `web-homework`: MODIFIED R13 (the clause on label-pictures items and R13-S34, D16). Still 3 ADDED requirements in all; a one-layer frontend change.
- Not modified: `web-content-items`, `web-student-content`, `web-course-students`, and R2 and R4 of `web-item-label-pictures` (no R5 to R7 scenario contradicts an R2 or R4 scenario).

## Impact

- Frontend only: `frontend/src/items/labelPictures/` (`View`, `entry`, new `answer.ts`, new `answerMessages.ts`, `AnswerResult`; the Editor's existing `messages.ts` is not touched), `frontend/src/ui/ResultRows.tsx` and its stylesheet (one optional `media` prop, no containment on rows without it), `i18n/en.json` and `ru.json`, tests and `frontend/e2e/itemLabelPictures.spec.ts`.
- No backend change, no Flyway migration, no new token, icon or dependency, no `.agents/design/` edit, no change of `scripts/check-scenario-coverage.sh`.
- Existing tests that change: `items/labelPictures/entry.test.tsx` (R1-S1), `e2e/itemLabelPictures.spec.ts` (R3-S9) and `pages/StudentHomeworkDoPage.test.tsx` (`web-homework` R13-S34), listed in design.md.

## Out of scope

- The backend check and the answers projection (#544, done); any page code of the teacher's results page, the student's homework page (#495) and the homework review (#481), which draw the type through its registry entry (D16, D17); any edit of the answer frame, `answerProblem` or the editor.
- A drag-and-drop gesture (the drag mode stays select-then-place); a `maxLength` on the typed text; a "sent" signal from the frame; showing the stored text that is not in the pool; the duplicate of the pictures in the View and the result (photo-answer D14).

## Open-PR overlap check (2026-12-25)

On 2026-12-25 the open PRs besides this one are #1129 (tooling, no specs) and #1114 (`web-content-items`): #1114 edits `items/labelPictures/entry.tsx` and no requirement this change modifies.

After the merge of `origin/main` (2026-12-25, #1106 `ui-answer-check-button` merged): that change MODIFIED `web-student-content` R4, R5 and R8 for auto-checked items; this change adapts to it (D14) and copies no requirement of `web-student-content`.
