# Tasks: teacher-plan

## 1. Failing tests

- [x] 1.1 Add `V46__teacher_plans.sql` (table, constraints and backfill as in design.md; take the next free number if V46 is taken)
- [x] 1.2 Add `STUB`s: the three endpoints in `teacherplans` returning 501, `PlanService.limitsOf`/`assignInitial`/`read`/`set` (not yet called from `accounts`), an empty `TeacherPlanRepository` (R4-S8 stubs it), and `InitialPlan` checking nothing; the `assignInitial` stub does nothing and does not throw, so R4-S8 fails at its THEN step
- [x] 1.3 Test support: `ApiTest` inserts a `pro` row for teachers; add `TestPlans.set` and `TestPlans.remove`
- [x] 1.4 Admin path tests: plans/R3-S1 (with the second teacher), R3-S2 (test clock moved forward before each `PUT`, `updated_at` asserted), R3-S3, R3-S8, R3-S9, R3-S10
- [x] 1.5 Request validation tests: plans/R3-S4, R3-S5, R3-S6, R3-S7
- [x] 1.6 Store tests: plans/R3-S11 (wait ends on four waiting lock requests or four answers, design.md "Locks") and R3-S12 (S12 is green in pass 1: the migration carries it)
- [x] 1.7 Initial tier tests: plans/R4-S1, R4-S2, R4-S3, R4-S4, R4-S8 (S4 and S8 with `ApplicationContextRunner`)
- [x] 1.8 Default tier and change tests: plans/R4-S5, R4-S6, R4-S7
- [x] 1.9 Teacher path tests: plans/R5-S1, R5-S2, R5-S3, R5-S4
- [x] 1.10 Run the new tests and `scripts/check-scenario-coverage.sh`; every test but R3-S12 fails at its THEN step; write the stubs and the migration to `.agents/reports/teacher-plan/stubs.md`

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend: store and initial tier

- [x] 3.1 `TeacherPlanRepository` and `PlanService.limitsOf`, `read`, `set`
- [x] 3.2 `InitialPlan` with the start-up check, and `teachdash.plans.initial-plan=pro` in `application.properties`
- [x] 3.3 `assignInitial`, called by `TeacherAdminService.createTeacher`

## 4. Backend: endpoints

- [x] 4.1 The domain methods of `accounts`, `enrolment` and `media` that `teacherplans` needs, each over its existing query
- [x] 4.2 `GET /api/teacher/plan` and `GET /api/admin/teachers/{id}/plan` with `no-store`
- [x] 4.3 `PUT /api/admin/teachers/{id}/plan`: parser, both errors together, check order, upsert; no log statement

## 5. Backfill check by hand

- [x] 5.1 Run the one-off check of design.md "Backfill check" on a scratch database, do not commit it, and record the result in the PR

## 6. Final checks

- [x] 6.1 Full backend suite (`spotlessCheck test`) and `scripts/check-scenario-coverage.sh` pass
- [x] 6.2 Check by reading the diff: the three handlers log nothing and read no query parameter, `plans` depends on `common` only, usage adds no query, `createTeacher` names no tier code, the `PUT` answer is built from the written values and not from a second read
- [x] 6.3 Compare the migration number with `origin/main`
- [x] 6.4 Mutation checks, each break made alone, the named tests run and seen red, then restored; the results go into the report, no mutation is committed:
  - `createTeacher` without the `assignInitial` call: R4-S1, R4-S2 and R4-S3
  - `assignInitial` in its own transaction: R4-S1 and R4-S2 (foreign key, the user is not committed; R4-S3 stays green); after the commit: R4-S3 only
  - `InitialPlan` without the check, with a trimmed value, and with a case-insensitive comparison: R4-S4; a hard-coded `pro`: R4-S8
  - the `PUT` and the admin `GET` without the teacher check, and with the check before the body checks: R3-S8
  - `GET /api/teacher/plan` taking the id from a query parameter, and the plan or either usage number read without the teacher filter: R5-S2, R3-S1
  - `set` as select then insert or update: R3-S11; `limitsOf` without the default tier: R4-S5
  - `on conflict` not updating `updated_at`: R3-S2; a cached `limitsOf`: R4-S6; `limitsOf` reading `valid_until`: R4-S7
  - the `validUntil` parser without the pattern or without the year bound: R3-S4

## Workflow follow-up

- [x] Code review gate
- [x] Archive in the same PR
- [x] At archive, replace the Purpose of `openspec/specs/plans/spec.md` with: "The catalogue of tiers a teacher can be on, with the limits of each, and each teacher's plan: which tier, until when, and how much of it is used. Kept in the database; the admin reads the catalogue and sets and reads any teacher's plan, a teacher reads the catalogue and the own plan."
- [ ] Mark the PR ready for the final code owner review
