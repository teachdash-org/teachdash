# Tasks

Environment: the host has no JDK, so Gradle runs through Docker; run the full backend suite in shards. The PR's CI does not run e2e. Every Vitest run sets `VITEST_MAX_WORKERS=4`.

## 1. Failing tests

- [x] 1.1 Add migration `V50__email_verification.sql` (`design.md`) and the minimal `STUB`s the tests need (the verification controller answering 501, the purge service method doing nothing). Verify the backend compiles and the existing tests other than those of 1.5 pass.
- [x] 1.2 Tests for accounts R20-S1 to S5. Verify each fails at its THEN step, except R20-S1 (the migration of 1.1 already makes it pass) and R20-S4 (nothing writes the column yet, so the earlier time is kept).
- [x] 1.3 Tests for accounts R21-S1 to S13. A test whose GIVEN holds a pending registration inserts the row directly (token hash and bcrypt hash), not through the join. R21-S7 makes its joins in WHEN; a missing `verifyLink` there must not fail the test before THEN. Lift the new limit in `application-test.properties` and turn the purge off there. R21-S13 starts the application again as `MediaCleanupScheduleTest` does. Verify each fails at its THEN step.
- [x] 1.4 Tests for student-enrolment R9-S13 to S17; R9-S13 makes its joins in WHEN; R9-S17 uses up the 5 mails through the mail queue, not the join. Verify each fails at its THEN step, except R9-S17 (today's refusals already store and queue nothing).
- [x] 1.5 Adapt the changed existing tests to the delta: `JoinLinkTest` R9-S1, S7, S8, S10; `JoinLinkFailureTest` R9-S9; `TeacherJoinLinkTest` R8-S4; `StudentLanguageTest` R13-S5; `JoinLinkRateLimitTest` R11-S2; R9-S1 also reads `expires_at` (7 days after the join, by the test clock). Add only an assertion that no pending registration is stored to `JoinLinkRateLimitTest` R11-S1 and S4 and `JoinLinkFullStoreAtLimitTest` R11-S9. Verify each of the first group fails at its THEN step, and R11-S1, S4 and S9 still pass.
- [x] 1.6 Rewrite the existing e2e `[web-auth/R7-S1]` in `frontend/e2e/join.spec.ts` (an adapted test, not a new scenario): after submit the page shows the dev `verifyLink`; the test opens its path and fragment against the base URL and lands in `/student` with the joined status. It may add the web-auth IDs of the 202 and verification scenarios it really runs. In `frontend/e2e/verifyEmail.spec.ts` replace the comment saying the endpoint does not exist yet. Verify `[web-auth/R7-S1]` fails against the real stack at the `verifyLink` step.
- [ ] 1.7 Run `scripts/check-scenario-coverage.sh`, record the stubs and the migration for the PR, and push.

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend: the email-verified mark

- [ ] 3.1 Set `email_verified_at` when empty on a link use and for the first admin, and clear it on an address correction. Verify R20-S1 to S5 pass.

## 4. Backend: pending registration and join

- [ ] 4.1 Pending repository, the join transaction with the 202 answer and `verifyLink`, and the `verify-email.en.txt` and `.ru.txt` templates (fixed text and `{link}` only, `design.md` "Join transaction"). Verify R9-S1, S8, S9, S14, S16 and R11-S2 pass, and R9-S2 to S6, S11, S12, S17 and R11-S1, S4, S9 still pass.

## 5. Backend: verification, limit and purge

- [ ] 5.1 The verification endpoint and transaction, `permitAll`, the limiter and its properties, and the purge job, removing every `STUB`; `application.properties` holds `teachdash.rate-limit.email-verification.max=30` and `.window=10m`, the default of accounts R21 (checked by reading the file, as for the other limits). Verify all tests of R9, accounts R21, R8-S4 and R13-S5 pass.

## 6. Docs

- [ ] 6.1 `docs/deployment.md` Mail section (the verification mail; with mail not configured a join answers 202 and no mail goes out), the `.env.example` comment on `response` mode, and the property and class comments that name which links `response` mode returns. Verify no such text still lists only set-password and reset links.

## 7. Final checks

- [ ] 7.1 Full backend suite in shards, green.
- [ ] 7.2 Run `frontend/e2e/join.spec.ts` and `frontend/e2e/verifyEmail.spec.ts` locally against the real stack with `--workers=2`; record the result in the PR.
- [ ] 7.3 `scripts/check-scenario-coverage.sh` and `npx openspec validate email-verified --strict` pass.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
