# Picture labels item: student answer and result

## Clarifications

Unattended run (orchestrator mode). The issue's Scope, Contract and Decisions (#540) are the engineer's own and win over any point below. No question was put to the engineer; every point below was decided without an answer, as marked. The sources are `.agents/reports/ui-item-label-pictures-answer/clarify.md` (D1 to D11) and `frontend-researcher-1.md`; where the researcher's report differs from a decision of `clarify.md`, the decision wins (D10: R4 stays unmodified, the frame's `disabled` and the reporting of "Start again" are new R6 scenarios). The model is the archived `ui-item-photo-answer` (#480) and the multi-unit types (matching, sort, dropdown), whose review findings are applied up front (the lessons are named in design.md).

### The engineer's written decisions (issue #540, "Scope", "Contract", "Decisions")

- The student sends the answer of a `label-pictures` item from the lesson page and reads the result; this change adds only the type's answer body and result view to the generic frame of #135 (send button, busy state, 404/413/400 handling, stored answers, `itemChanged`).
- Send is possible when every picture has a label; the first without one gets "Label this picture" and focus.
- A 400 shows messages at the picture by path `answer[i]`; 404 and 413 follow the frame of #135.
- The result is `correct` only if every picture is right (in the type mode the typed text is compared after the answer normalisation of answers R4 and R5, so case and spacing do not matter); on `wrong` each picture shows its mark and the right label (a mark per unit and the right answer come from the backend result).
- After a reload the stored labels are placed; the `labels` list is reshuffled by the backend on every read, so the position of labels in the pool may change between visits (stated in the spec).
- Contract: `PUT .../items/{itemId}/answer` returns 200 `{itemId, result, submittedAt}`; one identical 404 `NOT_FOUND`; 400 `VALIDATION_FAILED` with `errors`; 413 over 64 KiB; 403 for a teacher or admin; the answers entries `{itemId, result, answer, submittedAt, itemChanged, acceptedAnswers, marks}` and the teacher's with `item`; the answer body `{answer: [string|null per picture]}` for every mode, pictures in stored order, up to 100 UTF-16 units, a blank is unanswered; `acceptedAnswers` per picture `[label]`.
- UI strings in `en` and `ru`; result lines are icon plus word (`right`, `wrong`, `clock`), never colour alone; the answer is sent only on the send button; while the request runs the controls are disabled and the button shows a busy label; the answer can be sent again; the frame is #135's; the answer body, check and results projection are #544's, used exactly as defined there; the frontend never compares answers itself.
- Size: 3 requirements: R5 typing and picking, R6 placing, R7 the result and the stored answer.

### Decided by the main agent on the engineer's delegation (unattended run)

Each point below is "decided by the main agent on the engineer's delegation (unattended run)". design.md "Decisions to check" gives the question, the options, the reason and the undo of each.

**Engineer must look: D1, D2 and D6.**

- **D1 R1 and R3 of `web-item-label-pictures` are MODIFIED (Engineer must look).** R1-S1 (the entry now has `check` and `AnswerResult`, still no `answerBody`); R3's text (local state only without `onAnswer`) and R3-S9 (the lesson-preview half stays; the student-page half's "no Send button and no result" becomes "the view is in the answer frame (R5)"). Each is copied whole from `main`; every scenario ID is kept and R3-S7 (reset) stays for the preview. Changed approved tests: `items/labelPictures/entry.test.tsx` R1-S1 and `e2e/itemLabelPictures.spec.ts` R3-S9; not a weakening: the replaced THENs describe the behaviour the issue's written scope replaces, and R5 to R7 assert the new behaviour with more checks. A fresh `reviewer` checks the test diff in the code phase.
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
- **D13 Focus after a re-read that takes the focused control away.** In drag, when a new `labels` list or picture count leaves the focused control gone or disabled (a "Put here" disabled by the cleared selection, a placed button whose label left the pool, a label of the list that left the pool, "Start again" disabled, a control of a removed picture), focus goes to the first label of the list, else the cell group of that control's picture, else of the first picture; in type and pick, a removed picture's input or select moves focus to the last remaining picture's input or select. R6-S6 and R5-S1 are extended; While the frame has the View disabled (a `PUT` runs), a re-read moves no focus inside the View; the frame's restore applies after the request and falls back to "Send" when the control that had focus at the send is gone.  no requirement is added. Decided by the main agent on the engineer's delegation (unattended run). Undo: send focus to "Send" instead.
- **D11** No change to `web-content-items`, `web-student-content`, `web-course-students`, `ui/AnswerFrame.tsx` or `api/studentLessons.ts`; `web-item-label-pictures` is in `FRONTEND_CAPABILITIES` already.

### Research angles agreed

Decided by the orchestrator, unattended: a code `researcher` (registry contract of an answerable type, the #473 code, the frame, the #544 contract as built, the requirements to modify, the tests to change, the open-PR overlap) and one `frontend-researcher` (the whole UI of the answer mode in the three modes, state and focus tables, copy, visual plan, shot list, live-check items). Their conclusions are folded into the decisions above and into design.md "UI design"; the reports are `.agents/reports/ui-item-label-pictures-answer/clarify.md` and `frontend-researcher-1.md`.

### Readings where the issue and the log are silent (not decisions; each is one line to change)

The five readings of design.md (an emptied input reports `null`; a blank text is unlabelled; pool texts are compared exactly; the row label and the thumbnail name; a pool with repeated texts, only a corrupt item).

## Why

The `label-pictures` item (registered by #473, interactive in the type, pick and drag modes) is not answerable in the client: the student labels the pictures but cannot send, and the teacher's results page cannot show the answer. The backend built the check in #544 (item-label-pictures R4: `{answer: [string|null per picture]}`, a mark and the right label per picture). This change adds the student's side to the generic answer frame of #135: the controlled View, the Send check, the 400 mapping, the stored answer after a reload and the type's `AnswerResult`.

## What Changes

- The type's `View` becomes controlled when the frame passes `onAnswer`: the answer is one `string | null` per picture in every mode, shown by a text-based `fit` against the (reshuffled) pool, reported on every change; without `onAnswer` it stays the uncontrolled preview View of R3 and R4.
- A `check` before the send: every unlabelled picture is marked "Label this picture." and the first takes focus (the input, the select, or the picture's cell group in the drag mode); a typed text over 100 units is marked too; a 400 at `answer[i]` is shown at picture i; 404 and 413 are the frame's.
- The frame's `disabled` disables every control natively (selection kept); placing, taking back and "Start again" report the new array.
- The type's `AnswerResult`: a row per picture with the mark (icon and hidden word), "Picture n", the thumbnail on its own line, "Your label"/"No label" and, for a wrong picture, "Right answer"; exported for the teacher's pages (#481, #495). The shared `ResultRow` gets one optional `media` slot.
- New strings under `items.labelPictures` in `en` and `ru`.

## Capabilities

### New Capabilities

None. `web-item-label-pictures` exists (#473) and is in `FRONTEND_CAPABILITIES`.

### Modified Capabilities

- `web-item-label-pictures`: ADDED R5 (type and pick modes: controlled View, Send check, 400 at `answer[i]`, `disabled`, frame errors), R6 (drag mode: placing, "Start again", cell-group marks, frame `disabled`, focus), R7 (the stored answer, `AnswerResult`, the teacher's page, "Answer again"); MODIFIED R1 (R1-S1: the entry now has `check` and `AnswerResult`) and R3 (text and R3-S9: local state only without `onAnswer`; the student page is the answer frame).
- Not modified: `web-content-items`, `web-student-content`, `web-course-students`, and R2 and R4 of `web-item-label-pictures` (no R5 to R7 scenario contradicts an R2 or R4 scenario).

## Impact

- Frontend only: `frontend/src/items/labelPictures/` (`View`, `entry`, new `answer.ts`, new `answerMessages.ts`, `AnswerResult`; the Editor's existing `messages.ts` is not touched), `frontend/src/ui/ResultRows.tsx` and its stylesheet (one optional `media` prop, no containment on rows without it), `i18n/en.json` and `ru.json`, tests and `frontend/e2e/itemLabelPictures.spec.ts`.
- No backend change, no Flyway migration, no new token, icon or dependency, no `.agents/design/` edit, no change of `scripts/check-scenario-coverage.sh`.
- Existing tests that change: `items/labelPictures/entry.test.tsx` (R1-S1) and `e2e/itemLabelPictures.spec.ts` (R3-S9), listed in design.md.

## Out of scope

- The backend check and the answers projection (#544, done); the teacher's results page and the homework review (#481, #495), which only mount the exported `AnswerResult`; any edit of the answer frame, `answerProblem` or the editor.
- A drag-and-drop gesture (the drag mode stays select-then-place); a `maxLength` on the typed text; a "sent" signal from the frame; showing the stored text that is not in the pool; the duplicate of the pictures in the View and the result (photo-answer D14).

## Open-PR overlap check (2026-12-25)

The open PRs #1095, #1094, #1093, #1091, #1062 and #1045 touch none of `web-item-label-pictures`, `items/labelPictures/`, `items/registry.ts`, `ui/AnswerFrame.tsx`, `api/studentLessons.ts`, `items/resultUnits.ts` and `ui/ResultRows`; #1094 and #1091 modify other requirements, which this change does not copy or touch.
