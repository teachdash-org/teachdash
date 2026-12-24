# Tasks

## 1. Failing tests

- [x] 1.1 Add migration `V45__group_courses.sql` (design D1); verify the context starts on a fresh database
- [x] 1.2 Add stubs returning 501, marked `STUB`, for `PUT`, `DELETE` and `GET` of the group's courses and of a course's lessons and access (design D2); `addMember` stays as it is. Verify each of the six paths answers 501 to a teacher
- [x] 1.3 Add `ApiTest` helpers that insert and read group course and lesson records directly; verify the tests compile
- [x] 1.4 Write `groups/R4-S1` to `R4-S8` in `groups/api/GroupCoursesTest`, one test per scenario with the ID in `@DisplayName` and `// given`, `// when`, `// then`; WHEN only captures responses. R4-S5 includes the groups without members, where only the group's own checks decide
- [x] 1.5 Write `groups/R5-S1` to `R5-S8` in `groups/api/GroupLessonAccessTest`, same rules. R5-S6 and R5-S7 include the groups without members, where only the group's own checks decide
- [x] 1.5a In R4-S8 and R5-S8 create the two students with fixed ids (`ApiTest.createUser(UUID id, ...)`, design D5): the first in `order by student_id` comes before, the second fails, and the trigger raises only once the first student's change is visible (R4-S9 and R5-S9 are written in 1.7 and take their fixed ids there)
- [x] 1.6 Write `groups/R6-S1` to `R6-S5` in `groups/api/GroupMembershipAccessTest` and `groups/R2-S10` in `groups/api/DeleteGroupTest`, same rules. In the existing R2-S6 test only the `@DisplayName` changes, to `[groups/R2-S6] Deleting a group keeps its members' courses, lessons and answers` (Clarification 16)
- [x] 1.7 Write `groups/R4-S9`, `R4-S10`, `R5-S9`, `R5-S10`, `R6-S6`, `R6-S8` (with `HeldLock`) and `R6-S7` (with `Parallel`) in `groups/api/GroupAccessRaceTest`, same rules (design D5). R4-S9 and R5-S9 create the students with fixed ids, "Анна" first in `order by student_id`
- [x] 1.8 Run `./gradlew test` and `scripts/check-scenario-coverage.sh`; verify coverage passes and each new test fails at its THEN step. The exception is `groups/R4-S9`, `R4-S10`, `R5-S9`, `R5-S10` and `R6-S8`: with the 501 stubs they fail at the waiting step (the request ends without waiting), which is the right reason. `groups/R2-S10`, `R4-S6` (the schema cascades) and `R6-S2` (an add that applies nothing) are expected to pass already; report any other that does, with the reason
- [x] 1.9 List the stubs and `V45` in `.agents/reports/groups-assign/stubs.md` for the PR description

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP: no production code before approval (approved for 79dfe880..d4a3bf06)

## 3. Courses of a group (backend)

- [x] 3.1 Add the queries and records for group courses and replace the three course stubs (design D2-D4); verify `GroupCoursesTest` (without R4-S2 and R4-S3, which need the lesson endpoints of group 4) and R4-S9 and R4-S10 in `GroupAccessRaceTest` pass

- [x] 3.2 Mutation check, not committed: take the teacher-row lock out of the course assignment and then out of the course removal; verify `groups/R4-S9` and then `groups/R4-S10` turn red, restore, and note the failure text in `.agents/reports/groups-assign/mutations.md`

## 4. Lessons open for a group (backend)

- [x] 4.1 Add the lesson record queries and replace the three lesson stubs (design D2-D4); verify `GroupCoursesTest`, `GroupLessonAccessTest` and the R4 and R5 tests of `GroupAccessRaceTest` pass and no `STUB` is left in `groups`

- [x] 4.2 Mutation check as in 3.2: without the lock in the open `groups/R5-S9` turns red, without the lock in the close `groups/R5-S10`

## 5. Joining a group (backend)

- [x] 5.1 Make `addMember` apply the group's courses and open lessons (design D3); verify `GroupMembershipAccessTest`, `GroupAccessRaceTest` and the existing `GroupMembersTest` and `GroupMembersCleanupTest` pass

- [x] 5.2 Mutation check as in 3.2: in `addMember`, read the group's courses before the teacher-row lock; `groups/R6-S6` turns red. Remove the transaction's rollback (each write in its own transaction): `groups/R4-S8`, `R5-S8` and `R6-S4` turn red

## 5a. Fixes after the slice reviews

- [x] 5a.1 Give `GroupService` its three new collaborators through the constructor, as `final` fields, and remove the `@Autowired` method; in `GroupServiceTest` the one constructor call passes three more nulls, no assertion changes (F13). Verify `GroupServiceTest` and `GroupMembershipAccessTest` pass
- [x] 5a.2 Write `groups/R5-S11`, `R5-S12` and `R5-S13` in `groups/api/GroupLessonAccessTest`, same rules as 1.5; verify they pass and `scripts/check-scenario-coverage.sh` passes
- [x] 5a.3 Mutation checks, not committed, each restored and noted in `.agents/reports/groups-assign/mutations.md`: drop the `lesson_id` condition in `GroupCourseRepository.closeLesson` (`groups/R5-S11` turns red); drop the `group_id` condition in `GroupCourseRepository.exists` (`groups/R5-S12` turns red); loop over all members in `GroupCourseService.closeLesson` (`groups/R5-S13` turns red)

## 6. Verification (backend)

- [x] 6.1 Run `./gradlew cleanTest test`, `./gradlew spotlessCheck` and `scripts/check-scenario-coverage.sh`; verify they pass and the approved tests are unchanged
- [x] 6.2 `git fetch` and check the migration number against `origin/main` when the PR is ready: PR #966 merges only after #941, with no renumbering; if another `V45` is on `main`, ask the main agent (checked 2026-12-24: the highest on `origin/main` is `V43`, #941 with `V44` is open, `V45` is free and kept)

## Workflow follow-up

- Code review gate: the `code-gate-reviewer` runs, then the code is approved in the PR.
- Archive in the same PR, after confirming every scenario ID has a matching test; after the sync, retitle `groups/R2-S6` in `openspec/specs/groups/spec.md` to "Deleting a group keeps its members' courses, lessons and answers" (GIVEN, WHEN and THEN unchanged); extend the Purpose of `openspec/specs/groups/spec.md` to name group courses and lessons.
- Mark the PR ready for the final code owner review.
