# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, one per scenario, with "[web-homework/R<n>-S<m>]" at the start of the title; tests and code are reviewed together at the code gate.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; the full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background; targeted Playwright runs take no lock, use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push.

Before group 1 the main agent decides the open point of design.md "Risks" (`web-content-structure` R9-S4 and R9-S33). No existing test is changed without that decision.

## 1. Select mode

- [ ] 1.1 Add `web-homework` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`; verify the script lists the change's IDs as frontend ones.
- [ ] 1.2 `ui/Choice.tsx`: `disabled` on `ChoiceInput` (only the box dimmed); `ui/TextInput.tsx`: `type="date"` and `max` (or `DateInput`); verify with their Vitest tests.
- [ ] 1.3 `ui/ItemRows.tsx` and its CSS: the checkbox row, the ticked fill, the disabled row with its reason (design.md decision 3); verify with its Vitest tests.
- [ ] 1.4 `LessonPage`: "Select" after "Add part", the mode, the leave guard, the bar with its messages and `scroll-padding`, focus and the live region (decisions 1, 2); `homeworkSelect.*` in `en.json` and `ru.json`.
- [ ] 1.5 Tests for web-homework/R1-S1 to R1-S10 (the run of R1-S7 where the dialog opens lands with 2.3); run them, the existing `LessonPage` tests and targeted Playwright.
- [ ] 1.6 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh`.

## 2. The dialog

- [ ] 2.1 `api/homework.ts`: list, create, add item (decision 5), with Vitest tests.
- [ ] 2.2 The dialog: students and homework phases, the fields, the date check, kept values, the `POST` and the `PUT` loop, the busy state, success (decisions 4, 6, 8, 9); `homeworkDialog.*` in both bundles.
- [ ] 2.3 Tests for web-homework/R2-S1 to R2-S11 and the last part of R1-S7; verify they pass, with targeted Playwright for the real `POST` and `PUT`.
- [ ] 2.4 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh`.

## 3. Errors, Russian, phones, keyboard and the design code

- [ ] 3.1 Refusals, the partial result, the lost `POST`, the field errors and the stop on leaving (decisions 6, 7).
- [ ] 3.2 Tests for web-homework/R3-S1 to R3-S12 (R3-S11 and R3-S12 in Playwright); verify with targeted runs.
- [ ] 3.3 Edit `.agents/design/design-code.md` exactly as design.md lists (A1); verify by `git diff` that nothing else under `.agents/design/` changed and `scripts/check-design-index` passes.
- [ ] 3.4 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh --strict`.

## 4. After the last slice

- [ ] 4.1 If `origin/main` moved, merge it with a plain merge commit before the full test run, the final shots and the PR-level reviews; a mechanical conflict keeps both sides, a real clash of behaviour parks the issue with the files named; after the reviews start merge only when the engineer asks. Verify lint and build pass.
- [ ] 4.2 Full test run: unit tests under the unit lock, then the `test-runner` runs the full 3-project Playwright suite under the e2e lock, in the background; all green.
- [ ] 4.3 Final shots of design.md "Shot list" from a temporary zshots spec; verify the files exist and the spec is not committed.
- [ ] 4.4 Write the live-check items of design.md for the PR.

## Workflow follow-up

- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together) after the full test run and the final shots.
- Put D1 (ENGINEER MUST LOOK) in the PR block "Engineer must look".
- Archive the change in the same PR after code approval (ADDED `web-homework` R1-R3) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
