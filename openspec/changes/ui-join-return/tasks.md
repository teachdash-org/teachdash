# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title (all IDs below are `web-auth/`). Read design.md first. A slice runs only its own Vitest files and `scripts/frontend-files <check|format|test> <file>...`; every new or changed Vitest test is proven able to fail. No e2e run (openspec/workflow.md "Test runs").

## 1. The return (frontend)

- [ ] 1.1 `src/auth/returnTo.ts`; the marker and the click handler on the two links of `JoinPage.tsx`; the removal effect and the read after `login()` in `LoginPage.tsx`; `clearReturnTo()` in `AuthProvider.tsx` (design decisions 1 to 4). The preview effect of `JoinPage.tsx` is not touched.
- [ ] 1.2 Focus on arrival (design decision 5).
- [ ] 1.3 New `src/pages/JoinReturn.test.tsx` with `BrowserRouter`: R15-S1 to S10, R16-S1 to S3 and S5 to S7.

## 2. Copy, stale texts and e2e (frontend)

- [ ] 2.1 `join.emailTaken` in `en.json` and `ru.json` (design "Copy"); the R7-S9 test checks the text in `en` and `ru`.
- [ ] 2.2 The reworded scenarios' tests (design decision 6): R7-S1, S16, S24, R11-S12, S14 in `JoinPage.test.tsx`; R6-S5, S9, S11 in `auth/AuthProvider.test.tsx`, and there the new R16-S4 on `AuthProvider` with no routes (design decision 6).
- [ ] 2.3 `e2e/join.spec.ts`: retag the R7-S1 test to R12-S1; add the return by keyboard on the real stack, titled [web-auth/R15-S2] (a student with no teacher, a second teacher's join link, Enter on "Sign in", login, focus on the title, join). Fix the comment in `e2e/verifyEmail.spec.ts`. Proven by `scripts/frontend-files check` and `format`, and by reading each test once more. Not run.

## 3. After the last slice

- [ ] 3.1 Compare the scenarios with what was built; every spec correction goes in one commit before the code review.
- [ ] 3.2 `scripts/full-build` once before the code gate request (with `scripts/check-scenario-coverage.sh`), in the background.
- [ ] 3.3 The three full shots and the crop of design "Shot list" by `.agents/zshots.md`, after the stack build succeeded.
- [ ] 3.4 The "Live check" block from design "Live-check items"; the "Decisions to check" block with D1, D2, D4 and D9; the D9 comment on #1077.

## Workflow follow-up

- Reviews (no slice review in a frontend change): the whole-PR review (`code-gate-reviewer`) and the visual review of the shots; code review gate.
- Archive the change in the same PR. After the sync, rename the scenario "web-auth/R11-S12 A resend answered 201" to "A resend answered 200" in `openspec/specs/web-auth/spec.md` (design "Scenario title") and run `openspec validate --specs --strict`.
- Mark the PR ready for the final code owner review.
