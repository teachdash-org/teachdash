# Design

## Context

See proposal.md, "Why". `StudentRegistrationService` handles the single add (R1) and each bulk line (R17) after the
teacher row is locked. `TeacherMailLimiter` (R16) is the model: in memory, fixed window, a slot taken and not given
back.

## Goals / Non-Goals

**Goals:** one teacher cannot probe more than 30 emails an hour through refusals; below that the answers stay as they
are.

**Non-Goals:** hiding the answers, merging the codes, other endpoints (D9: the student email correction, accounts R23,
is an equivalent `EMAIL_TAKEN` answer; follow-up issue #1046), a shared or stored counter (D4).

## Decisions

### The limiter

A new component `TeacherLookupLimiter` in `enrolment/domain`, built like `TeacherMailLimiter`: an in-memory map per
teacher id with a fixed window that starts at the first counted refusal, the same `teachdash.rate-limit.max-keys` bound and
eviction, and the injected `Clock`. Properties `teachdash.rate-limit.teacher-lookup.max` (30) and `.window` (`1h`) (D5).
A copy of the class was preferred to a shared base because the two differ (check, then count, instead of take) and the
mail class is package-private and small; a shared class is a refactor the task does not need (D4, easiest to undo).

### Check, then count on refusal

`registerStudent` and each bulk line already hold the teacher row lock, so one teacher's adds run one after another.
Under that lock, before the email is looked up, the service asks the limiter; at the limit it throws
`ApiException.rateLimited(seconds)` with the seconds until the window ends, 1 to the window (D6), and nothing is looked
up or stored. When the add ends in `EMAIL_TAKEN`, `STUDENT_EXISTS` or `ALREADY_ENROLLED` the service counts one; any
other outcome counts nothing, so there is no reserve and no give-back (D1, D2, changed after spec-critic-1 F2). The
window starts at the first counted refusal (D4): a success never creates an entry.

### Where it runs

After the teacher lock and before the email lookup, in the single path and in each bulk line (D2). Validation of the
body (400) and the security checks (401, 403) come first and spend nothing, so a deactivated teacher gets 401. Because
the 429 comes before the lookup, it is the same for an existing and a new email and does not reveal either. A bulk line
that is limited fails with `RATE_LIMITED` and `retryAfterSeconds` through R17's existing line failure (D3); earlier
lines keep their result and the response is 200. A limited add reaches no mail code, so it spends no mail slot (D8,
R16 unchanged). Both mail modes call the same place (D7).

### Logs

A limited add logs no email, link or student id, as R16-S7 and R17-S15 already require.

## Risks / Trade-offs

- [A restart resets the counter, and a second instance would count separately] -> accepted (D4); there is one instance.
- [Once 30 refusals are used, every add answers 429 until the window ends, new students too, and one bulk request of 30
  refused lines (a class list pasted twice) can use the whole hour] -> the answer carries `Retry-After`; accepted, as
  the engineer named all three refusals (D1, Q1 answer A).
- [The limit bounds hits (refusals), not probes] -> an add of a new email is free and creates an account, so a caller
  learns every "no" without spending a slot; in `smtp` mode the R16 mail budget is the only bound on those. Recorded,
  not changed (engineer's counting).
- [A copy of the limiter code] -> small and easy to undo; a shared base can follow.
- Existing tests are expected to stay green: no test makes 30 refusals by one teacher (researcher-1).

## Migration Plan

No Flyway migration, no new dependency. Two new properties with defaults in `application.properties`. Rollback is a revert.

## How the scenarios are tested

API tests in `enrolment` with `@TestPropertySource` overriding `teachdash.rate-limit.teacher-lookup.max` to 2 or 3 and,
where a window must pass, the test `Clock` (as the R16 tests do) and a short window. R19-S8 runs the same calls in
`response` and in `smtp` mode. R19-S9 reads the mail queue and the mail budget through the API as R16-S5 does; its lookup window is shorter than the
mail window, and the test `Clock` advances past the lookup window but not the mail window, so the last 429 is the mail
one. R19-S10 deactivates the teacher with the admin API after the budget is used. R19-S11 captures the log output;
R19-S12 calls as a student.
