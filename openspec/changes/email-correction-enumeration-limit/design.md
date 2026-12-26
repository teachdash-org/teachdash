# Design

## Context

See proposal.md, "Why". `StudentEmailService` (`enrolment/domain`) serves the teacher correction in one transaction:
it locks the teacher row, answers 404 for a student that is not the caller's, then calls `AccountEmailService`
(`accounts/domain`), which the admin correction (accounts R22) shares. `TeacherLookupLimiter` (R19) is package-private
in `enrolment/domain` and has `check` (429) and `count`.

## Goals / Non-Goals

**Goals:** refused adds and refused corrections of one teacher together stay within the R19 budget.

**Non-Goals:** see proposal.md, "Out of Scope".

## Decisions

### The limiter is called from `StudentEmailService`

`StudentEmailService` gets the existing `TeacherLookupLimiter`. `AccountEmailService` does not know about it, so the
admin correction does not change. Rejected: a second limiter or budget (Clarifications 2), and a check in the
controller, which would run outside the teacher lock and before the 404.

### Order

1. Teacher lock and own-student check (401, 404).
2. `requireCorrectableState` (404, `TARGET_ACCOUNT_DEACTIVATED`, `EMAIL_LOCKED`).
3. `lookupLimiter.check` (429).
4. `smtp` mode only: the R16 mail slot, so a limited call spends none.
5. `requireEmailFree`, then `correct` or `correctMailed`.

The `response` path now calls `requireCorrectableState` and `requireEmailFree` itself, with the check between them;
`requireCorrectable` then has no caller and is removed (its note on spending no budget on a refusal goes to
`requireCorrectableState`).

### What counts

Step 5 is wrapped: an `ApiException` with code `EMAIL_TAKEN` counts one and is rethrown. It covers the lookup and
the unique-index race at the store (R19-S18). Nothing else counts: not the 404 and state checks, not 422 or the
per-address 429 of the mail, not a success. An own address in another case is not a refusal. A counted `EMAIL_TAKEN`
in `smtp` mode keeps spending its mail slot, as today (accounts R23-S17). The count is in memory and is not rolled back
with the transaction.

The teacher row lock serializes one teacher's adds and corrections, so check-then-count cannot race between them on
one instance, as for R19 today.

`TeacherLookupLimiter`'s class comment says "refused adds"; it is updated to name corrections.

## Risks / Trade-offs

- [A teacher with 30 refused add lines cannot correct a mistyped address for up to 1 h] -> the answer carries
  `Retry-After`; accepted (Clarifications 4 iii).
- [A free address stays learnable through a successful correction; in `response` mode that costs nothing] -> accepted
  (Clarifications 4 ii).
- [A restart resets the counter] -> accepted by R19 already.

## Migration Plan

No Flyway migration: the counter is in memory and no stored data changes. No new property or dependency. Rollback is a
revert.

## How the scenarios are tested

API tests in `enrolment/api` with `@TestPropertySource` setting `teachdash.rate-limit.teacher-lookup.max=2`, as the
existing R19 tests do. Data is created by fixtures or the implemented endpoints. R19-S15 uses a short lookup window and
the test `Clock`, as R19-S9. R19-S14 captures the log output. R19-S18 uses a `@MockitoSpyBean` on `UserRepository`
that returns no account for the taken address from `findByEmailIgnoreCase`, so the unique index refuses at the store. It
runs in `response` mode and in `smtp` mode, with a new teacher per mode; the default mail budget is enough.
Each scenario expects a lookup 429 that the current code does not give, so each test is red in pass 1.
