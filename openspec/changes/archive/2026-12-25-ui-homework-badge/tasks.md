# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, one per scenario, with "[web-homework/R<n>-S<m>]" at the start of the title; tests and code are reviewed together at the code gate.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; the full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background; targeted Playwright runs take no lock, use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push.

`web-homework` is already in `FRONTEND_CAPABILITIES`. Until slice 2 is done, `scripts/check-scenario-coverage.sh` may report only the R18 IDs as missing.

## 1. The counts (web-homework R17)

- [x] 1.1 `api/homework.ts`: the strict reader `getWaitingHomework` (design.md decision 1); verify with Vitest tests.
- [x] 1.2 `ui/HomeworkWaiting` with its CSS module, `ariaLabel` on `ui/TextLink`, the `summary` slot on `ui/PageHeader` (decisions 5-9); `StudentsPage`: request, stale guard, removal pruning, header total, markers, failure line (decisions 2-4, 10); `students.waiting.*` in `en.json` and `ru.json`; verify with build and the i18n tests.
- [x] 1.3 The two approved tests get one mock route each and the two `backend()` helpers a default one (design.md "Existing tests that change"), with no assertion change; a fresh `reviewer` checks that diff; verify all pass.
- [x] 1.4 Tests (decision 11): Vitest for R17-S2 to S4 and S6 to S15; Playwright `e2e/studentsHomework.spec.ts` for R17-S1 (real stack) and R17-S5; verify they pass.
- [x] 1.5 Run lint, format check, the full unit tests under the unit lock, build and targeted Playwright of `students.spec.ts`, `dataTable.spec.ts` and `adminTeacher.spec.ts` (shared `PageHeader` and `StudentsPage`).

## 2. Russian, phones and keyboard (web-homework R18)

- [x] 2.1 Vitest for R18-S1; Playwright for R18-S2 to S5 in `e2e/studentsHomework.spec.ts`, and the fixes they need; verify they pass, with targeted Playwright of that spec and `students.spec.ts`.
- [x] 2.2 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh --strict`.

## 3. After the last slice

- [x] 3.1 If `origin/main` moved, merge it with a plain merge commit, before the full test run, the final shots and the PR-level reviews; after the reviews start, main is merged only when the engineer asks. Verify lint and build pass.
- [x] 3.2 The `test-runner` runs the full Vitest suite under the unit lock and the full 3-project Playwright suite under the e2e lock, in the background; all green, or each failure explained as not from this change.
- [x] 3.3 Final shots of design.md "Shot list" from a temporary zshots spec; verify the files exist and the spec is not committed.
- [x] 3.4 Put the "Live check" block in the PR from design.md "Live-check items", and Clarifications 3, 4, 6, 12 and 14 in "Engineer must look"; verify the PR description holds both.

## Workflow follow-up

- Run the PR-level reviews.
- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR after code approval (ADDED `web-homework` R17, R18) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
