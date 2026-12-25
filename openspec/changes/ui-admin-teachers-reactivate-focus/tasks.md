# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, one per scenario, with "[web-admin-teachers/R4-S<n>]" at the start of the title; tests and code are reviewed together at the code gate.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; the full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background; targeted Playwright runs take no lock and use `--workers=2`. The stack is compose project `teachdash-d`, web 38081, backend 38080 (never 8081 or 8080). Never read `.env` files or `infra/dev.env`. Never rebase and never force-push.

## 1. Focus after Reactivate (web-admin-teachers R4-S12 to R4-S16)

- [x] 1.1 `AdminTeachersPage.tsx`: the link-button target after a successful Reactivate (204, link, `mailedTo`, link that cannot be shown), with the `focusUnmoved` check; moved focus kept; no focus taken by the box, notice or alert (design.md "Implementation notes"; D1, D2); verify with Vitest.
- [x] 1.2 The not-in-view branch: lost focus goes to "Add teacher" and the pending intent is cleared, also the deactivate one (D5, D6); verify with Vitest.
- [x] 1.3 Vitest, one test per scenario R4-S12 to R4-S16, with the runs of each (R4-S16: 204 and 200 with a link) as separate tests or `test.each`, modelling the lost focus with `loseFocus()` or `blur()`; verify they pass and the existing focus tests stay green (design.md "Tests").

## 2. Focus after a held Deactivate (web-admin-teachers R4-S17, R4-S18)

- [x] 2.1 `fallbackFocus={addTeacher}` on the deactivate `Dialog` (D4); verify with Vitest.
- [x] 2.2 Change the held-deactivation run of the approved unit test `[web-admin-teachers/R3-S15]` ("A held deactivation from a view left behind (link shown above the list: %s)"): the `<body>` assertion becomes "Add teacher" in both runs, and the title is reworded (D9); a fresh `reviewer` checks that test diff against R4-S17 and R3-S15; verify it passes.
- [x] 2.3 Vitest for R4-S17 and R4-S18, both runs each (no link box, link box above the list), success and failure; on success also that her row entering the view later with focus on `<body>` takes no focus.

## 3. Real browser checks

- [x] 3.1 Playwright in `e2e/adminDialogs.spec.ts` or `e2e/adminTeachers.spec.ts`: the 204 reactivation (focus on "Password reset link" after the swap) and the held deactivation then Back (focus on "Add teacher"); targeted runs of `adminDialogs.spec.ts` (R32-S2, S4, S6) and `adminTeachers.spec.ts` (R4-S11); verify they pass.
- [x] 3.2 Run lint, format check, the full unit tests under the unit lock, build and `scripts/check-scenario-coverage.sh --strict`.

## 4. After the last slice

- [x] 4.1 If `origin/main` moved, merge it with a plain merge commit before the full test run, the final shots and the PR-level reviews; after the reviews start, main is merged only when the engineer asks. Verify lint and build pass.
- [x] 4.2 The `test-runner` runs the full Vitest suite under the unit lock and the full 3-project Playwright suite under the e2e lock, in the background; all green, or each failure explained as not from this change.
- [x] 4.3 Final shots of design.md "Shot list" (keyboard press, desktop 1280x800) from a temporary zshots spec; verify the files exist and the spec is not committed.
- [x] 4.4 Put the "Live check" block in the PR from design.md "Live-check items", and D3, D9, D10 and E2 in "Engineer must look"; verify the PR description holds both.

## Workflow follow-up

- Run the PR-level reviews.
- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR after code approval (MODIFIED `web-admin-teachers` R4) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
