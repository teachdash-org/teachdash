# Reset address limit scenario: R19-S10 keeps the CSRF half only

## Clarifications

Issue #787 (from the review of #522, PR #785).

1. Engineer, 2026-12-24, "По рекомендациям", in answer to the main agent's question whose recommended option was: reword R19-S10 to the CSRF half only and drop the validation assertion from its test. He thereby explicitly allows fewer assertions and a changed THEN in this one existing test.
2. One MODIFIED requirement: `accounts` R19, copied whole. The requirement text and all other scenarios stay byte for byte. Only the title and steps of S10 change; it keeps its ID.
3. No ADDED requirement, no production code, no change of limiter behaviour, no migration, no frontend file, no new dependency. #810 also concerns R19 and starts only after this merges; its work is not done here.
4. The one test that changes is the S10 method of `PasswordResetEmailLimitTest`: display name, method name (`aRequestRejectedByCsrfDoesNotCountForTheAddress`), step comments, and removal of the malformed request and its 400 assertion. The two 403 and two 202 assertions stay.
5. Decided by the main agent on the engineer's delegation, 2026-12-25: pass 1 has no failing test, because the change narrows an existing scenario and its test and production code already behaves so. `gate-approve` therefore cannot approve the delegated tests gate: the `red` field needs n above 0, and the re-approval path needs an earlier tests approval of this PR. The tests gate waits for the engineer's own approval: a comment exactly `tests approved` plus the ticked box. Spec, code and archived stay delegated. Not taken: B, spec only with the test left alone, because it leaves the assertion the engineer decided to drop and the workflow text has no tests-gate exemption for it; C, an owner-approved workflow change that adds a path for already-green tests, because it needs its own PR and #787 would wait for it. No fake failing test and no script change.

Research angles: none agreed with the engineer. A researcher checked the tests-gate path on 2026-12-25; the conclusion is decision 5.

## Why

The validation half of `accounts` R19-S10 sends the malformed address "a@", which is a different limiter key from the account's address, so it passes with any implementation. The body has one field (`email`), so a body that fails validation cannot carry the account's address. Only the CSRF half can fail.

## What Changes

- Scenario `accounts` R19-S10 covers the CSRF rejection only (new title, WHEN and THEN; the title is renamed at archive, design.md).
- Its test drops the malformed request and the 400 assertion.

Out of scope: production code, limiter behaviour, the R19 requirement text, other scenarios, migrations, the frontend, #810.

## Capabilities

### Modified Capabilities

- `accounts`: R19 (scenario R19-S10 only).

## Impact

- `openspec/specs/accounts/spec.md` after archive.
- `backend/src/test/java/com/teachdash/accounts/api/PasswordResetEmailLimitTest.java` (S10 method).
