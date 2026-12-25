# Design: Picture labels item, student answer and result

## Context

The type `label-pictures` is registered (#473, `items/labelPictures/`, 15th entry): an Editor, an uncontrolled `View` in the type, pick and drag modes (state `{key, values, picked}`, reset on `[mode, urls, labels]`), `project` giving `{mode, pictures[{url, alt?}], labels?}` (labels in pick and drag, shuffled), and `PictureFrame`. The backend answer check of #544 is on main (item-label-pictures R4): the body `{answer: [string|null per picture]}` in the picture order for every mode, 400 `answer` (`REQUIRED`, `INVALID_TYPE`, `TOO_SHORT`, `TOO_LONG` for the count) and `answer[i]` (`INVALID_TYPE`, `TOO_LONG` over 100 UTF-16 units counted raw, `INVALID_FORMAT`), a blank or `null` picture `wrong`, the item `correct` iff every picture is, never `unchecked`, `marks` and `acceptedAnswers` (`[label]`) per picture, the stored answer as sent. A type is answerable when its entry has an `AnswerResult` (`ui/LessonItemView.tsx`): the frame (`ui/AnswerFrame.tsx`, #135) then draws the View in a `<form>` with its own "Check" (the #1106 frame: "Check" for an auto-checked item, "Checking…" while busy, no button after a right answer, R4-S21; a stale result kept and marked "Result of your previous answer", R5-S6; focus after a request as R4-S26), the result line, the `AnswerResult` and "Answer again". The frame's value starts as the stored answer, `check(value, content)` runs before the `PUT` and its unit errors reach the View as `errors`, a 400 at `answer[i]` goes to unit `i` through `answerProblem` (`api/studentLessons.ts`), a 400 at `answer` alone is the changed-item banner, `AnswerResult` is not drawn when `itemChanged`, and `key={viewKey}` remounts the View on "Answer again". The twins for wording and structure are `items/matching/` (controlled View, `fit` of a stored answer by text, marks that leave) and `items/sort/` (a script-focusable group with `aria-invalid`), and the archived `ui-item-photo-answer` for the document form.

## Goals / Non-Goals

Goals: the answer mode of the type in the three modes inside the frame as `web-item-label-pictures` R5 to R7 say; the type's `AnswerResult`; the shared `ResultRow` gains one optional `media` slot. Non-goals: proposal.md "Out of scope"; any change of `ui/AnswerFrame.tsx`, `api/studentLessons.ts`, the other types, tokens, icons, dependencies and `.agents/design/`.

## Decisions to check (for the PR)

Each point is "decided by the main agent on the engineer's delegation (unattended run)" (proposal.md "Clarifications"). Numbers are those of `clarify.md`. The issue's Scope, Contract and Decisions win over all of them.

### Engineer must look

- **D1 R1 and R3 of `web-item-label-pictures` are MODIFIED (existing approved tests change).** Question: R1-S1 says the entry has no `check` and no `AnswerResult`, R3's text says "State is local and nothing is sent" and R3-S9 says that on the student page there is "no Send button and no result" (the delta's R3-S9 now says "no Check button" for the lesson preview); the issue's written scope makes the type answerable on that page. Options: (a) MODIFY R1 and R3, each copied whole from `main`, changing only R1-S1's last clause, R3's last sentence and R3-S9's THEN; (b) leave them and let R5 to R7 contradict them. Choice: (a). Reason: the replaced THENs describe the very behaviour the issue replaces; keeping them would contradict the engineer's written decision; R5 to R7 assert the new behaviour with more checks, so no scenario is weakened. R3-S7 (reset) stays for the preview. Changed approved tests: `items/labelPictures/entry.test.tsx` R1-S1 and `e2e/itemLabelPictures.spec.ts` R3-S9 (see "Existing tests this change edits"); the code phase has a fresh `reviewer` check the test diff. Undo: revert the two deltas and the entry fields.
- **D2 Drag mode: the mark stands on the picture's cell group.** Question: the frame focuses the first `[aria-invalid="true"]` after a refused Check, but the empty "Put here" is natively disabled while nothing is selected (R4-S1), so a mark on it cannot take focus. Options: (a) a cell group, a `div` with `role="group"` named "Label for picture n", around the "Put here" or placed button inside the cell's `li` (the `li` keeps its listitem role), always `tabIndex=-1`, with `aria-invalid` and `aria-describedby` only while marked, as `items/sort/entry.tsx` does for its group (D12); (b) make the empty button `aria-disabled` and focusable (changes R4-S1/S2 and the "native `disabled`" rule); (c) mark the first label of the list (the message would not be at the picture). Choice: (a). Reason: it keeps R4 as written and the message beside its picture. Cost: Tab from the group goes on to the next enabled control, so a keyboard student presses Shift+Tab to the list (R6-S3, live check LC6); `aria-invalid` on a group is not a supported state for that role (as Sort and Matching). Undo: one wrapper element and its attributes (option b is a new change to R4).
- **D6 A `media` slot in the shared `ResultRow`, a capped thumbnail.** Question: the result rows need a thumbnail of the picture, and `ui/ResultRows.tsx` has no slot for it; design-code says an image keeps its own ratio and the token `--thumbnail-width` is "the picture thumbnail in the builder editor". Options: (a) one optional `media` prop on `ResultRow` (undefined by default, so no other type changes), the thumbnail the type's 4:3 `PictureFrame` on a `media` line with `width: var(--thumbnail-width); max-width: 100%`; (b) local rows in the type (a local copy of a shared component, the voice-recording F7 finding); (c) no thumbnails (useless on the teacher's page, which shows no View). Choice: (a). Reason: a mixed grid of ratios does not jump, as photo-answer D15; no token changes. The departure from "an image keeps its own aspect ratio" and from the token's stated use is listed here. Undo: drop the prop (the rows then read without pictures).
- **D14 Adapt to the #1106 frame.** Question: this change's delta was written against the old frame ("Send", sending again after any result); `ui-answer-check-button` (#1106, #943), merged into `main`, changed the frame for auto-checked items: the button says "Check" (busy "Checking…"), there is no button after a right answer (R4-S21), a stale result is kept and marked "Result of your previous answer" (R5-S6), and focus after a request follows R4-S26. Options: (A) rename every "Send" to "Check" and "Sending…" to "Checking…" in the delta, design, proposal and tasks and change the behaviour clauses the research lists; (B) rename only what is wrong by behaviour and rely on R4's naming sentence. Choice: A, as #1106 did for the sister types. Reason: the delta must read as the behaviour the tests assert. Deviation from the issue's written scope, by #1106's decision (its proposal item 13): "the answer can be sent again" now holds after a right answer only after an edit or "Answer again"; the button reads "Check" and the busy label "Checking…". Consequences: the runs of R5-S2, R6-S7 and R7-S8 keep the wrong-result run and add an edit-after-a-right-result run; focus after a right result refers to R4-S26; R7-S1 says a `correct` item has no button; R7-S5's "press without a change" holds for a wrong stored answer. `web-student-content` and `ui/AnswerFrame.tsx` are not edited; no requirement is added. Decided by the main agent on the engineer's delegation (unattended run). F15 to F22 (critic round 5): the Russian busy label is the frame's «Проверка…»; R5-S7 and R6-S5 run with every picture labelled or placed, once with a wrong and once with a right result, focus as R4-S26; after a refused Check on an edited right answer "Check" stays shown until the next send, though the View dropped the mark (R4-S24); R3-S2 reads "Check"; R7-S8 names the changed picture; R7-S6 asserts no previous-answer line. Undo: revert the delta commit.

- **D16 The homework page offers the answer form (the engineer's decision of 2026-12-25).** Question: after the merge of `main`, `web-homework` R13 (#495) said a label-pictures item has no answer form (R13-S34), while this change gives the entry an `AnswerResult`, so the homework page draws the form. Options put to the engineer on the red CI; he chose to offer the form. Choice: MODIFY R13 (the one clause and the steps of R13-S34), so #540 replaces that rule on purpose. R13-S34 keeps its ID and its old title "A label-pictures item has no answer form", which no longer describes it: `openspec validate --strict` and archive match scenarios by title and refuse a renamed one. The archive task renames the title in `openspec/specs/` after the sync (the ID and steps unchanged), as #534 and #535 did. Production change: none (`ui/LessonItemView.tsx` frames every type with an `AnswerResult`; the page has no type list). The existing approved test `StudentHomeworkDoPage.test.tsx` [R13-S34] is rewritten to the new text: a changed THEN by the engineer's own decision, so not a stop-list item. A fresh `reviewer` checks the test diffs in the code phase. Undo: a new decision of the engineer.

### Routine

- **D17 R7-S7 and the merged results page.** The merged page stays and R7-S7's text is unchanged. The clash was only in the test: its stub lacks the route `.../answers/unchecked`, and its "no main button" assertion is broader than the scenario and hits the teacher's comment button of `web-course-students`. The stub gets the route; the field, select and form query stays on the whole page at 0, and the item block's only button is the teacher's comment button. No weakening: R7-S7 says "no View", which stays asserted (no field, no select, no form on the page; no other button in the item block). The test file was added by this change. The Playwright half needs no edit (by reading, not run).
- **D18 One more shot and live-check item** for the homework page: `homework-label-pictures.png` in "Shot list" and LC11 in "Live-check items".
- **D19 Test runs of #1119.** The merge brought "Test runs" of `openspec/workflow.md` (no e2e by agents, one `scripts/full-build`, no locks of a change's own); it applies to the open tasks of tasks.md.
- **D3 The check marks every unlabelled picture** and focus goes to the first (Matching R5-S3, Sort): the work left stays visible; cost up to 12 identical messages. Undo: mark only the first.
- **D4 One `fit` for the stored answer.** The View shows, `check` tests and the View reports one `fit(answer, content)`: pad or cut to the picture count; type keeps the text as stored; pick keeps a text only if it is exactly a pool label; drag keeps a text only if an unused pool entry with exactly that text exists, consumed in picture order. A text not in the pool shows unlabelled and `check` returns `REQUIRED` for it (display and send agree). The View reports `fit` when it differs from `answer`, at mount and when the picture count or the pool's set of texts changes (the Matching precedent). Index-based placement is rejected (the backend reshuffles `labels` on every read); showing a stored text that is not in the pool as a placed button is rejected (Check would post a text the student cannot see is wrong). Undo: none short of a new rule.
- **D5 Reset in controlled mode.** R3-S7 stays for the preview. With `onAnswer` the View never resets the frame's answer; only the selected (picked) drag label is cleared when the received `labels` list changes, and then the focus rule of the focus table applies (focus on a "Put here" that the clear disables goes to the first label of the list, else to the cell group of that picture, which is always script-focusable, D12). Rejected: resetting the whole View on a changed key, which would wipe a typed answer on "Reload".
- **D7 A mark leaves when its picture's value changes, once for each `errors` object** (the View records the values in the render that receives a new `errors` identity; the mark shows only while the picture's value equals the recorded one). Reason: photo-answer F1 (a stale mark on a repaired picture). A value changed and changed back does not bring the mark back before the next send.
- **D8 A typed text over 100 UTF-16 units** (raw `length`, as the backend counts) gets `check` `TOO_LONG` with a fix-it message; no `maxLength` (it needs a new `TextInput` prop and cuts a paste silently). A text the backend refuses by its characters (NUL, a lone surrogate) is shown by the 400 at `answer[i]`.
- **D9 "Right answer" only for wrong pictures** (the issue), though the backend sends `acceptedAnswers` for all; a blank stored picture reads "No label". The item result line is the frame's (the type draws the rows only).
- **D10 R2 and R4 are not modified.** The frame's `disabled` and the reporting of "Start again" are new R6 scenarios (R6-S2, R6-S5). No R5 to R7 scenario contradicts an R4 scenario (checked in "Scenario check" below, and redone against R4-S21, R4-S25 and R4-S26 of `web-student-content` after #1106: the controlled View never draws or hides the button, so no R4 scenario of this capability is touched); if a later one would, R4 is MODIFIED then.
- **D11 No change** to `web-content-items`, `web-student-content`, `web-course-students`, `ui/AnswerFrame.tsx` and `api/studentLessons.ts`: `answerProblem` maps `answer[i]` already, and `web-item-label-pictures` is in `FRONTEND_CAPABILITIES` already. After the merge of `main`, `web-homework` R13 does say the type has no answer form; it is MODIFIED (D16).

- **D12 Critic round 1 fixes (`frontend-spec-critic-1.md`).** F1: the drag cell group is a `div` (`role="group"`, accessible name "Label for picture n") around the button inside the `li`; it exists always, only `aria-invalid` and `aria-describedby` depend on a mark. F2: that group is always `tabIndex=-1`, so the focus fallback "else the cell group of that picture" is reachable and focus never lands on `<body>` (Sort sets it only when marked; this differs because the fallback needs it). F3: R5-S1 reports `fit` also when the pool's set of texts changes, as D4 and R6-S1 say. F4: the answer-error mapper is a new file `items/labelPictures/answerMessages.ts`; the Editor's `messages.ts` is not touched. F5: the `ResultRows` containment is set only for a row with `media`; a check proves other rows are unchanged. F6: the result thumbnail is its own line under "Picture n", starting at the result word's x, `--thumbnail-width` wide, capped by `max-width: 100%`. F7 to F11: unit cases for `check` on NUL and lone surrogates, GIVENs naming the modes and the pool, R6-S3's Tab rule aligned with the focus table, a crop shot of the disabled type and pick controls, and the disabled input and select in LC8. F12 (`issue`, info only: the issue's own scope includes the teacher's results page) is not filed: no follow-up work exists. F13 (round 2): the `media` line has `width: var(--thumbnail-width); max-width: 100%` (no percent width relative to the shrink-to-fit `.body`, no `flex` change, no container query), so the thumbnail is `--thumbnail-width` wide whatever the text length and never wider than the column at 360 px; R7-S4 gets a one-word-label bounding-box case. Decided by the main agent on the engineer's delegation (unattended run). Undo: none short of a new rule.
- **D13 Focus after a re-read that takes the focused control away (spec gate request 2; the implementer's step-0 check, verified by the orchestrator).** Question: when a page re-read (a new `labels` list or picture count) leaves the focused control gone or disabled, where does focus go? The cases: in drag, the focused "Put here" disabled by the cleared selection, the placed button "dog, picture 2" whose label left the pool (now a disabled "Put here"), a label of the list whose text left the pool, "Start again" disabled because nothing stays placed, a control of a removed picture; in type and pick, the input or select of a removed picture. Options: (a) reuse the cleared-selection rule: focus to the first label of the list, else the cell group of that control's picture if it exists, else of the first picture; type and pick to the last remaining picture's input or select; (b) focus "Check"; (c) no rule (focus falls to `<body>`). Choice: (a), applied to every such case in one rule, replacing the cleared-selection row and the "no focus move" row; a control that stays enabled keeps focus. Reason: it reuses a rule already written and tested (R6-S6), keeps focus in the work area where the student is, and never lands on `<body>` (design-code "Accessibility"); (b) jumps past the unfinished pictures. Decided by the main agent on the engineer's delegation (unattended run). Undo: send focus to "Check" in the focus table row and R6-S6/R5-S1 lines. Added after critic round 4: While the frame has the View disabled (a `PUT` runs), a re-read moves no focus inside the View; the frame's restore applies after the request and falls back to "Check", else the result line, when the control that had focus at the send is gone.

### Readings where the issue and the log are silent (not decisions; each is one line to change)

1. An emptied input reports `null` (not `""`), so `fit` is idempotent over a stored `null`.
2. A blank text (only spaces) is unlabelled for `check` and for the result ("No label"); whitespace inside a text is kept as typed.
3. Pool texts are compared exactly (case and spacing), so a stored "DOG" against the pool label "dog" shows unlabelled and is refused by `check`, though the backend would accept it as a (wrong or normalised) text; the student relabels.
4. The row label is "Picture n" and the thumbnail is named by its alt text or "Picture n", as the View.
5. A pool whose texts repeat (only a corrupt item) is consumed one entry for each picture, the first unused one first.

## Decisions

1. **Files** (all under `frontend/src/items/labelPictures/`): `answer.ts` (`fit`, `check`, the value helpers), `View.tsx` and `View.module.css` (controlled mode), `AnswerResult.tsx` and `AnswerResult.module.css`, `answerMessages.ts` (new: the unit-error text mapping of the answer mode; the Editor's existing `messages.ts` and its exports stay untouched), `entry.tsx` (the new fields), tests, `frontend/e2e/itemLabelPictures.spec.ts` (the new tests and the R3-S9 edit); `ui/ResultRows.tsx` and `ResultRows.module.css` (the `media` prop) and `ui/ResultRows.test.tsx`; `i18n/en.json` and `ru.json`.
2. **The entry** gains `check` and `AnswerResult`; no `answerBody` (the default `{answer: value}` is right; `check` blocks every blank, so a blank never reaches the backend).
3. **The value** is `Answer = (string | null)[]`, one entry per picture in the stored order in all three modes (type: the typed text; pick and drag: the label text). `check(value, content)` returns `{i: ['REQUIRED']}` for every unlabelled picture (missing, `null`, blank, in pick and drag not exactly a pool label after `fit`) and `{i: ['TOO_LONG']}` for a type text over 100 units; `undefined` is `REQUIRED` for every picture; it never throws.
4. **The View, controlled** (when `onAnswer` is given): it shows `fit(answer)` and calls `onAnswer` with the new fitted array on every change; it keeps no answer of its own; `picked` (drag) is its own state. Without `onAnswer` it is the uncontrolled View of R3 and R4, whatever else is passed. `disabled` is native on every input, select, label, placed button, "Put here" and "Start again" (selection kept, no key handler). `errors` marks pictures (`FieldError`; in drag the cell group, D2) under D7.
5. **Unit-error texts** (`answerMessages.ts`, a new file; not the Editor's `messages.ts`, which has another contract keyed by its Save snapshot): `REQUIRED` and `TOO_LONG` have own texts; `INVALID_FORMAT`, `INVALID_TYPE` and any code with no `fieldErrors.<code>` text read the not-valid text; any other code reads `fieldErrors.<code>`.
6. **`AnswerResult`** returns `null` unless `marks`, `acceptedAnswers` and `answer` are arrays of the picture count (each mark `correct` or `wrong`, each accepted entry an array of strings); otherwise a `ResultRows layout="stacked"` named "Result per picture" with one `ResultRow` per picture: `media` the thumbnail (the type's `PictureFrame`, `loading="lazy"`), label "Picture n", sent "Your label: X" or "No label", and for a wrong picture "Right answer: Y". It reads its props only and is exported from the module (`items/labelPictures`) for the teacher's results page and #481, #495.
7. **`ResultRow` `media`**: one optional node, drawn in the body between the label and the sent line as its own line; undefined by default. The `media` line has `width: var(--thumbnail-width); max-width: 100%` (a fixed width, so the shrink-to-fit `.body` takes its size from it; no percent width, no `flex` change), so the shared `.stacked` list gets no containment (no `container-type`, no query) and a row without `media` has the same DOM and classes as before; `ResultRows.test.tsx` asserts that, and the computed style of an existing type's rows is checked in R7-S4. If a containment were ever needed, it would be set only on a row that has `media` (a modifier class).
8. **Tests**: Vitest per scenario (components with a parent that passes `onAnswer` back, units for `fit`, `check`, `AnswerResult` and `messages`), Playwright against the real backend for R5-S2, R6-S7, R7-S5 and R7-S7 and the fits (R5-S9, R6-S8, R7-S10); stubbed 400s by `page.route`. The camera-free, AT and real-touch points are live-check items, never test claims.
9. **Merge and sharing**: this change touches no shared list; `i18n/en.json` and `ru.json` and `ui/ResultRows` are shared with other open changes, and the merge rule of tasks.md covers it.

No new dependency. No Flyway migration. No new token, icon or `.agents/design/` edit.

## Existing tests this change edits

Rule: only the tests below change, and no assertion is dropped except the THENs D1 replaces, which are named. The implementer confirms the list by grep (`labelPicturesEntry`, `label-pictures`, `answerBody`, `.check`, `AnswerResult`) and by the full suite.

- `frontend/src/items/labelPictures/entry.test.tsx`, `[web-item-label-pictures/R1-S1]`: the three lines `expect(entry.answerBody).toBeUndefined()`, `expect(entry.check).toBeUndefined()` and `expect(entry.AnswerResult).toBeUndefined()` become `answerBody` still undefined, `check` and `AnswerResult` functions. Replaced THEN (D1): "no `check` and no `AnswerResult`". Every other assertion of the test stays.
- `frontend/e2e/itemLabelPictures.spec.ts`, `[web-item-label-pictures/R3-S9]` (the `check(address)` helper, lines 495 to 497): the lesson-preview address keeps all of its assertions (no frame button, no result, nothing sent; its button query takes the name `en.studentLesson.check`, as the sister specs do after #1106); at the student address the assertion that `getByRole('button', {name: en.studentLesson.send})` has count 0 becomes "the button named `en.studentLesson.check` exists once" and the view stays in the answer frame; the assertions that choosing a label sends nothing (`sent` is `[]` after `networkidle`), that no result is drawn before a send, that each file loads and that the student's answer holds no label stay at both addresses. Replaced THEN (D1): "no Send button" on the student page.
- `frontend/src/ui/ResultRows.test.tsx`: new tests for `media` only; the three existing tests stay as they are.
- `frontend/src/pages/StudentHomeworkDoPage.test.tsx`, `[web-homework/R13-S34]` (D16): rewritten to the new scenario text. Replaced THEN, by the engineer's decision: "no "Save", its controls are not disabled, and the panel says "Not answered"". No other test of the file changes.
- `frontend/src/items/labelPictures/TeacherResults.test.tsx` (added by this change, D17): the stub gets `.../answers/unchecked`; the field, select and form query stays on the whole page, the button query asserts that the item block's only button is the teacher's comment button.
- No change expected (the research found no reference; the implementer confirms by grep): `items/labelPictures/View.test.tsx` (the uncontrolled View is unchanged, its R3-S4 and R4 tests pass `onAnswer` nowhere), `items/labelPictures/Editor.test.tsx`, `items/registry.test.tsx` (the `AnswerResult` lines concern `theory`), `ui/AnswerResultItem.test.tsx` and `pages/StudentResultsPage.test.tsx` (their fixtures are other types), `e2e/studentResults.spec.ts`, `e2e/items.spec.ts`, `e2e/russianFit.spec.ts`, `e2e/itemSort.spec.ts`, `e2e/itemWordBox.spec.ts` and the list and count tests (the type is not added or moved).
- After #1106 (D14, task group 7): the unit and e2e tests this change added are renamed and adapted to the new scenario text ("Check", "Checking…", the runs after a right result); besides them only the two D1 tests above change, and any other existing test file edited is named in the PR under the same rule.
- The list may be incomplete: the implementer runs the suites and names any other edit in the PR under the same rule.

## UI design

### Screens touched

- The student's lesson page (`/student/courses/<c>/lessons/<l>`): a label-pictures item now stands in the answer frame with its own "Check" and, after a send or a reload, the result rows under it.
- The teacher's results page (`/teacher/courses/<c>/students/<s>/lessons/<l>`): the same rows under the item heading (`AnswerResultItem` draws the type's `AnswerResult`; the page is not edited).
- The student's homework page (`/student/homework/<id>`, D16): the same View in the answer frame inside the question's content column, with "Save" (secondary, "Saving…") in place of "Check"; wherever R5 and R6 say "Check", this page's button reads "Save" (`web-homework` R13). The page is not edited.
- Not changed: the teacher's editor, "How students see it" and the lesson preview (uncontrolled View; R3 and R4 as before).

### Layout (desktop and 360 px)

- **Student item** (column `--reading-width`, `--space-group` apart): the item title, the View (type or pick: the pictures in one column below 28rem of the View's own width, two from it, each a 4:3 frame over its input or select; drag: hint, the list "Labels", the pictures with their "Put here" or placed button, "Start again"), then the frame's "Check" row and result block (`--space-block`). No card wraps the View or the rows.
- **Marked picture**: the message stands `--space-adjacent` under its control (in drag under the cell's button); the next cell starts `--space-block` after the message.
- **Result rows**: `ResultRows stacked`, rows `--space-group` apart; a row is the mark column (`--icon-size` wide) and the body, one line under another: "Picture n", the thumbnail as its own line, "Your label: X", the muted "Right answer: Y". Every line, the thumbnail too, starts at the x of the result word (the body's start) at every width; the thumbnail is `--thumbnail-width` wide whatever the text length (`width: var(--thumbnail-width); max-width: 100%` on the `media` line), never wider than the column at 360 px. No container query and no media query is used: the thumbnail line is a block with a fixed width capped by its column, so the order and the start x are the same at every width; text wraps (`overflow-wrap: anywhere`), never truncated.

```
 Item title
 [ picture 1 (4:3) ]      [ picture 2 (4:3) ]        type / pick: input or select under each
 [ input: cat      ]      [ input:          ]
                          ! Label this picture.
 [ Check ]
 x Not correct
   v  Picture 1
      [thumb]
      Your label: cat
   x  Picture 2
      [thumb]
      No label
      Right answer: dog
```

### State tables

Rule (the one of photo-answer F8): a control is absent in a state or enabled; it is disabled only by the frame's `disabled` (a `PUT` runs, the stored answers could not be read, or the item is locked), plus the one existing drag rule: an empty "Put here" is disabled while nothing is selected (R4-S1). Nothing is disabled because a result stands.

**Per picture, all modes** (n = position, 1-based):

| # | Picture state | Type (input) | Pick (select) | Drag (cell) | In the value | In `check` |
|---|---|---|---|---|---|---|
| U1 | empty (never labelled, blank text, or a stored label not in the pool, or a stored text over the changed pool) | empty input | "Choose" | cell group around the button "Put here: picture n", disabled unless a label is selected | `null` (type: or a blank text) | `REQUIRED` |
| U2 | labelled | the text | the chosen label | placed button "<label>, picture n", enabled (a press takes it back) | the text | none |
| U3 | typed over 100 units | the text, kept | not reachable | not reachable | the text | `TOO_LONG` |
| U4 | marked by `check` (U1 or U3) | `aria-invalid`, message under the input | the same on the select | the cell group (a `div`, `role="group"`, always `tabIndex=-1`) gets `aria-invalid` and `aria-describedby`; message under its button | unchanged | n/a |
| U5 | marked by a 400 at `answer[n-1]` | as U4, with the not-valid, TOO_LONG or `fieldErrors` text | the same | the same | unchanged | n/a |
| U6 | frame `disabled` | natively disabled, text kept | natively disabled, choice kept | every button natively disabled, selection kept | unchanged | n/a |
| U7 | after a result | unchanged and editable; the frame shows the line "Result of your previous answer" while the answer differs from the checked one | unchanged and editable (the same line) | unchanged and editable (the same line) | unchanged | n/a |
| U7a | right result (`correct`, answer equal to the checked one) | unchanged and editable; no "Check" button (R4-S21); "Answer again" is the only control after the rows; after a refused "Check" on an edited right answer the View drops a picture's mark when its value changes (D7) but the frame keeps its unit errors until the next send (R4-S24), so "Check" stays shown even when the checked answer is restored | the same | the same | unchanged | n/a |
| U8 | stored answer with a label that is gone (the pool lost the text) | empty, or the stored text in type | "Choose" | "Put here" | fitted: `null` | `REQUIRED` (pick, drag) |
| U9 | index at or past the picture count in `errors` | nothing drawn | nothing drawn | nothing drawn | n/a | n/a |

**Per list, drag** (the list of labels, "Put here" buttons, "Start again", the selected label):

| # | List state | Labels | "Put here" (empty) | Placed buttons | "Start again" | Selected |
|---|---|---|---|---|---|---|
| L1 | nothing placed, nothing selected | enabled | disabled | none | disabled | none |
| L2 | one selected | enabled, one `aria-pressed` | enabled | enabled (a press takes the label back) | as L1 or L3 | one |
| L3 | some placed | the rest | as L1 or L2 | enabled | enabled | as L1 or L2 |
| L4 | all placed | "All labels are placed." | none | enabled | enabled | none |
| L5 | frame `disabled` | all disabled | all disabled | all disabled | disabled | kept, dimmed |
| L6 | after "Answer again" (remount) | L1 | | | | none |
| L7 | stored placement after a reload | the unplaced pool texts, in the pool's order | | placed by text | enabled | none |
| L8 | a new `labels` list received | in the new order | as L1 | the placements by text | as L3 | cleared; a placed text not in the new pool shows U8, and focus follows the focus table (D13) |

Marks (U4, U5) and the value are independent of L. A mark at picture n leaves when that picture's value changes (D7); "Start again" removes the marks of the pictures it empties and keeps those of pictures that were already empty.

**Per mode: the check and a 400.** Type: input of picture n (U4); pick: select of picture n (U4); drag: the cell group of picture n (U4). Each `errors` object applies once, in the render that receives it.

**Homework page (D16).** The picture and list states above hold. A right stored answer: no "Save", the rows and "Answer again" (R4-S21). `on review`, `completed`, `done` or locked: controls natively disabled, the rows, no "Save", no "Answer again". A closed lesson: `ClosedQuestion` only, the View is not mounted. The panel says "Not answered", "Not saved" or "Answered"; an untouched item is never "Not saved" (R13-S27). Focus after "Save" is the frame's (R4-S26). No new copy key.

**Scenario check (done before commit).** Every scenario of R5 to R7 was walked against these two tables and the focus table below, state by state: R5-S1 U1, U2, U8 (pick), fit; R5-S2 U2, then the frame; R5-S3 U1 to U4 and U8 (a stored "zebra" shows "Choose" and is refused: the display and the check agree, R5-S3 THEN); R5-S4 U4 to U2 (a mark leaves, focus stays on the changed control, D7); R5-S5 U3 (a blank is `REQUIRED`, not `TOO_LONG`); R5-S6 U5 and U9 (a code at `answer` wins, no mark); R5-S7 U6 (the View moves nothing; focus is restored by the frame to "Check" or the input that had it, never `<body>` at the end); R5-S8 no mark, frame banners; R6-S1 L7 and L8 (fit); R6-S2 L1 to L4 reported arrays (the calls in the scenario follow L2 to L4: "Fox, picture 3" pressed with "dog" selected is the take-back-with-another-selected case of R4-S4 and reports `[null, null, null]`); R6-S3 U1, U4, L1 and L2 (a marked picture's "Put here" is disabled with nothing selected, so the mark stands on the group; focus on the group, Tab and Shift+Tab continue past the disabled buttons); R6-S4 U4 to U2 and U5 (the placement is the value change that clears the mark; "Start again" empties only placed pictures); R6-S5 U6 and L5 (the selection is kept, `aria-pressed` stays); R6-S6 the focus table row by row; R6-S7 L7 on the real backend; R6-S8 U4 and U2 at 360; R7-S1 and R7-S2 U7 and U7a (rows under "Check", or under the View when the answer is right and no button is shown; nothing on the View); R7-S5 L7 and U2; R7-S6 U8 and the changed-item banner; R7-S8 U7 and U7a (an edit after a right result brings "Check" back, restoring hides it, R4-S22); R7-S9 L6; R7-S3 and R7-S4 unit and fit. No scenario allows a control to disappear or be disabled with focus on it and no named target (the R6-S6 re-read row was added for that, D13: the focused "Put here" disabled by the cleared selection, the placed button that loses its label, the gone label, the disabled "Start again" and a removed picture, in drag; the removed picture's input or select in type and pick, R5-S1). The R4 scenarios hold in the controlled mode, the checked ones being R4-S1 (L1), R4-S2 (L1 and L2), R4-S3 to R4-S5 (focus and status rows), R4-S6 (a preview only) and R4-S7 (Tab order); no R5 to R7 scenario contradicts one of them, so R4 is not modified (D10). R2 holds: it concerns the editor.

### Focus after each action

Never `<body>` (design-code "Accessibility": "When the pressed control disappears, focus moves to a named target"). One rule for each transition; "the frame" is `ui/AnswerFrame.tsx`.

| Mode | Transition | Focus goes to |
|---|---|---|
| all | typing, choosing or placing on a marked picture | stays; the mark of that picture leaves |
| all | a mark leaves because the value changed | nothing moves |
| all | the frame disables the View (a `PUT`) | the View moves nothing; after the request the frame restores focus to the control that had it at the send (type, Enter in an input: that input; every other send: "Check"); after a right result the button is gone and web-student-content R4-S26 applies (the result line when focus was on the button, back on the input after Enter in an input), no new rule here |
| all | the frame enables the View again | nothing in the View (the frame's restore above) |
| all | a 409 locks the item | the frame's locked line (web-student-content R8) |
| all | "Answer again" confirmed | the frame's rule ("Check"); the View is remounted empty (L6) |
| type | Check with unlabelled or too long texts | the input of the first marked picture (the frame: first `[aria-invalid="true"]`) |
| type | Check with a 400 at `answer[i]` | the first marked input in document order |
| type | Enter in an input | native form submit; after it the frame restores focus to that input |
| pick | Check with unlabelled pictures or a 400 | the select of the first marked picture |
| pick | a choice made | stays on the select (no list changes) |
| drag | select a label | stays on the pressed label |
| drag | press the selected label again (the selection dropped) | stays on that label; no label is selected |
| drag | press another label | stays on the pressed label (the selection moves) |
| drag | put on picture n (R4-S3) | the label that took its place in the list, else the one before, else the filled button of picture n (it exists: the button is filled by this very press) |
| drag | take back with nothing selected (R4-S4) | the returned label |
| drag | take back with another label selected | stays on picture n's button, now "Put here" |
| drag | "Start again" (R4-S5) | the first label of the list; the button is disabled afterwards |
| drag | Check with unplaced pictures or a 400 | the cell group of the first marked picture (`tabIndex=-1`); Tab goes to the next enabled control after it in the document order (the general rule: "Put here" of a later picture when enabled, a later placed button, else "Start again" when enabled, else "Check"), Shift+Tab to the previous enabled one (a placed button of an earlier picture, else the last label of the list) |
| drag | a new `labels` list or a new picture count arrives (page re-read) and the focused control has disappeared or is disabled afterwards: a "Put here" disabled by the cleared selection; a placed button whose label left the pool (now a disabled "Put here", the picture shows U8); a label of the list whose text left the pool; "Start again" disabled because nothing stays placed; a control of a removed picture (D13), while the frame has not disabled the View | focus goes to the first label of the list, else to the cell group of that control's picture when it still exists, else to the cell group of the first picture (always `tabIndex=-1`, so `focus()` works marked or not); a control that stays and stays enabled keeps focus; nothing else moves; while the frame has the View disabled (a `PUT` runs) the View moves no focus and the frame's restore applies after the request ("Check" when the control is gone) |
| type, pick | a re-read removes the picture whose input or select has focus (D13), while the frame has not disabled the View | focus goes to the input or select of the last remaining picture; every other control stays enabled, so nothing else moves; while the frame has the View disabled (a `PUT` runs) the View moves no focus and the frame's restore applies after the request ("Check" when the input or select is gone) |

Tab order, drag: the labels of the list, then per picture its "Put here" or placed button (the group is never a tab stop, marked or not), "Start again", "Check". Type and pick: the controls in the picture order, then "Check".

### Copy (i18n keys and text)

Neutral tone, sentence case, full stops on messages (as the sibling types). New keys under `items.labelPictures`; `␣` is U+00A0. Reused: `items.labelPictures.view.*` (`answer` "Label for picture n", `choose`, `target`, `targetFor`, `placedFor`, `hint`, `bankName`, `bankEmpty`, `startAgain`, `live.*`, `pictureName`, `loadFailed`), `studentLesson.result.correct|wrong`, `fieldErrors.*`. The frame's keys `studentLesson.check` ("Check", «Проверить»), `.checking` ("Checking…", «Проверка…») and `.previousResult` ("Result of your previous answer", «Результат предыдущего ответа») are the frame's (#1106); this change adds no copy key for them.

| Key | en | ru |
|---|---|---|
| unitErrors.REQUIRED | Label this picture. | Подпишите эту картинку. |
| unitErrors.TOO_LONG | The label is longer than {{max, number}} characters. Shorten it. | Подпись длиннее {{max, number}}␣символов. Сократите её. |
| unitErrors.invalid (`INVALID_FORMAT`, `INVALID_TYPE`, a code with no `fieldErrors` text) | This label is not valid. Reload the lesson and label this picture again. | Эта подпись недопустима. Загрузите урок заново и снова подпишите картинку. |
| unitErrors, other codes | `fieldErrors.<code>` | `fieldErrors.<code>` |
| result.perPicture | Result per picture | Результат по картинкам |
| result.yourLabel | Your label: {{label}} | Ваша подпись: {{label}} |
| result.noLabel | No label | Без подписи |
| result.rightAnswer | Right answer: {{answer}} | Правильный ответ: {{answer}} |

### A11y (focus order, keyboard, aria-*)

- Type: a native `<input>` with the `aria-label` "Label for picture n"; pick: a native `<select>`; drag: native `<button type="button">`s with no key handler (Enter and Space act as a press); the View never submits the form, only "Check" and Enter in a type input do.
- A marked control has `aria-invalid="true"` and `aria-describedby` naming its message (`FieldError`, alert icon and text, no `role="alert"`); in drag the cell group, a `div` around the button inside the cell's `li` (the `li` keeps its listitem role, so the list has one listitem per picture), has `role="group"` and the name of the picture's `answer` label always, `tabIndex=-1` always, and `aria-invalid` and `aria-describedby` only while marked.
- The status of the drag mode is one polite `LiveStatus`, present before its first text, written only by the student's own actions (R4-S7); the frame's live regions are not written by marks or by a refused Check.
- Result rows: an ordered list named "Result per picture"; each mark is an icon (`aria-hidden`) and a visually hidden word; no row is a tab stop; the thumbnail is named by the picture's alt text or "Picture n".
- Disabled controls use the native `disabled` attribute, `--opacity-disabled` and `cursor: not-allowed`; hover rules apply under `@media (hover: hover)` and only to enabled controls.

### Components and tokens

Reused: `TextInput`, `Select`, `Button`, `LiveStatus`, `UnitMessages`, `FieldError`, `ResultRows`/`ResultRow` (one additive optional `media` prop), `PictureFrame`, `PlainText`, `ItemBoundary`. No new component, icon, token or dependency. Tokens used: `--space-adjacent`, `--space-inline`, `--space-group`, `--space-block`, `--thumbnail-width`, `--icon-size`, `--icon-size-small`, `--color-success-text`, `--color-danger-text`, `--color-text-muted`, `--color-surface-sunken`, `--color-divider`, `--border-width`, `--border-width-strong`, `--opacity-disabled`, `--focus-offset`, `--radius`, `--text-base`, `--text-small`, `--text-reading`, `--weight-strong`.

### Visual plan per screen and state

Hierarchy everywhere: primary is the frame's "Check" (one primary per item, none after a right answer); secondary the pictures and their controls; tertiary the hints, the list caption and the result's right-answer line.

- **Type, empty and labelled (U1, U2).** As today: one column below 28rem of the View's own width, two from it; the 4:3 frame over the input; `--space-block` between cells, `--space-adjacent` inside a cell. No change.
- **Pick.** The select under the frame; no change.
- **Drag, stored placement after a reload (L7).** The list holds the unplaced labels, each placed label stands in its picture's button (`.placed`, centred, `--text-reading`), "Start again" enabled; hint, caption and list as today.
- **Marked picture (U4, U5), type and pick.** The existing field error: strong danger edge on the control, alert icon at `--icon-size-small`, message in `--color-danger-text` at `--text-small` under the control; `--space-adjacent` between. No new CSS beyond passing `error`.
- **Marked picture, drag.** The cell group (the `div` of U4, inside the `li`) wraps the button; the button's edge becomes `--color-danger-text` at `--border-width-strong` with padding reduced by the difference (the `.label[aria-pressed]` technique), the message below it. The button keeps `--opacity-disabled` when nothing is selected; the message is at full opacity and carries the error. The global `:focus-visible` outline on the group (offset `--focus-offset`) is visible after a keyboard Check and not clipped by the cell (`overflow` visible).
- **Disabled (U6, L5).** `.label:disabled, .placed:disabled` get `--opacity-disabled` and `cursor: not-allowed`, the hover rules gain `:not(:disabled)`; a pressed label keeps its accent fill dimmed. No layout shift (the control heights are fixed by `min-block-size`).
- **Result block under "Check" (`AnswerResult`).** Under the frame's result line, `ResultRows stacked`. Row: mark icon (`--icon-size-small` in the `--icon-size` column; success or danger colour; hidden word) | body, every line starting at the x of the result word: "Picture n" (600, base), the thumbnail as its own line (4:3, `width: var(--thumbnail-width); max-width: 100%`, `--color-surface-sunken`, `--color-divider`, `--radius`), "Your label: X" (base) and, for wrong, "Right answer: Y" (muted, `text-wrap: pretty`).
- **Result, blank picture.** Mark `wrong`, "No label" (muted), then "Right answer: Y". **Correct picture:** mark `right`, "Your label: X", no right-answer line. **Picture fails to load:** the frame's placeholder icon and `loadFailed`; the row still reads.
- **Changed item or units that do not line up.** `AnswerResult` returns `null`; the page shows the item result alone (and the note).
- **Teacher's results page.** The same rows under the heading and the result line; no View above, so the thumbnails are the only pictures.
- **Homework page (D16), `/student/homework/<id>`.**
  - Hierarchy: primary is the bar's "Send to <name>"; secondary the item's "Save" and the pictures with their controls; tertiary hints and right-answer lines.
  - `new` or `returned`, editable: the View as on the lesson page inside the question's content column, then "Save" (secondary), then the result block and "Answer again". Panel state "Not answered", "Not saved" or "Answered".
  - Right stored answer: no "Save", rows and "Answer again" (R4-S21).
  - `on review`, `completed`, `done` or locked: controls natively disabled at `--opacity-disabled`, rows shown, no "Save", no "Answer again"; the page status line says why.
  - Closed lesson: `ClosedQuestion` only.
  - Tokens and components: all reused; none new. Density as the other homework questions.

### Live-check items

1. **LC1** `/student/courses/<c>/lessons/<l>`, student, `en`, iPhone Safari and Android Chrome, a drag item: select by tap, place, take back, "Start again"; no page jump after a tap (the `preventScroll` path). Not a shot: a real touch.
2. **LC2** the same route, `ru`, 360 px, all three modes with 100-character labels, one an unbroken word: marked states, the result rows with thumbnails, no horizontal scroll, long Russian wraps. Not a shot: phone width and locale.
3. **LC3** screen reader (VoiceOver iOS, NVDA): after a refused Check in each mode, what is read on the focused input, select and the drag cell group ("Label for picture 2, group", the message as description); the live status after each drag action. Reason: AT output, `aria-invalid` on a group.
4. **LC4** real backend, two reloads: place labels, Check, reload twice: the pool order changes, the placements stay; the teacher then edits a label: the changed-item note, the changed picture empty, a Check refused with the message at that picture. Reason: the reshuffle and two sessions.
5. **LC5** two sessions: the teacher adds or removes a picture, or removes a label, after the student's answer; the student sends: the 400 at `answer` (the changed-item banner) or `answer[i]` (the message at picture i). Reason: the backend codes of #544 as built.
6. **LC6** keyboard only, drag, `en`: Check with nothing placed; the focus lands on the first cell group, Shift+Tab to the list, place, Tab to the next marked picture, Check. Reason: Tab continues past the disabled buttons (D2).
7. **LC7** the teacher's results page, `ru`, a 12-picture item answered wrong: page length, lazy thumbnails, 200 percent zoom and 320 px reflow of the rows.
8. **LC8** Windows high contrast or `forced-colors`: the pressed label, the danger edge on a marked cell, the mark icons beside their hidden words, and the disabled input and select (text still readable) at 200 percent zoom and in forced colours. Reason: no shot.
9. **LC9** (D14) type, pick and drag, real backend: Check a right answer, then edit one picture: "Check" returns and the previous-answer line shows; restore the answer: "Check" and the line go again (web-student-content R4-S22, R5-S6), and no request is sent.
10. **LC10** (D14) "Answer again" after a right result in each mode: an empty View with "Check" back and focused (R7-S9).
11. **LC11** (D18) `/student/homework/<id>`, student, `ru`, 360 px, a drag item with 100-character labels and a result: no horizontal scroll inside the number-column grid; "Save" and a focused control not hidden under the sticky bar. Not a shot: phone width and locale.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `project-rules.md#Base rules`: "All colours, fonts, sizes, spacing, radii and shadows are tokens ... CSS has no raw colours and no raw px or rem lengths ... `.ts` and `.tsx` files have no inline styles; pages ... set no `className`." "Buttons never touch fields, cards or each other."
- `project-rules.md#Resolved conflicts`: C3 "Reuse an existing token first"; C6 reduced motion keeps state feedback; C7 "Native elements first ... Never add key handlers to a `<button>`"; C9/C18 touch floor 24 CSS px, `--control-height`; C10 "a message says what happened and how to fix it"; C11 ru «»; C14 empty states are text; C16 no new icon set.
- `design-code.md#Direction`: "Status is never colour alone: success, neutral and danger always carry an icon and a word"; the accent is never for status.
- `design-code.md#States`: Focus "`--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`"; Disabled "`--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute"; Error "a `--border-width-strong` `--color-danger-text` border, an alert icon at `--icon-size-small` and the message below it in danger text at `--text-small`; `aria-invalid="true"` and `aria-describedby`"; "Hover is applied only under `@media (hover: hover)`."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary ... one primary per group"; quiet button for "Start again"; "Do not append arrows to button text."
- `design-code.md#Components/Fields`: "A field is a label (600), the control, an optional hint ... and an error, with `--space-adjacent` between them." Select: native `<select>`.
- `design-code.md#Components/Lesson and homework (student)`: text column `--reading-width`; "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral)"; an image keeps its ratio, the 4:3 frame only until loaded (a departure for the result thumbnail, D6).
- `design-code.md#Space and shape`: "A box is a surface fill plus a divider; a card is not wrapped around everything"; "Parents lay children out with `gap`"; "Transitions: background-color, border-color, color and opacity only".
- `design-code.md#Type` and `#Layout and screens`: "Never below `--text-small`"; "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never `<body>`"; "After a form request ends ... focus returns to the control that had it when the request started"; "a field error keeps the focus on that field"; "Icons that carry no information are `aria-hidden`".
- `design-code.md#Copy and languages`: neutral, sentence case, second person, no apologies; ru formal «вы», imperative messages, ё, U+00A0 between a number and its unit.
- `checklist.md#Forms`: "Errors inline next to fields"; `#Accessibility`: "Async updates ... need `aria-live="polite"`", "Images need `alt`"; `#Touch & Interaction`: "Drag/swipe/pinch/path gestures need tap/click and keyboard alternatives" (the drag mode is select-then-place, no drag gesture).
- `accessibility.md#Dragging movements (2.5.7)` and `accessibility-patterns.md#Dragging movements`: a single-pointer alternative; met by select-then-place buttons. `accessibility.md#Error handling (3.3.1, 3.3.3)`: "Show each error under its field, set `aria-invalid="true"` ... link the message with `aria-describedby`". `#Live regions (4.1.3)`: one polite status, present before its first text.
- `refactoring-ui-patterns.md#Dropdowns and menus`: "Prefer a native `<select>` for choosing one value."; `#Text wrapping and truncation`: "Don't truncate ... error messages."
- `critique-rubric.md`: Nielsen 5 (constraints before errors), 9 (the error next to its source); personas Sam (keyboard and screen reader), Casey (phone), Riley (0 labels, long text, reload mid-flow).
- `visual-criteria.md` 6: "Do empty, loading and error states keep the layout steady, with no jumps?"; `visual-layout.md`: "Does DOM and focus order still agree with the visual order?"
- `web-student-content` R4 (after #1106): "Check" for an auto-checked item, "Checking…" while busy, no button after a right answer (R4-S21), it comes back on an edit (R4-S22), Enter sends nothing while it is hidden (R4-S25), focus after a request (R4-S26); R5-S6 the muted line "Result of your previous answer".
- `design-code.md#Components/Lesson and homework (student)`: homework questions sit in a grid with a number column of `--control-height` (`--space-block` on phones); "Result lines are icon + word"; below `59rem` "Your answers" moves below the text.
- `web-homework` R13: "Each item is saved by its own "Save""; the panel states "Not answered", "Not saved", "Answered".
- `web-student-content` R4-S18: "`check` returns only units its `View` marks"; R5-S1 "each result word is visible once for the item"; R5-S9 "every line starts at the same horizontal position as the word of the item result line".

### Shot list

Desktop 1280x800, `en`, into `frontend/screenshots/ui-item-label-pictures-answer/`, real backend where possible; phone and `ru` are the phone assertions and the live check. No "before" shot is needed (no disabled state existed before).

Full screens (5):

1. `student-type-result.png`: a type item answered with one wrong and one blank picture: View, "Check", the result line, the rows (R7).
2. `student-pick-stored.png`: a pick item after a reload: the selects hold the stored labels, result "Correct" with all rows right, no "Check" button and "Answer again" the only control after the rows (R4-S21).
3. `student-drag-stored.png`: a drag item after a reload: placed buttons, the list with the rest, "Start again" enabled, the rows under it (R6, R7).
4. `student-drag-marked.png`: a drag item after a keyboard Check with two pictures unlabelled: the first cell group focused (ring visible), messages under both, the list above.
5. `teacher-results.png`: the teacher's results page with the same answer, the rows under the heading.

Crops (shots 6 to 13), each a state of a changed component the full screens do not show:

6. `type-marked.png`: an input with `aria-invalid`, the message, the ring.
7. `pick-marked.png`: a select marked and focused.
8. `drag-held.png`: a held `PUT`: list, placed buttons and "Start again" dimmed, the pressed label kept, the frame's button "Check" reading "Checking…".
9. `drag-selected.png`: one label selected with "Put here" enabled on the empty pictures (L2 under the frame).
10. `result-rows.png`: one row of each kind: right, wrong with the right answer, blank "No label", a long Cyrillic label wrapping.
11. `type-too-long.png`: a 101-unit text marked with the `TOO_LONG` message.
12. `drag-400-marked.png`: a stubbed 400 at `answer[1]` `INVALID_FORMAT` marking picture 2.
13. `type-pick-held.png`: a type input and a pick select natively disabled during a held `PUT`, text and choice kept, the button "Checking…", `--opacity-disabled`.

One more full screen, added by D18 (beside the 13 above and the two of D15):

- `homework-label-pictures.png`: full screen, desktop 1280x800, `en`, student, `/student/homework/<id>`, a `new` homework with a drag item with one placement not saved: "Save", the panel "Not saved", the bar "Not saved: 1". Reason: the second screen the decision changes. The read-only look is the disabled state of crops 8 and 13, not shot again. No "before" shot (the before is the bare View of R3).

Not shot, with the reason: the preview and the lesson preview View (unchanged); a failed picture in a result row (`PictureFrame` is shared and shot in #473); the changed-item note (the frame's, shot in #135); the restart dialog; `ru` and 360 px; the held-answers state of the frame's own parts (its look is the frame's; the View's disabled controls are shots 8 and 13).

## Risks / Trade-offs

- **Drag mode, a check mark and Tab.** The group (always script-focusable) sits below the list and every "Put here" is disabled until a label is selected, so Tab goes on to "Start again" or "Check" and the student presses Shift+Tab to the list. Same as Sort; live check LC6; the cost of keeping R4 (D2).
- **A stored answer with extra entries** (a picture removed by the teacher): without the mount report the frame would send the longer array and the backend would answer a 400 at `answer` (the changed-item banner). The mount report removes it (R7-S6); if it were dropped, `check` alone would not be enough.
- **A mark that survives an edit** (photo-answer F1): D7 and R5-S4, R6-S4 prove it for each mode.
- **Page height.** On the student page the View and the result both show the pictures (12 pictures, about 100 rem twice). Accepted as photo-answer D14; the frame cannot pass a "View is above" flag.
- **TOO_LONG on the raw text.** The client counts the raw `length`, as the backend does (`LabelPicturesItemType.java`); a future backend change to the trimmed text would refuse by the client a text the backend would accept.
- **`aria-invalid` on a group or button** is not a supported state for those roles; the frame's `[aria-invalid]` query needs it (as Sort and Matching).
