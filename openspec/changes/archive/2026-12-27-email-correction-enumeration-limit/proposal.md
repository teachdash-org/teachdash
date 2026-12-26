# Proposal

## Why

A teacher can correct the email of an own student who has no password (`POST /api/teacher/students/{id}/email`,
accounts R23). A taken address answers `EMAIL_TAKEN`, so one such student lets the teacher probe any address
(issue #1046). The per-teacher lookup limit of #834 (student-enrolment R19) covers only the two add endpoints.

## Clarifications

The run is unattended: the engineer delegated all questions and gates to the main agent.

1. (decided by the main agent on the engineer's delegation) Option (a): an `EMAIL_TAKEN` refusal of the email
   correction spends the per-teacher lookup budget of student-enrolment R19. A spent budget answers 429 `RATE_LIMITED`
   after 404 / deactivated / locked and before the mail slot and the email lookup. Reason: the issue's own wording,
   weakens no access. Undo: revert.
2. (decided by the main agent on the engineer's delegation) The budget is shared with the adds of R19, not a separate
   one (issue: "the per-teacher lookup limit of #834").
3. (decided by the main agent on the engineer's delegation) Spec form: prefer MODIFIED R19, whole from main, statement
   within 500 characters without losing a rule; if it cannot fit, ADD one requirement for the correction and leave the
   R19 statement alone. R16, R22 and R23 stay unless a sentence or scenario of theirs becomes untrue.
4. (decided by the main agent on the engineer's delegation) "Engineer must look" in "Decisions to check", logged and
   not fixed: (i) in `smtp` mode taken-address probes were already capped at 30/h by the R16 mail slot, the unlimited
   case is `response` mode; (ii) a free address stays learnable through a successful correction (hiding it needs a
   pending-address flow and a migration: out of scope); (iii) once the budget is spent the teacher's adds and
   corrections get 429 for up to an hour while the UI banner says "a few minutes" (no UI change here).
5. (decided by the main agent on the engineer's delegation) Spec-critic round 1: F1-F4 accepted and fixed; F5 (the
   public join still answers `EMAIL_TAKEN`) not covered, named in "Out of Scope".
6. (decided by the main agent on the engineer's delegation) Spec-critic round 2: F6 accepted and fixed.

## Research

One angle, how the correction stops enumeration (researcher-1, main at b768f1cfd). Conclusion: a shared R19 budget
is the easiest option to undo (in-memory counter, no migration, config key or API shape change). The limiter and the
correction service are both in `enrolment`, so no dependency cycle. A separate budget would allow 60 refusals an hour.
"No distinguishable answer" needs a pending-address flow and a migration. The UI already shows `RATE_LIMITED` on the
correction, and no existing test is expected to break.

## What Changes

- A teacher's email correction refused with `EMAIL_TAKEN` spends one slot of the R19 budget, shared with the refused
  adds, in both mail modes.
- Once the budget is spent, a correction of a correctable own student is 429 `RATE_LIMITED` with `Retry-After`, for a
  taken and for a new address, before the lookup; it changes nothing and spends no mail slot. Adds are limited by
  refused corrections in the same way.

## Out of Scope

- The admin correction (accounts R22): it is not limited.
- Hiding the answer: a successful correction still shows that an address is free (Clarifications 4 ii).
- A counter shared across instances or kept over a restart.
- Frontend: the 429 banner text does not change (Clarifications 4 iii).
- The public join (student-enrolment R9) still answers `EMAIL_TAKEN`, limited only per client IP (R11): known, not
  covered here (Clarifications 5).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `student-enrolment`: R19 also counts and limits the teacher's email correction. R16 and accounts R22, R23 do not
  change.

## Impact

- API: `POST /api/teacher/students/{id}/email` can also answer 429 `RATE_LIMITED` for the lookup budget.
- Backend: `enrolment/domain` (`StudentEmailService` uses `TeacherLookupLimiter`); the unused
  `AccountEmailService.requireCorrectable` is removed.
- No migration, config key, dependency, deployment or frontend change.
