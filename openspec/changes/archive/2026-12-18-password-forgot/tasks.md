# Tasks

## 1. Failing tests

- [x] 1.1 Add a stub returning 501, marked `STUB`, for `POST /api/password-resets` on a new controller with the request record `PasswordResetRequest` (design D3) and the path in the permitAll POST matcher, so the tests fail at their THEN step and not on a 401 or 404
- [x] 1.2 Write tests for accounts R18-S1 to R18-S18, with the scenario ID in `@DisplayName` and `// given`, `// when`, `// then`; create accounts, links and sessions directly in GIVEN (the `ApiTest` helpers). R18-S11 replaces the executor bean with a holdable one and R18-S18 with one that rejects every task (design D1); R18-S16 reads the application log (as the other no-token-in-log tests do)
- [x] 1.3 Write tests for accounts R19-S1 to R19-S11 with `@TestPropertySource` limits and a different client IP per request as the R14 and R32 tests do (the shared `teachdash.rate-limit.max-keys` set to 1 or 2 where a scenario says so); advance the clock for the window scenarios as the R14-S4 and R15-S4 tests do
- [x] 1.4 Run `./gradlew test` and `scripts/check-scenario-coverage.sh`; verify every new test fails at its THEN step (not in setup), every other test passes, and the coverage script passes. Report any new test that passes anyway

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP: no production code before approval

## 3. Implementation (backend)

- [x] 3.1 Add the properties `teachdash.rate-limit.password-reset-ip.max` and `.window`, `teachdash.rate-limit.password-reset-email.max` and `.window` to `application.properties`, and the lifted `.max` values to `application-test.properties` (design D3)
- [x] 3.2 Add the `RateLimitFilter` entry for the exact path `/api/password-resets` (switch the limiter map to `Map.ofEntries`, it has 11 pairs now) and `PasswordResetEmailLimiter` like `LoginEmailLimiter` (design D3); verify R19-S1 to R19-S11 pass
- [x] 3.3 Add the service method that finds the active account by normalised address, issues the link with the account as issuer and mails it in the account's `MailLocale`; the swallow of the throttle 429 (superseded by D17: no throttle 429 on this path after 4.2) and `EMAIL_NOT_DELIVERABLE` runs outside the transaction through `TransactionTemplate` (design D2); the lookup uses the same normalisation as the address limiter key (design D3); verify R18-S2 to R18-S9, R18-S12 and R18-S13 pass
- [x] 3.4 Implement the controller (remove the stub marker): validation, the address limiter, then the executor in `smtp` mode or the inline call returning `{link}` in `response` mode, and the executor bean with a bounded queue, a rejected submit dropped with the same 202 (design D1); `PasswordResetRequest` strips the address in its compact constructor and `toString` hides it (design D3); verify R18-S1, R18-S10, R18-S11, R18-S14 to R18-S18 pass
- [x] 3.5 Run `./gradlew cleanTest test` and `scripts/check-scenario-coverage.sh`; verify the full suite is green and the approved tests are unchanged

## 4. Final-review fixes (D16, D17)

- [x] 4.1 Spec and docs: R18 (loopback rule, no mail R3 slot), R18-S10 GIVEN, R18-S12 rewritten, R18-S19 to R18-S21, mail R3 MODIFIED, proposal D16-D18 and design updated; synced into `openspec/specs/`
- [x] 4.2 Production code: the loopback check helper built from `APP_BASE_URL` and its use in the controller or service (empty 202 with no lookup on a non-loopback base URL in `response` mode); the skip of the shared mail throttle for the self-service enqueue; removal of the mail-throttle 429 swallow branch; fix the stale `teachdash.mail.delivery` comment in `application.properties`
- [x] 4.3 Tests: R18-S10 GIVEN (`http://localhost:5173`), R18-S12 rewrite, R18-S19, R18-S20 (unit level), R18-S21; `PasswordResetSwallowTest`'s R18-S12 test is replaced by the rewritten R18-S12; `PasswordResetServiceTest`'s throttled case is deleted (unreachable after D17) and replaced by a case that checks the self-service reset skips the shared throttle, its propagation case kept with the stub updated to the new overload (proposal D19); run `./gradlew cleanTest test` and `scripts/check-scenario-coverage.sh`

## 5. Final-review fixes, round 2 (decisions 5, 6; D21)

- [x] 5.1 Spec and docs: R18 text, R18-S10 rewritten, R18-S19 retitled, R18-S20 deleted, new R19-S12, proposal decisions 5, 6 and D21, design updated; synced into `openspec/specs/`
- [x] 5.2 Production code: remove the `response`-mode link branch of `PasswordResetController` (202 empty after the limiters, no work), delete `PasswordResetService.requestLink` and `LocalBaseUrl`, rewrite the `teachdash.mail.delivery` comment in `application.properties`
- [x] 5.3 Tests: rewrite the R18-S10 test, retitle the R18-S19 test, delete `LocalBaseUrlTest`, add the R19-S12 test; run `./gradlew cleanTest test` and `scripts/check-scenario-coverage.sh`

## Workflow follow-up

- Code review gate: the review runs, then the engineer approves the code in the PR.
- Archive in the same PR after code approval, after confirming every scenario ID has a matching test.
- Mark the PR ready for the final code owner review.
