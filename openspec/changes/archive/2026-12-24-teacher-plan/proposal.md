# Proposal: teacher-plan (#459)

## Why

The tiers exist (plans R1-R2), but no teacher is on one. #460-#463 need one place that says which limits a teacher has before they can enforce any.

## Clarifications

The migration test, in the engineer's words:

> "Write no test that only proves the migration or backfill ran; do test the constraints."

This overrides the issue's "The backfill has its own migration test". The backfill is still written; it is checked by hand (design.md).

Everything below is **decided by the main agent on the engineer's delegation**.

- D1 Constraint tests stay: one row per teacher, plan code required and existing, a tier in use cannot be deleted or renamed, deleting a user removes the row. No scenario promises a backfill test.
- D2 A component in `plans` refuses start-up, before the web server listens, when `teachdash.plans.initial-plan` is missing, empty, blank or not exactly a code in `plans` (case and spaces count). Message: `teachdash.plans.initial-plan must be the code of a tier in the plans table`; it names the property, not the value. The property is not passed through compose and there is no new environment variable.
- D3 No explicit lock. The `PUT` is the role check and one `INSERT .. ON CONFLICT (teacher_id) DO UPDATE`; the last write wins and each answer shows its own write.
- D4 `validUntil` is a JSON string, exactly `YYYY-MM-DD` in ASCII digits, a real calendar date, years 0001-9999; past dates and today are accepted; it is returned as the same string, or null. Other strings are `INVALID_FORMAT`, a non-string is `INVALID_TYPE`. Missing and null mean no expiry: the `PUT` replaces the whole plan. Homework code is not touched.
- D5 `planCode` missing, null or blank is `REQUIRED`; unknown (other case too), NUL or a lone surrogate is `INVALID_FORMAT`; a non-string is `INVALID_TYPE`. Unknown fields are ignored. No body, broken JSON or an array is 400 `MALFORMED_REQUEST`. Value errors found after binding come in one `VALIDATION_FAILED` for both fields; NUL, a lone surrogate or a wrong type stops binding and names that field only. A refused `PUT` changes nothing.
- D6 Order of checks: 401/403 (role, CSRF), then a malformed id (404), then the body (400), then "not a teacher" (404).
- D7 `students` is every `teacher_students` row of the teacher (passwordless students count, join links do not), the count #460 will use. `mediaBytes` is the library sum the media quota already uses (#461): answer files are out, unreferenced files count until their row is deleted, copies count for the copier. No second query is written. Deactivation removes the assignments, so a deactivated teacher shows 0 students and reactivation does not restore them.
- D8 `limitsOf(id)` returns the row's tier, else the default tier; an id that is not a teacher gets the default tier, with no error. `valid_until` is not looked at (#463). No caching.
- D9 `plan_code` references `plans(code)` with no action on delete or update; `teacher_id` references `users`, on delete cascade.
- D10 The only production path that creates a teacher is `TeacherAdminService.createTeacher` (the mailed variant calls it in the same transaction); it assigns the initial plan in that transaction. The test helper `ApiTest` inserts a `pro` row for the teachers it creates; `TestPlans` changes or removes it.
- D11 `plans` stays a leaf package; `accounts` uses it; a new composition package `teacherplans` holds the three endpoints.
- D12 The view's keys are exactly `plan` (`code`, `maxStudents`, `mediaQuotaBytes`, `llmDailyTokens`), `validUntil` (present as null) and `usage` (`students`, `mediaBytes`). Both `GET`s and the `PUT` answer `Cache-Control: no-store`. No query parameter is read. The `PUT` writes no log line.
- D13 The migration is V46. The backfill gives every user with role TEACHER, active or not, the tier of the highest rank in `plans`, with no date. The issue's "V26" is out of date.
- D14 (tests phase) No existing test is changed. The only change to existing test code is in `ApiTest`: `createUser` also stores a `pro` plan for a teacher, and `testPlans()` is added. Flyway and `scripts/check-migration-order.sh` accept V46 without V44 and V45.
- D15 (tests phase) R3-S12 is green before the code: the migration carries the constraints. The `no-store` assertions stay but do not prove the handlers' own header, because Spring Security already sends one.
- D16 (code phase) The approved test of R3-S8 is changed: it joined each answer to a label as text, and the key order of `Map.of` in that text changes from one JVM to the next, so it failed on about half of the runs. It now compares the values themselves; the requests and the expected answers stay the same.

### Research

Two angles, both from the code; nothing was run.

- Admin paths and locks: teacher rows are never deleted and a role never changes, so the plan row needs no lock against deactivation or creation.
- Usage and start-up: the student count and the library byte sum already exist and are reused.

## What Changes

- New table `teacher_plans` (migration V46) with a backfill of the existing teachers to the top tier.
- `PUT` and `GET /api/admin/teachers/{id}/plan`, and `GET /api/teacher/plan`.
- `PlanService.limitsOf(teacherId)`, the one method #460-#463 call.
- A new teacher gets the tier of `teachdash.plans.initial-plan` (`pro`); the application does not start with a value that is not a tier.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plans`: adds R3 (the admin sets and reads a teacher's plan), R4 (initial and default tier) and R5 (a teacher reads own plan and usage). No requirement is modified.

## Out of Scope

- Enforcing any limit (#460-#462) and what happens after `validUntil` (#463).
- LLM usage in the view (#462).
- Payments, and any screen.

## Impact

- Backend only: packages `plans`, `teacherplans` (new), `accounts`, `enrolment`, `media`; migration V46; one property; test support.
- V44 (#941) and V45 (#966) are taken by open pull requests that merge first.
- No new dependency. No behaviour that the current frontend sees changes.
