# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands
its own tests, with "[<scenario ID>]" at the start of each title. web-auth is already in
`FRONTEND_CAPABILITIES`.

Run rules:
- Every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through
  `lockf -k /tmp/teachdash-unit.lock`.
- Targeted Playwright runs use `--project=desktop-chromium --workers=2` (with
  `--grep-invert zshots` while that temporary spec exists) and need no lock. The full
  3-project run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background.
- After the last slice, and before the full run, the final shots and the PR-level reviews:
  if `origin/main` moved, merge it with a plain merge commit. Never rebase or force-push.

## 1. Check on load (frontend/)

- [x] 1.1 In `SetPasswordPage.tsx`, send the link check and show the loading, form,
      dead-link and failed states as design.md says, with the 10 s limit. Unit tests of
      web-auth/R13-S1 to S6 and R14-S1, S2. Done when they pass.
- [x] 1.2 Update the tests of the modified R5 scenarios (S2, S5, S6, S7, S9, S11, S12) and the
      mocks of the unit files of design.md "Test changes". No assertion is removed. Done
      when those files pass.
- [x] 1.3 Mock the check in the e2e files of design.md "Test changes" and add the two states
      to web-client/R15-S6 in `russianFit.spec.ts`. Add the dev rate-limit line to
      `infra/docker-compose.dev.yml`. Done when the targeted runs of those files pass
      against a stack started with the new line.

## 2. A new link in the same tab (frontend/)

- [x] 2.1 Split the page into the outer page and the keyed view: `hashchange` listener with
      fragment removal, hold while a submit runs, focus on the title. Unit tests of
      web-auth/R13-S7 to S12. Done when they and the other tests of
      `SetPasswordPage.test.tsx` pass.

## 3. Verification

- [x] 3.1 Run lint, the format check, the full unit tests, the build and
      `scripts/check-scenario-coverage.sh --strict`. Done when all pass.
- [x] 3.2 Run the full Playwright suite on all 3 projects (test-runner role). Done when it
      passes.
- [x] 3.3 Take the shots of design.md "UI design" and go through its live-check items. Done
      when the shots exist and each item has a result.

## Workflow follow-up

- Code review, visual review and code gate.
- In the PR block "Decisions to check", point the engineer to decision 3 (400 shows the
  dead-link message, beyond the issue's "410") and to Clarifications 12 (a deactivated
  account's link shows the dead-link message on load).
- Archive the change in the same PR, sync the deltas and verify scenario coverage.
- Mark the PR ready for the final code owner review. The PR closes #158.
