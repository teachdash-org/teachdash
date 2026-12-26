# Tasks

Frontend-only: no backend, no "Failing tests" section and no tests gate (`openspec/workflow.md`).

## 1. Frontend: the minimum length counts code points

- [x] 1.1 Add tests, leaving the existing cases unchanged. In `frontend/src/passwordRules.test.ts`, titles starting `[web-client/R14-S18]`: for both `passwordProblem` and `passwordHints`, 7 emoji are too short, and 8 emoji and 7 Latin letters followed by 1 emoji are valid. In `frontend/src/pages/PasswordHints.test.tsx`, one `[web-client/R14-S18]` test over `allForms` that follows the steps of the scenario (4 emoji; 3 Latin letters and 4 emoji; cleared fields; 7 Latin letters and 1 emoji; 8 emoji), asserting each too-short hint before the button is pressed. Show the too-short cases failing on the old code, and prove the valid mixed case (7 Latin letters and 1 emoji) able to fail with `password.length / 2` in place of the count, then restore.
- [x] 1.2 In `lengthProblem` of `frontend/src/passwordRules.ts` compare `[...password].length` with the minimum, with a short comment that the server counts code points (`accounts` R28). Nothing else changes. Verify: `scripts/frontend-files test` passes on both test files, and `scripts/frontend-files check` and `format` pass on the changed files.
- [x] 1.3 Search `frontend/src` and `frontend/e2e` for older tests and texts that rely on the UTF-16 count, and update them; none is expected. Verify: record the result of the search.

## 2. Verification

- [x] 2.1 Run `scripts/full-build` once, in the background, before the code gate request. Verify: it is green, the scenario coverage check included. Result on ad79c0247: checks, scenario coverage and bridge ok; backend (7 tests) and Vitest (11 tests) FAILED on a loaded machine. By decision D4 (proposal) the green backend and Vitest jobs of the PR CI on the same head stand in for these two halves.

## Workflow follow-up

- [ ] Code review gate: the PR-level review (no visual review: no screenshots).
- [ ] Archive in the same PR.
- [ ] Mark the PR ready for the final code owner review.
