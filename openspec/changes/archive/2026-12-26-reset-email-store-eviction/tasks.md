# Tasks

## 1. Failing tests

Tests only; no stub is needed (design.md D-5). Scenario texts are in the delta spec.

- [x] 1.1 API tests in a new class of `accounts.api` (smtp, `max=3`, `max-keys=2`, high IP limit, context dirtied before each test): `accounts/R19-S13`, `S14`, `S15`, `S17`; verify each fails at its THEN (`S17` notes the mails after the minute-20 request and asserts them only in the THEN)
- [x] 1.2 `accounts/R19-S16` in a class of its own in `response` mode with the same limits; verify it fails at its THEN
- [x] 1.3 Unit tests of `PasswordResetEmailLimiter` in `accounts.domain` (model `PasswordChangeLimiterTest`): `accounts/R19-S18` to `S24`, the log captured for `S23`; verify that `S18`, `S19`, `S21`, `S23` and `S24` fail at their THEN and that `S20` and `S22` pass (design.md "Proof of the tests")

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR (approved by the main agent on the engineer's delegation). HARD STOP

## 3. Store (backend)

- [x] 3.1 `PasswordResetEmailLimiter`: `acquire` returns whether the request got a slot; `makeRoom` of design.md D-3 (never evicts an entry at its limit, no scan while locked) and the floor of D-2; `PasswordResetController` submits mail only for a counted request; verify `R19-S11`, `S13` to `S22` and `S24` pass
- [x] 3.2 The warning of D-4; verify `R19-S23` passes
- [x] 3.3 Class Javadoc of `PasswordResetEmailLimiter`: entries at the limit are never evicted, a new address is refused when none can go, and the floor; verify it says what D-2 and D-3 do
- [x] 3.4 Run every break of the two tables in design.md "Proof of the tests", see the named test fail, restore the code, and record them in the PR block "Proofs"
- [x] 3.5 `scripts/check-scenario-coverage.sh` and `scripts/full-build` green before the code gate; the backend half is the green backend jobs of PR CI on the same head, logged in the PR (Clarification 3)

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR (PR description has `Closes #810`).
- Mark the PR ready for the final code owner review.
