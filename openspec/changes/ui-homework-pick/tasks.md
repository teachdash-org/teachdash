# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, one per scenario, with "[web-homework/R<n>-S<m>]" at the start of the title; tests and code are reviewed together at the code gate.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; the full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background; targeted Playwright runs take no lock, use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push.

Existing tests that spell out the head or tab order gain "Select" (design.md "Existing tests that change"): a planned change of existing tests that weakens nothing. No other assertion of an existing test is changed, except the button count of `web-content-structure/R20-S25` (D40).

## 1. Select mode

- [x] 1.1 Add `web-homework` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`; verify the script lists the change's IDs as frontend ones.
- [x] 1.2 `ui/Choice.tsx`: `disabled` on `ChoiceInput` (only the box dimmed); `ui/Select.tsx`: a `lang` per option (not needed: `optionLang` already does this; only a test added); `ui/TextInput.tsx`: `type="date"` and `max` (or `DateInput`); verify with their Vitest tests.
- [x] 1.3 `ui/ItemRows.tsx` and its CSS: the checkbox row, the ticked fill, the disabled row with its reason, the empty text without the button clause (design.md decision 3); verify with its Vitest tests.
- [x] 1.4 `LessonPage`: "Select" in the head row after "Preview", the mode, its end on Back or Forward to `?item`, the leave guard, the bar with its messages and `scroll-padding`, focus and the live region, "Select" ignored while a request holds the page, the cleared status, the unseen head row, the measured scroll reserve (decisions 1, 2, 10-12); `homeworkSelect.*` in `en.json` and `ru.json`.
- [x] 1.5 Change the existing tests, under `frontend/`, for "Select" in the head order (lines as in design.md):
  - `src/pages/LessonPage.test.tsx:5685-5688` (add `'Select'`), `:5769` (`'RenamePreviewSelect'`), `:5795-5796` (skip link after "Select");
  - `e2e/lessonPreview.spec.ts:623-634` (a "Select" stop) and `:731-800` («Выбрать» / "Select" shown);
  - `e2e/items.spec.ts:8256-8260`, `:8299-8301`, `:8584-8585`, `:8613-8614` (one more Tab) and `:8495` (14 steps);
  - `e2e/itemDraft.spec.ts:213-217` (one more Tab);
  - `e2e/partsPhone.spec.ts:173` and `e2e/lessonMarks.spec.ts:1576`, `:1589`, `:1628` (add the name).

  Verify with those Vitest files and targeted Playwright.
- [x] 1.6 Tests for web-homework/R1-S1 to R1-S13 (R1-S13 in Playwright) (the run of R1-S7 where the dialog opens lands with 2.3); run them, the existing `LessonPage` tests and targeted Playwright.
- [x] 1.7 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh`.

## 2. The dialog

- [x] 2.1 `api/homework.ts`: list, create, add item (decision 5), with Vitest tests.
- [x] 2.2 The dialog: students and homework phases, the fields, the date check, kept values and re-read lists, options told apart, dialog focus, `lang`, the `POST` and the `PUT` loop, the busy state, success (decisions 4, 6, 8, 9, 11); `homeworkDialog.*` in both bundles.
- [x] 2.3 Tests for web-homework/R2-S1 to R2-S13 and the last part of R1-S7; verify they pass, with targeted Playwright for the real `POST` and `PUT`.
- [x] 2.4 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh`.

## 3. Errors, Russian, phones, keyboard and the design code

- [x] 3.1 Refusals, the partial result, no answer, the re-read on 404, the field errors and the stop on leaving the page or the mode (decisions 6, 7).
- [x] 3.2 Tests for web-homework/R3-S1 to R3-S13 (R3-S11 and R3-S12 in Playwright); verify with targeted runs.
- [x] 3.3 Edit `.agents/design/design-code.md` exactly as design.md lists (A1); verify by `git diff` that nothing else under `.agents/design/` changed and `scripts/check-design-index` passes.
- [x] 3.4 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh --strict`.

## 4. After the last slice

- [x] 4.1 If `origin/main` moved, merge it with a plain merge commit before the full test run, the final shots and the PR-level reviews; a mechanical conflict keeps both sides, a real clash of behaviour parks the issue with the files named; after the reviews start merge only when the engineer asks. Verify lint and build pass.
- [ ] 4.2 Full test run: unit tests under the unit lock, then the `test-runner` runs the full 3-project Playwright suite under the e2e lock, in the background; all green.
- [x] 4.3 Final shots of design.md "Shot list" from a temporary zshots spec, the crops of every listed state included; verify the files exist and the spec is not committed.
- [x] 4.4 Write the live-check items of design.md for the PR.

## Workflow follow-up

- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together) after the full test run and the final shots.
- Put D1 and D27 (ENGINEER MUST LOOK) and the logged departure D28 in the PR block "Engineer must look".
- Archive the change in the same PR after code approval (ADDED `web-homework` R1-R3; MODIFIED `web-content-items` R1, R14, R21 and `web-content-structure` R9, R20) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
