# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Tests and code are reviewed together at the code gate. No e2e run in any task: e2e runs on `main` after the merge. The shots of `.agents/zshots.md` are not e2e tests.

## 1. Focus on arrival at the login page (one slice, `frontend-implementer`; design.md D1)

- [x] 1.1 `frontend/src/App.tsx` and `frontend/src/pages/LoginPage.tsx`: the two edits of design.md D1. Verify with `scripts/frontend-files` on the changed files and the tests of 1.2 and 1.3.
- [ ] 1.2 New `frontend/src/pages/LoginFocus.test.tsx`: at least one test for each of web-auth/R17-S1 to R17-S10, the title starting with `[<scenario ID>]`, with every run of the scenario; a remount stands in for a reload. Verify that the file passes, and prove each test can fail (constitution section 2): break the code it covers, among others by dropping the `REPLACE` exclusion and by using the location key instead of `navigated`, and name the break and the failure in the report.
- [ ] 1.3 Change the existing test `frontend/src/frame.test.tsx` `[web-client/R36-S10] Log out from the menu ends the session and focuses the login h1`: replace the block that expects no focus after a return to `/login` with the two new bullets of R36-S10 (a later in-app return focuses the h1 per web-auth R17; a login page then shown by a redirect does not get focus). The other `[web-client/R36-S10]` test stays. Add a run for the exception of R36-S10: a Log out that ends while on `/join`, then Back onto a cabinet entry, focuses the h1. Verify that the file passes and that the changed test can fail.
- [x] 1.4 `frontend/e2e/auth.spec.ts`: add the test "[web-auth/R17-S4] ..." (from `/login` to `/forgot-password`, a real reload, Back, the title is focused), because only a real browser proves the history across a reload. Verify with `scripts/frontend-files` on the file (lint and type check; not run).
- [ ] 1.5 Take the shots of design.md "Shot list" by `.agents/zshots.md` into `frontend/screenshots/ui-login-arrival-focus/`; verify the files exist and the temporary zshots spec is deleted.
- [x] 1.6 `.agents/design/design-code.md` (Accessibility, "Focus after actions"): record that an in-app arrival at `/login` focuses the heading, and that a redirect or a session end moves no focus. Verify by reading the diff: nothing else in the file changes.

## Workflow follow-up

- Run `scripts/full-build` once before the code gate, with the scenario coverage check.
- Put the "Live check" block in the PR from design.md "Live-check items"; the PR names that `/set-password` has no "Sign in" link (the mailed link loads a new document, so no in-app arrival from it exists today) and that the sign-in targets moved to #1208.
- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR (ADDED web-auth R17, MODIFIED web-client R36) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
