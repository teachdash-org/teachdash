# Tasks: live-content-changed-rest

Test classes are under `backend/src/test/java/com/teachdash/`. Design: D3 lists why each existing test
file changes.

## 1. Failing tests (pass 1)

- [x] 1.1 New tests for live-lesson/R19-S12, S13 and S14 in `live/api/LiveContentChangedApiTest`, or in a class of their own if that file gets too long. S13 reads the quiet heartbeats after the repeat before it renames the lesson. No stub is needed. Verify each fails at THEN.
- [x] 1.2 Change items/R12-S5 in `items/api/ItemAttemptsAnswersTest` (A9): read each `content-changed` of the English item before the next write, no other event besides `ping`, nothing for the Russian item. Verify it fails at THEN.
- [x] 1.3 Change live-lesson/R7-S18 in `live/api/HiddenPartLiveStateApiTest` (A7): after the show, `assertContentChangedOnly` on both streams. Verify it fails at THEN.
- [x] 1.4 Change the steps of live-lesson/R19-S6 in `live/api/LiveContentChangedApiTest` (A8); its THEN checks stay. It stays green in pass 1, as none of its writes publishes today. Verify it passes, and prove it can fail by two temporary breaks, each restored: `showAll` publishes without the `shown > 0` condition, and `setMaxAttempts` publishes on its no-write path. The `shown > 0` break also proves R19-S13, but S13 is red until 3.2, so that proof is made in task 3.2.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend: the three publishes

- [x] 3.1 `ItemService.setMaxAttempts` publishes `LessonContentChanged` after the write only (D1). Verify R19-S14, R12-S5 and R19-S6 pass.
- [x] 3.2 `PartService.show` publishes after a row was updated, `PartService.showAll` only when `shown > 0` (D1). Verify R19-S12, S13, S6 and R7-S18 pass, and that R19-S13 fails under a temporary break, then restored: `showAll` publishes without the `shown > 0` condition (1.4).
- [x] 3.3 `scripts/full-build` is run once, scenario coverage included. Result at a7ee08257: backend, checks, coverage and bridge ok; Vitest FAILED on one test, `src/items/image/Preview.test.tsx` (web-item-image/R4-S3), which also failed in two runs of the file alone on the loaded machine. The cause is not known; this change has no diff under `frontend/`, and CI on the same commit is green, that file included (run 52047377959). Decided by the main agent on the engineer's delegation: no second full build, and a green `ci-ok` on the head is the proof for Vitest before the code gate.

## Workflow follow-up

- The PR is opened with a plain `scripts/flow/pr-draft` (`Closes #1242`).
- Code review gate.
- At archive, in the same PR: re-diff `items` R12 and `live-lesson` R19 against `main`.
- Mark the PR ready for the final code owner review.
