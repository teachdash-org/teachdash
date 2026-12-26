# Tasks

Backend only. Scenario IDs below are short for `live-lesson/R<n>-S<n>`; see design.md "Decisions" and "Testing".

## 1. Failing tests

- [x] 1.1 Stubs only, each marked `STUB`: the `POST /api/teacher/live-sessions/{id}/participants` endpoint returns 501; `LiveEventHub.participantsAdded(sessionId, studentIds)` exists and does nothing (for the R17-S5 hub test). Verify: the backend compiles; the stubs are listed in `.agents/reports/live-participants/stubs.md`.
- [x] 1.2 API tests R16-S1 to R16-S13, one per scenario: S1 to S12 in a new class on `LiveEventApiTest` (test-profile heartbeat, `assertOpenAndQuiet`), S13 in a class with a 1 h heartbeat and a `readFor` quiet window; race tests with `HeldRace` and `HeldLock`; setup creates data directly or through existing endpoints. Verify: each fails at its THEN step.
- [x] 1.3 Tests R17-S1 to R17-S6: S1, S2 and S6 in a new API class (test-profile heartbeat, `assertOpenAndQuiet`), S3 and S4 in the 1 h heartbeat class (`hub.tickNow()`, `readFor` quiet window), S5 as a mocked-repository hub test. Verify: each fails at its THEN step.
- [x] 1.4 Change the approved test R6-S5 in `LiveEventClosingApiTest` (D8): the teacher stream gets exactly one `participant-removed` with the id of "Борис" and no other event but `ping`; the other assertions stay. Verify: it fails at the new assertion; a fresh `reviewer` checks the diff against the scenario; the PR marks it "Engineer must look".

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR (includes the R6-S5 change). HARD STOP.

## 3. Add participants (backend)

- [x] 3.1 Add call: request and event records, `addParticipants` in `LiveSessionService` in the order of design.md, the `studentIds` checks extracted from `validate`, the controller method in place of the stub. Verify: R16-S4 to R16-S7, R16-S11 and R16-S12 pass, and the start tests (R1) still pass.
- [x] 3.2 `participant-added`: the listener method, `participantsAdded` in the hub for teacher streams, the drop of the added students' drafts with `draft-changed`. Verify: R16-S1 to R16-S3, R16-S8 to R16-S10 and R16-S13 pass.
- [x] 3.3 Slice review.

## 4. participant-removed (backend)

- [x] 4.1 Known set per teacher stream (first `state`, `participant-added`), the participant read at the top of `check` when the set is not empty, `participant-removed` in the `Keep` branch. Verify: R17-S1 to R17-S6 and R6-S5 pass, and the existing hub tests (`InProcessLiveEventHub*Test`), `LiveEventClosing*ApiTest`, `LivePresence*ApiTest` and `LiveDraft*ApiTest` still pass.
- [x] 4.2 Slice review.
- [ ] 4.3 Hub tests of the read order on the tick (D17), added after the code review. Verify: both pass; each fails when the participant read moves below the session read, and the deactivation one also when it moves below the user read; the tests gate is requested again.

## 5. Verification

- [x] 5.1 `scripts/full-build` is green, once, before the first code gate request. No e2e run. Verify: its output, with the scenario coverage check.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
- The page part is issue #1247, out of this change.
