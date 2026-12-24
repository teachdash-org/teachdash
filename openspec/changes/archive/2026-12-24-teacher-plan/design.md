# Design: teacher-plan

## Context

`plans` holds the tier catalogue (V43) and `GET /api/plans`. Teachers are created only by `TeacherAdminService.createTeacher`; `createTeacherMailed` calls it in the same transaction. `AdminBootstrap` creates an admin and registration creates students; no SQL or seed creates a teacher. Decisions D1-D13 are in proposal.md.

## Goals / Non-Goals

Goals: one stored plan per teacher and one method that answers "which limits does this teacher have". Non-goals: enforcing limits (#460-#462), expiry (#463), any screen.

## Table (V46__teacher_plans.sql)

```sql
create table teacher_plans (
    teacher_id  uuid        not null constraint teacher_plans_pkey primary key
                            constraint teacher_plans_teacher_fk references users (id) on delete cascade,
    plan_code   text        not null constraint teacher_plans_plan_fk references plans (code),
    valid_until date,
    updated_at  timestamptz not null
);

insert into teacher_plans (teacher_id, plan_code, valid_until, updated_at)
select u.id, (select code from plans order by rank desc limit 1), null, now()
from users u
where u.role = 'TEACHER';
```

No index on `plan_code`: the table has one row per teacher and tiers are not deleted by the application.

V44 (#941) and V45 (#966) are taken by open pull requests that merge first. Before the code gate compare with `origin/main`; if V46 is taken, rename the file and rerun the backend tests.

## Package layout

```
plans/            leaf: depends on common only
  domain/         PlanService (limitsOf, assignInitial, read, set), Plan, TeacherPlan, InitialPlan
  persistence/    PlanRepository, TeacherPlanRepository
teacherplans/     new composition package (precedent admincontent)
  api/            the three endpoints
  api/dto/        request and view records
  domain/         builds the view, checks the request
```

- `accounts` uses `plans` (`assignInitial`). `teacherplans` uses `plans`, `accounts`, `enrolment` and `media` through domain services. Nothing depends on `teacherplans`, so there is no cycle, also after #460-#462 make `enrolment`, `media` and `llm` depend on `plans`.
- New small methods, each calling an existing query: in `accounts` "is this id a teacher" (`existsByIdAndRole`), in `enrolment` the unfiltered `countStudents`, in `media` `usedBytes`. No second query for usage.

## Decisions

### Reading and writing

- `limitsOf(teacherId)` returns a `Plan`: the row's tier, else the tier marked default. No role check and no cache; `valid_until` is not read. Only teacher paths write rows and a role never changes, so another id finds no row.
- `set` is one `insert .. on conflict (teacher_id) do update`; `updated_at` comes from the application `Clock`. The answer is built from the written values, not from a second read. Rejected: select then insert or update, which fails on the primary key under parallel first writes.
- `assignInitial` inserts the initial tier with no date and joins the caller's transaction.
- Dates are bound and read as `LocalDate` (`setObject`/`getObject`), never through `java.sql.Date`, which would shift early dates.

### Request

- The request record binds both fields as `String`, so the existing Jackson rules give `INVALID_TYPE`, `INVALID_FORMAT` for NUL and lone surrogates, and `MALFORMED_REQUEST`. Binding `LocalDate` would let Jackson decide the accepted forms.
- Binding stops at the first NUL, lone surrogate or wrong type, so such a request names that field only (api-errors R1). For values that bind, the service collects both value errors before failing: `planCode` against the catalogue; `validUntil` with a small own parser: `[0-9]{4}-[0-9]{2}-[0-9]{2}` in full, `LocalDate.parse`, year at least 1. Homework's due date parser has no year bound and its code is not touched.
- Order: security filter (401, 403), path id conversion (404), body binding and value checks (400), teacher check (404). The path variable is declared before the body.
- The view record is `{plan{code,maxStudents,mediaQuotaBytes,llmDailyTokens}, validUntil, usage{students,mediaBytes}}`, `validUntil` serialised also when null. The three handlers set `Cache-Control: no-store`, read no query parameter and add no log statement.

### Start-up check

`InitialPlan` in `plans.domain` implements `SmartInitializingSingleton`, so it runs after all singletons and before the web server listens. It takes `teachdash.plans.initial-plan` from the environment without trimming and throws `IllegalStateException("teachdash.plans.initial-plan must be the code of a tier in the plans table")` unless it equals a code in `plans`. It also gives `PlanService` the code. R4-S4 is tested with `ApplicationContextRunner` and a stubbed repository; every full-context test is the positive case.

R4-S8 uses the same runner, so no extra application context is started: `InitialPlan` and `PlanService` with the property `standard` and stubbed repositories; `assignInitial` must store `standard`. A hard-coded `pro` or "the highest rank" fails it. That creating a teacher calls `assignInitial` is shown by R4-S1 to R4-S3 on the full context. The tests fix two shapes: `InitialPlan` reads the tiers with `PlanRepository.findAll()`, and `assignInitial` writes only with `TeacherPlanRepository.upsert(teacherId, planCode, validUntil, updatedAt)`, the method `set` uses too.

`application.properties` gets `teachdash.plans.initial-plan=pro`. The test profile does not override it, so tests use the same value. It is not passed through compose.

## Locks

No explicit lock is taken. The reasoning rests on PostgreSQL's documented behaviour; nothing was run.

| Pair | Outcome | Why no lock | Test |
| --- | --- | --- | --- |
| PUT / PUT, same teacher | both 200, last write wins, each answer shows its own | the upsert serialises on the primary key | R3-S11 |
| PUT / deactivation or reactivation | either order gives the same rows | a first write's foreign-key check takes `FOR KEY SHARE` on the teacher's `users` row, so it may wait behind a holder of `FOR UPDATE` on it (`MediaService.insertWithinQuota`, `AssignmentEnding`); the `PUT` holds no other lock, so no deadlock. A deactivated teacher is a teacher; role never changes, teachers are never deleted | none |
| PUT / teacher creation | 404 before the commit, a normal replace after | the teacher and the row appear in one commit | none |
| view read / PUT | old or new plan | one row, one statement | none |
| view read / student removal, upload, file deletion | plan and each usage number are read by separate statements and may be a moment apart | the view is informational; limits are enforced by #460-#462 under their own locks | none |
| PUT / tier delete or rename | refused by the foreign key | no endpoint changes tiers | R3-S12 |

R3-S11's test takes `lock table teacher_plans in exclusive mode` in its own transaction (plain reads pass, writes wait), sends four `PUT`s, waits until four lock requests on the table are not granted or all four requests have answered (as with the 501 stubs), then commits and asserts. A select-then-insert implementation then fails on the primary key, so the test is red for it. Four, not more: the test pool has 8 connections.

## What #460-#463 call

`PlanService.limitsOf(teacherId)` only: #460 reads `maxStudents()`, #461 `mediaQuotaBytes()`, #462 `llmDailyTokens()`. #463 decides inside the method what a past `valid_until` means. #460 and #461 count usage with the same `countStudents` and `usedBytes` as the view.

## Test support

- `ApiTest.createUser` also inserts a `pro` row for role `TEACHER`, so existing and later tests have teachers as production does.
- `TestPlans.set(teacherId, code)` and `TestPlans.remove(teacherId)` in `com.teachdash.support`, used here and by #460-#463.
- R4-S3 adds a temporary `check (false) not valid` constraint to `teacher_plans` and drops it in `finally` (truncation between tests would keep it).

## Backfill check (by hand, D1)

No committed test proves the backfill. In the code phase, one run on a scratch database that is not committed: migrate to the version before V46, insert an active teacher, a deactivated teacher, a student and an admin, migrate on, and read `teacher_plans`. Expected: rows for the two teachers only, `plan_code` of the highest rank (`pro`), `valid_until` null. The result is recorded in the PR.

## Migration plan

Deploy as usual: Flyway runs on start. `docs/deployment.md` deploys one VPS with `docker compose pull && docker compose up -d`, so the old backend container is replaced, not run beside the new one (Compose behaviour; the document does not say it). Rollback is the previous image; the table can stay.

## Risks / Trade-offs

- [The start-up check reads `plans` before Flyway has migrated] → it runs after all singletons, Flyway's initialiser included; the tests phase confirms this with a full-context start on an empty database, which every `ApiTest` run does.
- [An old image running against the new schema (a rollback) creates a teacher without a row, who then has `free` limits after a later deploy] → the admin sets the plan with the `PUT`; nothing enforces limits before #460-#462.
- [V44 or V45 does not merge before this change] → renumber before the merge, so no later-numbered migration is applied first.
- [The application starts only with a valid initial tier; a wrong value stops the deploy] → the value is in `application.properties`, and every test run starts with it.
