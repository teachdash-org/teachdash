# Tasks

## 1. Failing tests

- [x] 1.1 Add stubs returning 501, marked `STUB`, for the two `GET` paths in `groups/api/GroupResultsController` (design D5); verify both answer 501 to a teacher
- [x] 1.2 Add `groups/support/GroupResultsApiTest` with the shared setup (design D8), without editing `support/ApiTest.java`; verify the tests compile
- [x] 1.3 Write `groups/R7-S1` to `R7-S9` in `groups/api/GroupLessonResultsTest`, one test per scenario with the ID in `@DisplayName` and `// given`, `// when`, `// then`; WHEN captures responses and makes only the changes the scenario's WHEN names (R7-S3 to S5, S7 and S9)
- [x] 1.4 Write `groups/R8-S1` to `R8-S7` in `groups/api/GroupLessonMembersTest`, same rules (R8-S2 and S6 make changes in WHEN)
- [x] 1.5 Run `./gradlew test` and `scripts/check-scenario-coverage.sh`; verify coverage passes and each new test fails at its THEN step. The exception: R7-S7 and R8-S6 fail at the waiting step (a stub ends without waiting), which is the right reason. No test is expected to pass against the stubs; report any that does, with the reason
- [x] 1.6 List the stubs in `.agents/reports/groups-results/stubs.md` for the PR description

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP: no production code before approval (approved for 2c039081..34f72594 by the main agent on the delegation)

## 3. Results per item (backend)

- [x] 3.1 Add the repository statement, service and response records for results and replace its stub (design D1, D2, D4, D5); verify `GroupLessonResultsTest` passes except R7-S8 and R7-S9, which also call the members path and pass after 4.1
- [x] 3.2 Mutation check, not committed: split the statement so members are read first and answers in a second one; verify `groups/R7-S7` turns red, restore, and note the failure in `.agents/reports/groups-results/mutations.md`
- [x] 3.3 Mutation checks on the results statement and endpoint, not committed, one at a time, each restored and noted in `mutations.md` (mutation: test that turns red):
  - group not scoped by teacher: `R7-S8`
  - lesson not scoped by teacher: `R7-S8`
  - items not filtered by lesson: `R7-S1`
  - access not filtered by lesson: `R7-S5`
  - members not filtered by group: `R7-S1`
  - teacher-only filter dropped: `R7-S4`
  - answerable-type filter dropped: `R7-S1`, `R7-S6`
  - answers of closed members counted: `R7-S5`
  - `unchecked` counted as wrong: `R7-S1`, `R7-S3`
  - item order by item position only, by item id, or by part position only: `R7-S1`
  - `no-store` not set by the controller: not testable, Spring Security's default headers add it to the 200 too; checked in code review (design D5)

## 4. Summary per member (backend)

- [x] 4.1 Add the members statement and replace its stub (design D3); verify `GroupLessonResultsTest` and `GroupLessonMembersTest` pass and no `STUB` is left in `groups`
- [x] 4.2 Mutation check as in 3.2 for the members statement: `groups/R8-S6` turns red
- [x] 4.3 Mutation checks on the members statement and endpoint, as in 3.3:
  - group not scoped by teacher: `R7-S8`
  - lesson's course not tied to the group's teacher: `R7-S8`
  - items not filtered by lesson: `R8-S1`
  - access not filtered by lesson: `R8-S2`
  - members not filtered by group: `R8-S1`
  - teacher-only filter dropped: `R8-S4`
  - answerable-type filter dropped: not testable, no answer can exist for a non-answerable item (item types do not change and only answerable ones accept answers); checked in code review
  - answers of closed members counted: `R8-S2`, `R8-S6`
  - `unchecked` counted as wrong: `R8-S1`
  - members ordered without the `und-x-icu` collation, or by id: `R8-S3`
  - id tie-break of equal names dropped: not testable deterministically: `R8-S3` stayed green without the tie-break, and the query plan is not guaranteed; checked in code review
  - `no-store` not set by the controller: not testable, as in 3.3

## 5. Verification (backend)

- [x] 5.1 Run `./gradlew spotlessCheck test` and `scripts/check-scenario-coverage.sh`; verify they pass, the approved tests are unchanged, and `git diff origin/main --stat` touches neither `ItemRepository`, `StudentContentRepository` nor `support/ApiTest.java`

## Workflow follow-up

- Code review gate: the `code-gate-reviewer` runs, then the code is approved in the PR.
- Archive in the same PR, after confirming every scenario ID has a matching test; after the sync, extend the Purpose of `openspec/specs/groups/spec.md` with "and read how its members did on a lesson".
- Mark the PR ready for the final code owner review.
