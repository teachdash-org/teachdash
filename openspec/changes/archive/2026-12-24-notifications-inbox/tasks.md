# Tasks

## 1. Failing tests

One test per scenario with `@DisplayName("[<ID>] ...")`, in `com.teachdash.notifications`. Data is created directly or through existing endpoints.

- [x] 1.1 Add the stubs, each marked `STUB`: the four endpoints answering 501, `Notifications.add` doing nothing, `NotificationType` and `NotificationPair`; verify the backend test sources compile
- [x] 1.2 Add `V47__notifications.sql` (design D1), check that `V47` is free on `origin/main`, and write the database test `notifications/R3-S10`; verify that its inserts are refused and its delete cascades, and that it fails at its THEN on the list read (501)
- [x] 1.3 Write the producer tests `notifications/R1-S1`..`R1-S4`; verify each fails at its THEN
- [x] 1.4 Write the producer tests `notifications/R1-S5`..`R1-S9`; verify each fails at its THEN
- [x] 1.5 Write the read tests `notifications/R2-S1`..`R2-S6`; verify each fails at its THEN
- [x] 1.6 Write the marking tests `notifications/R3-S1`..`R3-S5`; verify each fails at its THEN
- [x] 1.7 Write the tests `notifications/R3-S6`..`R3-S9` of the end of an assignment and the races; verify that `R3-S6`..`R3-S8` fail at their THEN on the list read (501) and that `R3-S9` fails because a call ends without waiting for the held row
- [x] 1.8 Verify `scripts/check-scenario-coverage.sh` passes and `spotlessCheck` is clean; write `.agents/reports/notifications-inbox/stubs.md` (stubs, migration, how each test fails) for the PR description

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Production code (backend)

- [x] 3.1 `NotificationRepository` and `Notifications.add` with mandatory transaction, clock and jsonb `params`; the Javadoc of `add` states that with a pair the caller holds the teacher's row (design D2); verified by `notifications/R1-S6` (outside a transaction) and `R2-S5`
- [x] 3.2 `LessonAccessRepository` reports the newly opened rows and `LessonAccessService` adds the notifications in the three open methods (design D3); verified by `notifications/R1-S1`..`R1-S9`
- [x] 3.3 List and unread count: repository queries, service, `NotificationController` and records in place of the GET stubs; verified by `notifications/R2-S1`..`R2-S6`
- [x] 3.4 Mark one and read all in place of the POST stubs (design D5); verified by `notifications/R3-S1`..`R3-S5`
- [x] 3.5 The ordered deletes and their calls in `AssignmentEnding.end` and `endAll` (design D4); verified by `notifications/R3-S6`..`R3-S10`
- [x] 3.6 Check that no `STUB` is left; run the full backend suite, `spotlessCheck` and `scripts/check-scenario-coverage.sh`; all pass with no existing test changed
- [x] 3.7 Mutation checks: apply each change alone, see the named test turn red, revert:
  - no lock of the teacher's row, or taken after the access insert, in `open`, `openAllLessons` or `openLessonForAll` -> `notifications/R1-S9`
  - no `order by id for update` in the delete of `end` -> `R3-S9` (removal); in the delete of `endAll` -> `R3-S9` (deactivation)
  - no `order by id for update` in read-all -> `R3-S9`
  - mark-read checks the row by a plain select and takes no row lock -> `R3-S9` (mark behind removal)
  - the result of the access insert ignored when adding -> `R1-S8` (also `R1-S1`)
  - recipient filter removed on the list or on `total` -> `R2-S4`; on the unread count -> `R2-S4`; on mark -> `R3-S2`; on read-all -> `R3-S3`
  - explicit delete removed (cascade only) -> `R3-S9`
  - `created_at desc` removed or ascending -> `R2-S1`; `id desc` removed or ascending -> `R2-S2`
  - `read_at` overwritten on mark -> `R3-S1`; read rows overwritten by read-all -> `R3-S3`
  - `MANDATORY` propagation removed from `add` -> `R1-S6`

## 4. Before the code gate

- [x] 4.1 `git fetch` and check that `V47` is still free and newer than every migration on `origin/main`, else renumber and rerun the backend tests; do not merge `main` unless files conflict; verify with `scripts/check-migration-order.sh`
- [x] 4.2 Write the merge order (after `V44`, `V45` and `V46` of #941, #966, #974) into the PR block "Decisions to check"; the PR is marked ready while they wait, without renumbering (design D1); verify in the PR description
- [x] 4.3 Put the "LOOK" rows of the proposal (4 and 7) into the PR block "Decisions to check"; verify in the PR description

## Workflow follow-up

- Code review gate.
- #981: the test of R1 on the group calls, once #966 and this change are merged (design D8).
- Archive in the same PR.
- Mark the PR ready for the final code owner review.
