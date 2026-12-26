# Tasks: live-events-followups

Test classes are under `backend/src/test/java/com/teachdash/`. Design: D8 lists why each existing test
file changes.

## 1. Failing tests (pass 1)

- [x] 1.1 Stubs only, marked `STUB`: `common/LessonContentChanged`, the listener method, `LiveEventHub.lessonContentChanged` and the package-private `contentChanged(sessionId)`, all doing nothing. Verify the tests compile; list the stubs in `stubs.md`.
- [x] 1.2 `live/support/SseStream`: `ping` with data `{}` is a heartbeat item, any other data stays an event. Verify the existing stream tests stay green.
- [x] 1.3 `ping`: new tests for live-lesson/R18-S1 and R18-S2; change R4-S3 (`LiveEventStreamApiTest`, raw lines, display name as in D9), the `LiveEventClosingApiTest` helper (R6-S3) and the `event:ping` counts in `InProcessLiveEventHubPresenceTickTest`. Verify they fail at THEN.
- [x] 1.4 4 h: change live-lesson/R2-S4, R2-S6 (`LiveSessionTeacherReadApiTest`) and R6-S6 (`LiveEventClosingOtherApiTest`). Verify they fail at THEN.
- [x] 1.5 New `live/api/LiveContentChangedApiTest` for live-lesson/R19-S1 to S9 (S5 drives the draft save as `ImportDraftSaveTest` does and reads as in D8, in a class of its own, `live/api/LiveContentChangedImportApiTest`, as it needs the import test base); R19-S6 and S7 keep their positive control, so they fail now. New `live/api/LiveContentChangedExpiredApiTest` for R19-S11 (long heartbeat, D8). Verify each fails at THEN.
- [x] 1.6 live-lesson/R19-S10 in `InProcessLiveEventHubStateTest` (D8, no sleeps). Verify it fails at THEN.
- [x] 1.7 Change items/R13-S14 (`ItemHintAnswersTest`, display name as in D9), R7-S15 (`TeacherOnlyLiveStateApiTest`) and R7-S12 (`LiveStateApiTest`) to expect `content-changed` and nothing else but `ping`. In items/R11-S5 (`MoveItemLiveTest`) read the `content-changed` of the first move on both streams explicitly before the test reads on. `ItemHintTest`, the second test of R13-S14, needs no edit (D8). Verify the changed tests fail at THEN; `MoveItemLiveTest` reads the event without failing at the read (the wait must outlast the buffered pings) and asserts it with its THEN checks.
- [x] 1.8 `LiveEventListenerShutdownTest.announceAll` also announces `LessonContentChanged` (R6-S11; green already, the stub does nothing, so it is proven able to fail in 4.1). Verify it passes.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend: ping and 4 hours

- [x] 3.1 The hub's tick sends `ping` (D1). Verify R18, R4-S3, R6-S3 and the presence tick tests pass.
- [x] 3.2 `teachdash.live.max-duration=4h` in `application.properties`. Verify R2-S4, R2-S6 and R6-S6 pass.
- [x] 3.3 `docs/deployment.md`: `ping` in place of `:keepalive`, streams of up to 4 h 20 s. Verify by reading the section.

## 4. Backend: content-changed

- [x] 4.1 Listener and hub: the lookup, `contentChanged` with the per-stream flag (D2, D4). Verify R19-S10 and R6-S11 pass. Prove with breaks, each restored: R19-S10 fails with the flag cleared after the write, and fails with no coalescing (every call queues); R6-S11 fails when `lessonContentChanged` hands its task to the scheduler directly instead of through `dispatch`, so the stopped scheduler throws.
- [x] 4.2 `lessonContentDeleted` in one task, state then content, with the state step extracted (D5). Verify R19-S9, R7 and the draft drop tests pass.
- [x] 4.3 Publish from every writer of D3. Verify R19-S1 to S8 and S11, R13-S14 (both tests), R7-S12, R7-S15 and items/R11-S5 (`MoveItemLiveTest`, changed in 1.7) pass, and `ItemAttemptsAnswersTest` still passes unchanged. Prove R19-S11 by a break: it fails when the lookup drops the maximum-duration cutoff.
- [x] 4.4 #1295 is on `main` and merged into the branch. By the revised B3 this PR adds no publish for hide and show of a part and no scenario; they go to part 2 with the attempt-limit writes. A hide already sends `content-changed` through `LessonContentDeleted` (D3). Verify the PR description says so.
- [x] 4.5 `scripts/full-build` is green, scenario coverage included. The one local run was red for two reasons: a `ping` in the hub test helper (fixed) and a timeout of `LessonPage.test.tsx`, a file this PR does not touch. The proof is the green `ci-ok` on 2f06bb8c5.

## Workflow follow-up

- The PR is opened with `scripts/flow/pr-draft ... --part` ("Part of #1242"). Part 2: attempt-limit writes send `content-changed` (`items` R12 MODIFIED), and show of a part sends it too, with hide and show in R19.
- Code review gate.
- At archive, in the same PR: re-diff every MODIFIED requirement against `main`; edit by hand the Purpose line of `openspec/specs/live-lesson/spec.md` ("12 h" to "4 h") and two scenario titles (D9): live-lesson/R4-S3 to "A ping event follows each heartbeat", items/R13-S14 to "A hint is not part of an answer, sends content-changed and adds no translatable words".
- Mark the PR ready for the final code owner review.
