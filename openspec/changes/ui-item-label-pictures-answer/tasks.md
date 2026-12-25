# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title; tests and code are reviewed together at the code gate. Targeted Playwright runs use `desktop-chromium` with `--grep-invert zshots` while the temporary zshots spec exists. Read design.md before the first group (twins: `items/matching/` for the controlled View, `fit`, the marks that leave and `AnswerResult`; `items/sort/entry.tsx` for the script-focusable group with `aria-invalid`; `items/photo-answer/AnswerResult.tsx` for the thumbnail; `e2e/studentSetup.ts` for the student fixtures). Each slice aims at an agent context under about 150k.

## Run rules

- **Machine load.** Every Vitest run sets `VITEST_MAX_WORKERS=4`. A full Vitest run (`npm --prefix frontend run test`) goes through `lockf -k /tmp/teachdash-unit.lock`. The test-runner's full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background (the wait for the lock counts against the command timeout). Targeted Playwright runs take no lock and use `--workers=2`.
- **Merge rule.** After the last slice and before the test-runner's full run, the final shots and the PR-level reviews, fetch and, if `origin/main` moved, merge it into the change branch with a plain merge commit (never a rebase, never a force-push). A mechanical conflict in that merge (a shared list, i18n keys, a registry entry) is resolved by keeping both sides; a real clash of behaviour is not guessed: return it with the files named. After the reviews start, `main` is merged again only when the engineer asks.
- The stack runs on the default ports, compose project `teachdash-claude`; `docker compose up --build --wait` is allowed. No `.env` file and no `infra/dev.env` is read.
- From the merge e2e3c3497 on, "Test runs" of `openspec/workflow.md` applies to the open tasks (D19); it replaces the locks and full runs above.
- `ui/AnswerFrame.tsx` and `api/studentLessons.ts` are not edited by this change; `ui/ResultRows.tsx` is edited only to add the optional `media` prop (D6).

## 1. The strings, `fit`, `check`, the `media` slot, `AnswerResult` and the entry (R5-S3, R5-S5, R6-S3, R7-S1 to R7-S4, R1-S1, R3-S9)

- [x] 1.1 The copy keys of design.md "Copy" in `en.json` and `ru.json` (`items.labelPictures.unitErrors.*`, `result.*`), with the U+00A0 before «символов». Test: the key parity check of the existing i18n tests.
- [x] 1.2 `items/labelPictures/answer.ts`: `fit(answer, content)` (D4), the value helpers and `check(value, content)` (`REQUIRED`, `TOO_LONG`, never throws), `answerMessages.ts` (new file: the unit-error texts, D8 and the 400 mapping; the Editor's `messages.ts` stays as is). Tests (unit): web-item-label-pictures/R5-S3 and R5-S5 (the `check` halves, with the NUL and lone-surrogate cases), R6-S3 (the `check` half), the `fit` rules of R5-S1 and R6-S1.
- [x] 1.3 `ui/ResultRows.tsx` and `ResultRows.module.css`: the optional `media` node of `ResultRow`, undefined by default, no `container-type` on the shared list, the `media` line `width: var(--thumbnail-width); max-width: 100%`. Tests: new cases in `ui/ResultRows.test.tsx` (a row with `media` draws it between the label and the sent line as its own line; a row without it has the same DOM and classes and no containment (R7-S4); the three existing tests stay).
- [x] 1.4 `AnswerResult.tsx` and `AnswerResult.module.css` (the rows of design.md decision 6, the thumbnail through `PictureFrame`), exported from the module; the entry gains `check` and `AnswerResult` (no `answerBody`). Tests: web-item-label-pictures/R7-S1 to R7-S4 (R7-S4: the x of every line and the thumbnail width, also for a one-word label, by bounding boxes at desktop and 360 px), R7-S8 (the component half over stubbed requests), R1-S1 (the edited test of design.md "Existing tests this change edits").
- [x] 1.5 The edit of `e2e/itemLabelPictures.spec.ts` R3-S9 as design.md says (the student address now has "Check"; the lesson-preview address and every other assertion unchanged).
- [x] 1.6 Run lint, format check, `VITEST_MAX_WORKERS=4` unit tests of the touched files, build, `scripts/check-scenario-coverage.sh` and `itemLabelPictures` (R3-S9) on `desktop-chromium` with `--workers=2`.

## 2. The controlled type and pick View (R5)

- [x] 2.1 `View.tsx` and `View.module.css`: the controlled mode for type and pick (the shown value is `fit(answer)`, one report per change, the mount report when `answer` does not fit and the report when the picture count or the pool's set of texts changes (R5-S1), native `disabled`, the marks of `errors` with D7, `FieldError` messages, `aria-invalid` and `aria-describedby`); the uncontrolled mode unchanged. Tests (Vitest, a parent passing `onAnswer` back): web-item-label-pictures/R5-S1 (including the removed picture with focus, D13, and the same re-read during a `PUT`: no focus move in the View, the frame restores to "Check"), R5-S3, R5-S4, R5-S5, R5-S6, R5-S7, R5-S8 (the marks, the 400 mapping, the frame's banners over the frame with stubbed requests), and the uncontrolled R3-S2, R3-S3 and R3-S7 still green.
- [x] 2.2 Playwright: web-item-label-pictures/R5-S2 (real backend: type and pick sent and read back), R5-S6 (a stubbed 400 with `page.route`), R5-S7 (the held `PUT`, focus restored to "Check" and to the input after Enter), R5-S9 (360 px, 320 px, `ru`, `phone-chrome` and `phone-safari` once).
- [x] 2.3 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh` and `itemLabelPictures` on `desktop-chromium`, then on `phone-chrome` and `phone-safari` once.
- [x] 2.4 Working shots (not the final ones): the full screens and crops of design.md "Shot list" that exist by now (1, 2, 6, 7, 11, 13), by `.agents/zshots.md`, so the UI can be looked at before the last slice; fix what the look shows.

## 3. The controlled drag View (R6)

- [x] 3.1 `View.tsx` and `View.module.css`: the controlled drag mode (the placements by text, the bank as the unconsumed pool, the reports of placing, taking back and "Start again", the cleared selection on a new `labels` list with its focus rule, native `disabled` with `.label:disabled` and `.placed:disabled`, the cell group, a `div` with `role="group"` and always `tabIndex=-1` around the button inside the `li` (the `li` keeps its listitem role), with `aria-invalid` and `aria-describedby` only while marked, the hover rules gain `:not(:disabled)`); R4 behaviour unchanged. Tests (Vitest): web-item-label-pictures/R6-S1 to R6-S6 (R6-S6 one case at a time over the focus table, including the re-read cases of D13: the placed button that loses its label, the gone label, the disabled "Start again", the removed picture, and the same re-reads during a `PUT`: no focus move in the View, the frame restores to "Check"), and the uncontrolled R4-S1 to R4-S7 still green.
- [x] 3.2 Playwright: web-item-label-pictures/R6-S7 (real backend: place by keyboard, send, two reloads, the refused Check marking and focusing the group), the stubbed 400 of R6-S4, the held `PUT` of R6-S5, R6-S8 (360 px, 320 px, `ru`, `phone-chrome` and `phone-safari`).
- [x] 3.3 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh` and `itemLabelPictures` on `desktop-chromium`, then on `phone-chrome` and `phone-safari` once.
- [x] 3.4 Working shots: 3, 4, 8, 9, 12 of the shot list; fix what the look shows.

## 4. The stored answer and the result on the pages (R7)

- [x] 4.1 The remaining component behaviour of R7: the changed item (R7-S6: the mount report of a longer or shorter answer, the gone label), "Answer again" (R7-S9), the stored answer fit in the three modes. Tests (Vitest over the frame with stubbed requests): web-item-label-pictures/R7-S5 (component half), R7-S6, R7-S8, R7-S9.
- [x] 4.2 Playwright: web-item-label-pictures/R7-S5 (real backend, three modes, two reloads), R7-S6 (the teacher edits through the API), R7-S7 (the teacher's results page, `ru`), R7-S4 (held and failed pictures; the x of every line; no containment on another type's rows), R7-S10 (360 px, 320 px, `ru`).
- [x] 4.3 Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh --strict` and `itemLabelPictures` on `desktop-chromium`.
- [x] 4.4 Working shots: 5 and 10 of the shot list.

## 5. After the last slice

- [x] 5.1 Apply the merge rule of "Run rules". If a MODIFIED requirement of this change (R1 or R3 of `web-item-label-pictures`) changed on `main` meanwhile, return it with the requirement named (the spec writer copies it again).
- [x] 5.2 The `test-runner` role runs the full suite on all 3 projects (`desktop-chromium`, `phone-chrome`, `phone-safari`) under the lock of "Run rules"; fix what fails. A fresh `reviewer` checks the diff of the two edited existing tests against their scenarios (D1).
- [x] 5.3 Capture the final shots of design.md "Shot list" (1280x800) by `.agents/zshots.md`, every state of the tables once (including L5, `drag-held.png`, and `type-pick-held.png`), "Check" by keyboard where the shot shows a focus ring.
- [x] 5.4 Write the live-check content of design.md "Live-check items" (LC1 to LC8) for the PR block.

## 7. Adapt to the #1106 frame (D14)

- [x] 7.1 Rename and adapt the unit and e2e tests of this change to the new scenario text ("Check", "Checking…", the edit-after-a-right-result runs of R5-S2, R6-S7 and R7-S8, no button after a right result in R7-S1 and R7-S5, focus after a right result as web-student-content R4-S26 says, in the wrong-result and the right-result run of R5-S7 and R6-S5; the busy label in `ru` is «Проверка…»; R3-S2 asserts no "Check" button and no previous-answer line in R7-S6; negative asserts included): only the tests this change added, plus the two D1 tests (`entry.test.tsx` R1-S1, `e2e/itemLabelPictures.spec.ts` R3-S9); name any other existing test file edit in the PR.
- [x] 7.2 Adapt the code if a scenario needs it (the View should need none: the frame draws the button). Not needed: no scenario needed a code change, the frame draws the button.
- [x] 7.3 The `test-runner` role runs the full suite on all 3 projects under the lock of "Run rules"; fix what fails.
- [x] 7.4 Retake the final shots of design.md "Shot list" (shot 2 is a right result with no button and "Answer again" the only control; shot 4 after a keyboard "Check"; the held shots read "Checking…").
- [x] 7.5 The "Live-check items" block again (LC1 to LC8) for the PR.
- [x] 7.6 A fresh `reviewer` checks the diff of the existing tests edited (the two D1 tests and any other named in 7.1).

## 8. Homework page and results page (D16 to D19)

- [x] 8.1 Rewrite the test of `web-homework/R13-S34` in `pages/StudentHomeworkDoPage.test.tsx` to the new scenario text; the title starts with "[web-homework/R13-S34]", followed by words that say the item is answered on the page. For the result rows, the stubbed save reply and the `on review` item carry `result`, one mark per picture (`marks`) and `acceptedAnswers`. No production change is expected.
- [x] 8.2 Fix the two `web-item-label-pictures/R7-S7` tests in `items/labelPictures/TeacherResults.test.tsx` as D17 says.
- [x] 8.3 Run only those two files with `scripts/frontend-files` (`check`, `format`, `test`).
- [ ] 8.4 The extra shot `homework-label-pictures.png` (D18); retake other final shots only where the result changed.
- [ ] 8.5 The "Live-check items" block for the PR, LC1 to LC11.
- [ ] 8.6 `scripts/full-build` once before the code gate request.
- [ ] 8.7 Before the gate request, a trial merge with `origin/main`, with the unit tests of the homework page, the results page and `items/labelPictures`.
- [ ] 8.8 A fresh `reviewer` checks the diffs of the existing tests edited (8.1, 8.2).

## Workflow follow-up

- [ ] 6.1 Code review gate: the slice reviews and the whole-PR review (`code-gate-reviewer`), the visual review of the shots.
- [ ] 6.2 Archive the change in the same PR, before the final code owner review. After the sync, rename the R13-S34 title in `openspec/specs/web-homework/spec.md` from "A label-pictures item has no answer form" to "A label-pictures item is answered on the page" (ID and steps unchanged; the coverage script matches IDs only).
- [ ] 6.3 Mark the PR ready for the final code owner review.
