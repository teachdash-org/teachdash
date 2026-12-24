# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, one per scenario, with "[web-homework/R<n>-S<m>]" at the start of the title; tests and code are reviewed together at the code gate.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; the full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background; targeted Playwright runs take no lock, use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push.

`web-homework` is already in `FRONTEND_CAPABILITIES`. Until the last slice, `scripts/check-scenario-coverage.sh` may report only the IDs of the later slices as missing.

## 1. The link and the list (web-homework R4, R6-S1; web-course-students R3, R4)

- [x] 1.1 `api/homework.ts`: the strict list reader (design.md decision 1), `listHomework` unchanged; verify with Vitest tests.
- [x] 1.2 The link "Homework" on `StudentLessonsPage` (D1) and the changes to the existing tests of design.md "Existing tests that change"; verify with those Vitest files and targeted Playwright.
- [x] 1.3 The route and the list page: the shared status map, name and course language, labels, rows with "Edit" and "Delete" or the locked line, the overdue line in `Text strong`, back link, all page states, focus; `teacherHomework.*` list strings in `en.json` and `ru.json` (decisions 2-4).
- [x] 1.4 Tests for web-homework/R4-S1 to R4-S14 and R6-S1; verify they pass, with targeted Playwright.
- [x] 1.5 Run lint, format check, the full unit tests under the unit lock and build.

## 2. The edit dialog (web-homework R5-S1 to R5-S19)

- [x] 2.1 `api/homework.ts`: read one (strict, decision 1), `PATCH`, item `DELETE`, with Vitest tests.
- [x] 2.2 `ui/Button`: the additive `ariaDescribedBy` prop, with a `Button` test. The edit dialog: loading and load error, fields, item list with "Remove" and "Undo", the last item, the save sequence with the retry after an unknown outcome, a homework read as locked, the busy state, the date check, every answer, the reload warning, focus and the list read after a write and after closing, the page message and its clearing (decisions 5-11); its strings.
- [x] 2.3 Tests for web-homework/R5-S1 to R5-S19 and the `GET`, `PATCH` and item `DELETE` runs of R5-S25; verify they pass, with targeted Playwright.
- [x] 2.4 Run lint, format check, the full unit tests under the unit lock and build.

## 3. The delete dialog, Russian, phones and keyboard (web-homework R5-S20 to R5-S25, R6-S2 to R6-S5)

- [x] 3.1 `api/homework.ts`: homework `DELETE`; the delete dialog with every answer, the list read after closing on an unknown outcome and the focus (decisions 8, 9); its strings.
- [x] 3.2 Tests for web-homework/R5-S20 to R5-S24 and R5-S26, the homework `DELETE` run of R5-S25 and the delete dialog title of R4-S6.
- [x] 3.3 Tests for web-homework/R6-S2 to R6-S5 (R6-S3 to R6-S5 in Playwright) and the fixes they need.
- [x] 3.4 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh --strict`.

## 4. After the last slice

- [x] 4.1 If `origin/main` moved, merge it with a plain merge commit; a mechanical conflict keeps both sides, a real clash of behaviour parks the issue with the files named; never rebase or force-push; after the reviews start main is merged only when the engineer asks. Verify lint and build pass.
- [x] 4.2 The `test-runner` runs the full Vitest suite under the unit lock and the full 3-project Playwright suite under the e2e lock, in the background; all green, or each failure explained as not from this change (D29).
- [x] 4.3 Final shots of design.md "Shot list" from a temporary zshots spec, and the Live check block for the PR from design.md "Live-check items"; verify the files exist and the spec is not committed.

## Workflow follow-up

- Run the PR-level reviews and the code review gate (`code-gate-reviewer` and `visual-reviewer` together) after the full test run and the final shots.
- Put D3 and D13 in the PR block "Engineer must look", and comment on #493 that it makes the row title a link and modifies `web-homework` R4.
- Archive the change in the same PR after code approval (ADDED `web-homework` R4-R6; MODIFIED `web-course-students` R3, R4) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
