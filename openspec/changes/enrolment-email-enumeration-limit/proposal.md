# Proposal

## Why

A teacher can learn which emails have an account by registering them one after another (issue #834): the answers
`EMAIL_TAKEN` (a teacher or admin), `STUDENT_EXISTS` (a student of another teacher) and `ALREADY_ENROLLED` differ from
the 201 of a new email, and only the mail budget (R16, `smtp` mode only) limits the calls, and only for a new email.
Neither the single nor the bulk endpoint bounds these refused lookups.

## Clarifications

- **Engineer's answer** (the engineer, 2026-12-24, "По рекомендациям" to the main agent's batch): a separate
  per-teacher limit on refused lookups (the refusals `EMAIL_TAKEN`, `STUDENT_EXISTS`, `ALREADY_ENROLLED`), shared by the
  single and the bulk endpoint, 30 per hour by default, configurable, answering 429 `RATE_LIMITED` as R16 does. The
  codes stay as they are: no merging of codes, no hiding of the answer below the limit.
- **D1** (decided by the main agent on the engineer's delegation (unattended run), option easiest to undo, from
  researcher-1): counting is one per add (single call or bulk line) that ends in `EMAIL_TAKEN`, `STUDENT_EXISTS` or
  `ALREADY_ENROLLED`; an in-request duplicate line ends in `ALREADY_ENROLLED` and counts. A success, a validation
  failure, a 401/403/400 body error and a `RATE_LIMITED` answer do not count.
  Q1 (spec-critic-1: do `ALREADY_ENROLLED` and in-request duplicate lines count?), answer A, decided by the main agent
  on the engineer's delegation: yes, they count; they reveal enrolment state like the other two codes, and keeping one
  rule is easiest to undo.
- **D2** (same basis; changed after spec-critic-1 F2): under the teacher row lock, which already serializes one
  teacher's adds (single and bulk lines), the counter is checked before the email is looked up, whether it is new or
  existing (else the 429 would leak); at the limit the add answers `RATE_LIMITED` with no lookup. One is counted only
  when the add ends in one of the three refusals; there is no reserve and no give-back. The check runs after the
  teacher lock, so a deactivated teacher still gets 401 first.
- **D3** (same basis): bulk has no whole-request 429; a limited line fails per line with `RATE_LIMITED` and
  `retryAfterSeconds`, earlier lines keep their result, the response is 200, as R17 does for the mail budget.
- **D4** (same basis): storage is in memory, a fixed one-hour window from the first counted refusal, like
  `TeacherMailLimiter` (R16); a restart resets it; the same `max-keys` bound. No migration.
- **D5** (same basis): config keys `teachdash.rate-limit.teacher-lookup.max=30` and
  `teachdash.rate-limit.teacher-lookup.window=1h`.
- **D6** (same basis): `Retry-After` header (seconds until the window ends, 1 to the window) on the single endpoint,
  `retryAfterSeconds` per bulk line, as R16.
- **D7** (same basis): the limit applies in both mail modes (`response` and `smtp`), unlike R16, which counts only in
  `smtp`.
- **D8** (same basis): one ADDED requirement R19 and no MODIFIED requirement (R1 has 481 and R17 498 characters, no
  room); R19 states that its answer comes before the R1 and R17 answers. A limited add spends no mail slot; R16 is
  unchanged.
- **D9** (same basis): out of scope are other endpoints that may answer `EMAIL_TAKEN` (for example a student email
  correction); the critic may raise them as a follow-up.
- **D10** (pass 1, decided by the tests orchestrator on the engineer's delegation): no stubs and no migration; the
  tests set the new properties only through `@TestPropertySource`. R19-S10 passes in pass 1 as a guard (a deactivated
  teacher already gets 401; its setup spends the budget, so a limiter placed before the auth check would fail it); it
  is not counted in `red` and needs no follow-up issue (reviewer-1 F2). The extra "and ... 429" steps after the THEN
  lines of R19-S1, S5, S7 and S12 add assertions, weaken nothing, and stay (reviewer-1 F3, no follow-up issue). R19-S1
  has its own test class with a budget of 3 (reviewer-1 F1). The R19-S12 test also shows the student's calls count
  nothing (spec-critic-2 F8). Gradle ran in the local `eclipse-temurin:25-jdk` container with the Docker socket
  mounted and `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`, as in PR #1042 (no local JDK). No existing test
  changed.
- **D11** (pass 2, decided by the code orchestrator on the engineer's delegation, from a researcher's options): task
  3.1 asks for a unit check of `max-keys` that the pass-1 tests do not cover (reviewer-4 F4), so pass 2 adds one new
  test file, `TeacherLookupLimiterTest` (d586156b7); no approved or existing test is edited. Rejected: a comment-only
  edit of an approved test to take the re-approval path (it exists only to pass the check), and leaving F4 open. The
  tests gate is requested again for d586156b7 alone; its tests pass at the head (they come after the code), so its
  reviewer report (reviewer-5) has no `red` field, and `gate-check` may refuse it: then the engineer decides. Undo:
  delete the file.
- **D12** (pass 2, same basis as D11): code-gate-reviewer-1 F1 found no test that fails when the refusal-code filter
  in `StudentRegistrationService` counts every `ApiException` (a mail 429 would then spend a lookup slot, against D1).
  Pass 2 adds one more new test file for it, in `smtp` mode, without editing an approved test; the tests gate request
  covers both new files (D11). Undo: delete the file.

## Research

researcher-1, verified on main: `TeacherMailLimiter` is in memory with a fixed window and keys
`teachdash.rate-limit.teacher-mail.*`; the latest migration is V49; a bulk body has 1 to 30 lines (R18-S4); R17 fails a
line with the single path's 4xx code and `retryAfterSeconds`, and a bulk request is never 429 as a whole; no existing
test makes 30 refusals by one teacher. Open PRs #1043, #1042, #1041 and #997 do not touch `student-enrolment`.

## What Changes

- A teacher's adds (single or bulk line) that end in `EMAIL_TAKEN`, `STUDENT_EXISTS` or `ALREADY_ENROLLED` spend a
  per-teacher budget, 30 per hour by default; over it the add is 429 `RATE_LIMITED` with `Retry-After` (a bulk line
  fails with `RATE_LIMITED` and `retryAfterSeconds`) before the email is looked up, for an existing and for a new email.
- Once the limit is used, every add answers 429 for the rest of the window, new students too; one bulk request of 30
  refused lines can use the whole hour.
- Below the limit the refusals keep their codes. Both mail modes are limited.

## Out of Scope

- Other endpoints that may answer `EMAIL_TAKEN` (D9).
- A counter shared across instances or kept over a restart (D4).
- Hiding the answers or merging the codes below the limit (engineer's answer).
- Frontend: the error text for the 429 on these screens is not changed here.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `student-enrolment`: new R19 (refused email lookups are limited per teacher). R1, R16 and R17 do not change.

## Impact

- API: `POST /api/teacher/students` and `POST /api/teacher/students/bulk` can answer 429 `RATE_LIMITED` (the bulk
  endpoint per line) for a refused lookup.
- Backend: `enrolment/domain` (a limiter like `TeacherMailLimiter`, the registration service), two new properties.
- No migration, no new dependency, no deployment or secret change.
