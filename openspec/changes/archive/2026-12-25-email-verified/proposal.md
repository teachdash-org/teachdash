# Proposal

## Clarifications

Issue #418, "Scope" and "Decisions", are the engineer's decisions. In short: column `users.email_verified_at`, backfilled to `created_at`, set for the first admin and by every set-password or reset link use; a visitor's join creates nothing and stores a pending registration (7 days, one per lower-cased email, newer replaces older) with a `verify-email` mail in `en` or `ru`; public `POST /api/email-verifications` creates the student and starts a session; the per-recipient throttle answers 429 and stores nothing; `response` mode returns `verifyLink`; per-IP limit 30 per 10 minutes; nightly purge; a signed-in student's join is unchanged; the #460 seat check belongs to the verification; #524 merges first and `[web-auth/R7-S1]` is rewritten here; requirement IDs accounts R20-R21 and student-enrolment R9.

The run is unattended. The decisions below were decided by the main agent on the engineer's delegation.

### Engineer must look

**(D20) Accepted risk, read first.** Whoever fills in the join form chooses the password of the account that the mailbox owner then confirms. No design change. Reason: this is the issue's written design (the bcrypt hash is stored in the pending row and the account is created with it), and it is not weaker than today, where the same person gets that account with no mail at all. One new effect: the mailed link signs the owner in to an account whose password the requester knows, so the owner may put work into it. Asking for the password again at verification, or setting it afterwards, changes `frontend/src` and the written decision. What limits it: fixed mail text telling the reader to ignore an unrequested mail (D21), 5 mails per address per hour, per-IP limits, and the owner's own password reset (accounts R18), which replaces the password. The issue's sentence "a squatter cannot block the real owner" holds for the row, not for the mail throttle: 5 joins in an hour make the owner wait with 429. Undo: ask for the password at verification (a backend field plus the page of #524).

1. (D1) MODIFIED beyond the issue: accounts R4 (one sentence: email verification, R21, replaces "a visitor's join" as what replaces the CSRF token; the issue's "no R4 edit" is about the public list, which stays), student-enrolment R8 (S4), R11 (S1, S2, S4, S9), R13 (S5). Reason: these sentences become false. No open PR overlaps.
2. (D2) `response` mode returns `verifyLink` under the same mode check and the accounts R17 start-up guard (http and loopback only); no mail is queued in that mode. Reason: the issue says so. The `password-forgot` decision 5 removed such a link for another endpoint and is not applied here. In `smtp` mode the body never has `verifyLink`.
3. (D3) `email_verified_at` is cleared when an address is corrected (accounts R22, R23; only accounts with no password), and the next link use sets it. Reason: the mark is about the old address. Beyond the issue. Undo: remove the line; the alternative is a stale mark.
4. (D4) An address the mail queue cannot take answers 422 `EMAIL_NOT_DELIVERABLE` at the join, after the 409 check and before the 429, and stores nothing (as accounts R16-S16). Reason: otherwise it would be a 500.
5. (D5) A verification with an existing session (any role) replaces the session, as set-password does. Reason: the page of #524 relies on it.
6. (D6) Eight approved visitor-join tests change, and three more, R11-S1, S4 and S9, gain an assertion (list under Impact). Reason: the issue changes the behaviour. Every assertion that leaves R9 moves to an accounts R21 scenario, so nothing checked today is lost.
7. (D24) The tests gate `red` field is written `28 failing, all new`, where "all new" means failures `main` does not have, not 28 new tests: 20 are tests of new scenarios (accounts R20-S2, S3, S5, R21-S1 to S13; student-enrolment R9-S13 to S16) and 8 are changed tests of existing scenarios (student-enrolment R9-S1, S7, S8, S9, S10, R8-S4, R13-S5, R11-S2). Reason: the field has no form for changed tests, and `answers-comment` (Clarification 28) and `homework-created-at` read it the same way. Not taken: leave `red` out, so that the engineer approves the tests gate by hand. No rule or script is changed.

### Routine

8. (D7) The mail origin is ADMIN (5 mails per address per hour). Reason: TEACHER (3) would share the teachers' count.
9. (D8) A refused verification (410 for a deactivated teacher, 409 `EMAIL_TAKEN`) keeps the pending row until it expires. Reason: repeating gives the same answer. Undo: a delete in its own transaction.
10. (D9) Pending rows survive a teacher's deactivation; after reactivation within the 7 days the link works. Reason: the required 410 holds while the teacher is deactivated.
11. (D10) Two parallel joins with one email both answer 202, keep one row, and only the last link works (replaces today's "one 201, the rest 409"). Reason: one row per email, newest wins.
12. (D11) Table, repository, service, purge job and verification controller live in `enrolment`, which calls `accounts`; the requirement stays accounts R21. Reason: the issue reserves that ID, and `accounts` imports nothing from `enrolment`.
13. (D12) The migration is V50 (V49 is the last on main). A later merge may need a renumber in a new commit (#98 catches duplicates).
14. (D13) Lock order is teacher, pending row, users. Verification reads the row, locks the teacher, then deletes by `token_hash` and `expires_at` returning the row; zero rows is 410. Bcrypt at the join stays outside the transaction. The session starts after commit, in the controller. Reason: no deadlock, and no connection held while hashing.
15. (D14) The limiter scenarios of the new endpoint are in accounts R21, not student-enrolment R11. Reason: the endpoint is R21's.
16. (D15) The 201 body is `{id, teacherName}`; the `{studentId}` body goes away. Reason: the issue; the page needs the name.
17. (D16) The e2e keeps the ID `[web-auth/R7-S1]` and may add the web-auth IDs of the 202 and verify scenarios it really runs; it is run locally. Reason: the issue; the PR's CI skips e2e.
18. (D17) #460 is open and main has no seat check, so none is added; `design.md` says where it goes. No comment on #460: it already names #418.
19. (D18) The 409 `EMAIL_TAKEN` at the join keeps today's enumeration surface. Reason: the issue decides it; #1045 limits the teacher add paths and is only a neighbour.
20. (D19) The purge is one delete of expired rows, daily, with its own `enabled` and `cron` properties, UTC, off in tests. Reason: the pattern of `MediaCleanupJob`.
21. (D21) The verify mail is fixed text plus the link: opening it creates the account; ignore the mail if you did not ask for it. No submitted value (name, teacher) is in it.
22. (D22) The purge has a scenario that it is scheduled and enabled by default, by the pattern media-cleanup uses.
23. (D23) A join that races a verification may answer 202 for an email that has just got an account; its token then gets 409. Accepted, no re-check.

### Research

Two read-only researchers on main `5e696286e`; the engineer's decisions come from the issue.

- Backend code: today's join creates the account at once and returns `{studentId}`; a password is set by a link only through one service method; mail queuing runs in the caller's transaction, so a 429 rolls the pending row back; `accounts` imports nothing from `enrolment`. No compose change is needed.
- Contract, tests and affected specs: the frontend on main already fits the 202 and the verification (no `frontend/src` change); CI does not run e2e on a PR (the issue's "fails on this PR" is outdated); eight backend tests expect the visitor 201; no open PR modifies the same requirements.

## Why

Anyone can register an account with somebody else's address through a join link, and nothing shows that the address belongs to the person (#418, umbrella #46). The account must not exist until the mailed link is used.

## What Changes

- **BREAKING** `POST /api/join-links/join` without a session answers 202 `{mailedTo}` (plus `verifyLink` in `response` mode) and creates no account, assignment or session. It can now answer 422 and a mail-throttle 429.
- New public `POST /api/email-verifications` creates the student, assigns the stored teacher, starts a session and answers 201 `{id, teacherName}`.
- New column `users.email_verified_at` and table `pending_registrations` (migration V50). The backfill only fills the new column; no existing data is changed or deleted.
- New mail template `verify-email` (`en`, `ru`), a per-IP limit and a daily purge of expired registrations.

A signed-in student who joins through a link is unaffected, and so is everyone who already has an account.

The change adds 2 requirements and 23 scenarios, about the issue's target of 20.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `accounts`: adds R20 (when an address was proven) and R21 (pending registration and verification); modifies R4 (which actions replace the CSRF token).
- `student-enrolment`: modifies R9 (the visitor's join answers 202) and the scenarios R8-S4, R11-S1, S2, S4, S9, R13-S5.

## Impact

- Backend: `enrolment` (join, verification, pending table, purge), `accounts` (the new column in link use, admin bootstrap and email correction), `common` (`SecurityConfig`, `RateLimitFilter`), mail templates, properties.
- API: the join answer and one new endpoint. The frontend of #524 already handles both.
- Changed existing tests (D6): `JoinLinkTest` R9-S1, S7, S8, S10; `JoinLinkFailureTest` R9-S9; `TeacherJoinLinkTest` R8-S4; `StudentLanguageTest` R13-S5; `JoinLinkRateLimitTest` R11-S2. Three more gain an assertion that no pending registration is stored, with nothing removed: `JoinLinkRateLimitTest` R11-S1 and S4, `JoinLinkFullStoreAtLimitTest` R11-S9. Also the e2e `[web-auth/R7-S1]` in `frontend/e2e/join.spec.ts` and a stale comment in `frontend/e2e/verifyEmail.spec.ts`.
- Docs: `docs/deployment.md` (Mail), `.env.example` comment.
- No new dependency or environment variable.

## Out of scope

- The seat check of #460.
- Limits on the teacher add paths (#1045).
- Returning to the join page after login (#340).
- #586.
- Any `frontend/src` change.
