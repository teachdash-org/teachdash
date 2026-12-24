## 1. Failing tests

No test fails in this change (design.md, "Tests gate").

- [x] 1.1 In `PasswordResetEmailLimitTest`, change the S10 method only: display name `[accounts/R19-S10] A request rejected by CSRF does not count for the address`, method name `aRequestRejectedByCsrfDoesNotCountForTheAddress`, step comments; remove the malformed request and its 400 assertion; keep the two 403 and two 202 assertions
- [x] 1.2 Run `PasswordResetEmailLimitTest` through Docker (this host has no usable JDK): green; record the command and the test counts
- [x] 1.3 With the test change committed, make a temporary, uncommitted edit that counts CSRF-rejected requests for the address, run the S10 test through Docker and record that it fails at the 202 assertions; revert, then confirm `git status` is clean and `backend/src/main` is unchanged. This is evidence for the engineer, not a `red` count
- [x] 1.4 Run `scripts/check-scenario-coverage.sh`
- [x] 1.5 A fresh `reviewer` checks the test diff against the scenario; its report claims no `red` count

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. Request with `scripts/flow/gate-request tests`, then HARD STOP until the engineer's own comment `tests approved` and ticked box (not delegated, design.md "Tests gate")

## 3. Backend verification

No production change is expected.

- [ ] 3.1 Confirm no file under `backend/src/main` changed; full backend suite and `ci-ok` green

## Workflow follow-up

- [ ] Code-gate review and code gate
- [ ] Archive in the same PR: sync the delta, then in the same commit rename the main-spec scenario `accounts/R19-S10` to "A request rejected by CSRF does not count for the address"
- [ ] Mark the PR ready for the final code owner review
