# Tasks

Backend only. No migration and no stubs: every test compiles against the present code. A slice runs only the tests it wrote or changed, plus those named here. No existing test changes its assertions. See design.md "Decisions" and "Testing".

## 1. Failing tests

- [ ] 1.1 Tests `[live-lesson/R20-S1]` and `[live-lesson/R20-S2]`, in `InProcessLiveEventHubStateTest` or a new test class beside it, as design.md "Testing" says (in the existing class, `hubWithStateRead` returns the `stored` value). Verify: both are green in pass 1, as they specify present behaviour. Named breaks, made and restored in pass 2: S1, remove the overflow branch of `submit`; S2, write `null` in place of `partId` and `itemId` in the first `state` event.
- [ ] 1.2 Race (2) test in `InProcessLiveEventHubStateTest`, named `[live-lesson/hub] ...`, with the hooks `afterPresenceCounted` and `afterRegistration` and `hubWithParticipantLatch`. Verify: it fails at its THEN step (today the first state of the stream is read).
- [ ] 1.3 Race (1) tests in `LiveDraftServiceRaceTest`, named `R14: ...`; the setup keeps the `LiveSessionRepository` mock in a field. A removal on a running session announces the drop once. The class comment, which says a drop is announced only while the session is still the student's, is updated here, before the test review. Verify: it fails at its THEN step.
- [ ] 1.4 Race (1) tests in the same file: an ended session row and an expired session row announce nothing. Verify: both are green in pass 1. Named breaks, made and restored in pass 2: drop the `endedAt` condition of the running check (the ended test fails); drop its maximum-duration condition (the expired test fails).

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP.

## 3. Race fixes (backend)

- [ ] 3.1 Race (2) in `InProcessLiveEventHub`: register in `open()` under `presenceLock` only when the generation is not stopped, set `stopped` in `stop()` under the same lock, close an unregistered stream with `HUB_STOPPED`, remove the `stopped` check after the registration. Verify: the test of 1.2 passes.
- [ ] 3.2 Race (1) in `LiveDraftService.send`: announce the dropped held draft also when the old session is still running (design.md decision 3); update the comment there to match. Verify: the test of 1.3 passes and those of 1.4 stay green.
- [ ] 3.3 Run `InProcessLiveEventHubStateTest`, `InProcessLiveEventHubParticipantTest`, `LiveDraftServiceRaceTest` and any new class of 1.1; make and restore the named breaks of 1.1 and 1.4. Verify: all pass; the report names each break and its failure.
- [ ] 3.4 Slice review.

## 4. Verification

- [ ] 4.1 `scripts/full-build`, started by the main agent, is green once before the first code gate request. No e2e run. Verify: its output, with the scenario coverage check.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
