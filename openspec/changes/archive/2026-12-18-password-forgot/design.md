# Design

## Context

Research (code and specs, 2026-12-18):

- `PasswordLinkService` has `issueMailedLink(userId, issuerId, purpose)`, `issueResetLink` and `store()`. A non-admin issuer voids only its own unused links, so a self-request leaves admin-issued unused links usable. Template `reset-password` and `MailLocale.of(nativeLanguage)` exist (#417); an account with no native language (admin) gets `en`.
- `MailService.enqueue` is a DB insert (mandatory transaction). The mail throttle (R16) throws 429 inside that transaction, so catching it inside gives `UnexpectedRollbackException`; `requireDeliverable` may throw 422 `EMAIL_NOT_DELIVERABLE`.
- A known and an unknown address differ by several DB writes, with no bcrypt to equalise them. So the answer must not wait for them (D1).
- `RateLimitFilter` picks its limiter by POST and exact servlet path; its `Map.of` is full (10 pairs). `LoginEmailLimiter` is the model for the per-address limiter.
- Public POSTs need the CSRF token like login. R4 already allows any endpoint its own requirement makes public; R7, R8, R16, R17 forbid nothing here and agree with PR #783's R7/R17 text. No other open PR touches R18, R19, `RateLimitFilter` or `SecurityConfig`.
- No log line holds an address, link or token today; request DTOs hide fields in `toString`.

## Goals / Non-Goals

Goals: a self-service reset that tells a stranger nothing about accounts, in both delivery modes, with limits. Non-goals: frontend, editing R4/R7/R8/R16/R17, new template, CAPTCHA.

## Decisions

The decisions D1-D21 and the engineer's decisions 1-6 are in the proposal's Clarifications; the technical form follows.

### D1. Background work in `smtp` mode
- A `PasswordResetController` (`POST /api/password-resets`) validates the request, and the two limiters have already run (D7). In `smtp` mode it submits the work to a dedicated in-process executor bean (for example `passwordResetExecutor`, a small pool) and returns 202 with no body. The task is submitted unconditionally for every well-formed address; the account lookup is inside the task, so no read-dependent step precedes the 202 (R18-S11 shows the held task, the rest is by design). The task calls the service: find the active account by the normalised address (D3), then issue and mail the link. Failures other than D4 are logged by outcome only (no address) and dropped.
- In `response` mode the controller answers 202 with an empty body after the limiters, with no lookup, link or mail, on any base URL (decision 5, R18-S10, R18-S19); the loopback helper of D16 is removed.
- The executor is a small pool with a bounded queue (a fixed capacity). `RejectedExecutionException` from the submit is caught in the controller: the task is dropped (nothing stored, nothing mailed), an outcome code is logged without the address, and the answer is the same 202, never a 500. On shutdown queued tasks are lost; the user asks again (Risks). R18-S18 uses an executor that rejects every task.
- Test form of the timing scenario (R18-S11): the test config replaces the executor bean with one the test can hold and release (a latch around the task). While it is held, the 202 for the known and the unknown address arrive with identical headers and empty bodies, and the database has no new link and no `mail.send` job; after the release the known account has the link and the job and the unknown address has nothing. Other scenarios use a same-thread executor so the work has run when the response arrives.

### D2. The swallow runs outside the transaction
The service method is not `@Transactional`. It runs the issue and the enqueue in one `TransactionTemplate` callback, as `PasswordLinkService.use` does, and catches `EMAIL_NOT_DELIVERABLE` outside it: the callback's rollback leaves no link and no job. Catching inside would give `UnexpectedRollbackException`. The mail throttle 429 is no longer swallowed (D17): the self-service enqueue skips the shared throttle, for example through an overload of `PasswordLinkService.issueMailedLink` and `MailService.enqueue` with a "skip shared throttle" flag that only `PasswordResetService` uses; admin and teacher callers keep the old signature and the throttle. The 429 branch and its catch are removed (R18-S12, R18-S21).

### D3. Request and limiters
- A request record `PasswordResetRequest(@EmailAddress String email)` (the R11 rule, nothing new; `@EmailAddress` already refuses blank) whose compact constructor applies `Normalize.strip`, as `LoginRequest` and `StudentLookupRequest` do, so " a@b.c " gives 202 and not 400; `toString` hides the address (constitution section 5). A bad field gives 400 `VALIDATION_FAILED` with `errors`, no body gives 400 `MALFORMED_REQUEST` (`ApiExceptionHandler`).
- `RateLimitFilter` gets an entry for the exact path `/api/password-resets` with `teachdash.rate-limit.password-reset-ip.max` (10) and `.window` (10m), before CSRF and validation, a full store lets a new key through uncounted. The map now has 11 pairs, so it uses `Map.ofEntries` (`Map.of` stops at 10).
- A new `PasswordResetEmailLimiter` like `LoginEmailLimiter`: one counter per normalised address, and the account lookup uses the same normalisation (one shared step: strip, then lower case with `Locale.ROOT`, lookup by `findByEmailIgnoreCase`), `teachdash.rate-limit.password-reset-email.max` (3) and `.window` (1h), counts every request that passed CSRF and validation before the lookup, so unknown addresses count too. A full store evicts below-limit keys first, then the soonest-ending entry. A request over the limit is a coded 429 with `Retry-After` in whole seconds; the controller calls the limiter after validation and before submitting the work.
- All four properties are in `application.properties`; `application-test.properties` lifts the two `.max` values to 1000000; limit scenarios set their own values with `@TestPropertySource`.

### D4. Security
`SecurityConfig` adds POST `/api/password-resets` to the permitAll matcher; CSRF stays on.

### D5. Logs
Nothing logs the address, the link, the token or an IP key; the swallow and drop paths log an outcome code only. R18-S16 reads the captured log output.

## Flyway migrations

None.

## Dependencies

None.

## Risks / Trade-offs

- A self-request voids the owner's earlier self-requested unused link; an admin account's self-request voids all its unused links (the `store()` rule for an admin issuer).
- A reset mail can be delayed or lost if the process stops between the 202 and the background task; the user asks again, bounded by R19. Accepted in `smtp` mode to keep the answer time equal.
- Decision 5 (final review 2 finding 1; supersedes D16): the public endpoint never returns a link, because a guard on configuration does not say where a request comes from. In dev compose (`response` mode) a self-service reset therefore does nothing; try the flow with `smtp` and Mailpit (`docs/deployment.md`).
- Accepted (spec critique F8): anyone who knows an address can use up its 3 requests per hour from any IP (the IP limit is per /64, so many addresses can be hit), mail it up to 3 reset mails an hour, and by a new request void the self-requested link already in the owner's inbox. R19 chooses this; `LoginEmailLimiter` has the same lockout trade-off (R15).
- The global start-up guard and R17 still refuse only an `https://` base URL; tightening them for the admin and teacher endpoints is follow-up issue #786.
- Validity of a self-service link (decision 6): it keeps the 7-day validity of the other set-password links; intended, because a re-issue voids the older link. `PasswordLinkService.store` voids per issuer: the account itself is the issuer of a self-service link, so a second self-service request voids the first (R18-S5, which also keeps an admin-issued unused link valid) and an admin's self-request voids all that admin's unused links (R18-S6). A self-service request does not void an admin or teacher link; an admin re-issue voids all the user's unused links, a teacher re-issue only the teacher's own; using any link voids all the account's unused links.
- Final review finding 2 (D17): public requests no longer spend the shared mail R3 budget, so an admin's mail is not blocked by them. One address can now get up to 8 mails an hour (5 shared plus 3 self-service); issue #789 covers per-origin budgets for teachers.
- A flood of distinct addresses can fill the address store; below-limit keys are evicted first, so an address already at its limit stays limited.
- Merge conflicts in `RateLimitFilter` and the properties files are possible with other open changes; keep both sides.
