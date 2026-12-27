# Proposal

## Clarifications

Nothing was asked of the engineer directly: the run is unattended, and gates and questions are delegated to the main agent. D1 to D10, D13 to D15 and D17 are decided by the main agent on the engineer's delegation. D11, D12 and D16 are decided by the orchestrator under that delegation. D6 to D10 were taken after the research and close D1 to D4 where they say so. D13 was taken after the first artifacts, D14 and D15 after the first spec review, D17 after the code gate review.

- D1 (decided by the main agent on the engineer's delegation). One PR with `Closes #1056` if all fits the size limit; else PR A = (1) + (2) with `--part`, PR B = (3) with `Closes #1056`.
- D2 (decided by the main agent on the engineer's delegation). Engineer must look. Overflow: the option that loses no information for the client and is easiest to undo. Leaning: close that one stream, the client reconnects and gets a fresh `state`; no larger limit, no event-specific coalescing; never block the publisher. If reconnect-and-resync loses something: `QUESTION` with options.
- D3 (decided by the main agent on the engineer's delegation). Race (2): close before registration, as the issue says; the test seam is test-only (package-private), no production behaviour.
- D4 (decided by the main agent on the engineer's delegation). Race (1): the second check tells a removal from an end or expiry and announces the drop on a removal when a held draft was replaced. Check how it meets R16 (add drops held drafts of a re-added student) and R17 (removals detected on the tick).
- D5 (decided by the main agent on the engineer's delegation). Requirements: MODIFIED R14 or R6 only if a scenario is added; a new requirement for the overflow only if none covers it (R19 is the last on main, so the next free one is R20).
- D6 (decided by the main agent on the engineer's delegation; closes D2). Engineer must look. Overflow: keep the present behaviour and specify it as ADDED `live-lesson` R20 with two scenarios (overflow, reconnect). The queue is cleared, that one stream is closed with `QUEUE_OVERFLOW`, the publisher never blocks, a reconnect gets a fresh `state`. R20 states that, for the overflowing stream only, it overrides the delivery promises listed in the research (R4 "`ended` then close", R14 drop "at once", R17 "once per removal", R19 "one follows the last change", each "SHALL get" in R5, R11, R12, R15 and R16). No production change, unless the deterministic test shows one is needed. R20 does not promise "no event after the gap": a late event before the close is harmless and the promise would cost production code for nothing. Rejected: a larger limit (moves the threshold), coalescing (restart events are for distinct items). The test blocks the first state read and publishes 65 events; no new seam.
- D7 (decided by the main agent on the engineer's delegation). Engineer must look. A student may see a reviewed or removed answer update without its announcement after such a reconnect. Accepted; the reason is corrected by D14: `web-live-lesson` R6-S13 allows the silent update for a review only. Said in R20's design note.
- D8 (decided by the main agent on the engineer's delegation; closes D3). Engineer must look. Race (2): `open()` registers under `presenceLock` only if the generation is not stopped; `stop()` sets `stopped` under the same lock; the check after the registration goes. This keeps the issue's decision "close before registration, not a reworded design" in substance and departs from its literal mechanism "(check before `streams.compute`)", because that check alone does not close the race: `stop()` iterates `streams` without the bin lock. Test with the existing hooks `afterPresenceCounted` and `afterRegistration`; no new seam.
- D9 (decided by the main agent on the engineer's delegation; closes D4). Race (1): when a held draft was dropped, announce if the session is still valid for the student or the old session is still running (`sessionRows.findById`: present, not ended, not past the maximum duration). Deleted, ended and expired sessions stay silent; the student still gets 404. Not classified with `isParticipant` (a remove and re-add would lose the event).
- D10 (decided by the main agent on the engineer's delegation). One PR with `Closes #1056` (about 30-40 production lines, one ADDED requirement). No migration, no frontend change.
- D11 (decided by the orchestrator under the engineer's delegation). No `live-lesson/R14-S14` and no `live-lesson/R6-S12`; R14 and R6 are not modified. `scripts/check-scenario-coverage.sh` only looks for scenarios without a test, never for tests without a scenario, and the neighbouring tests carry no scenario id: `LiveDraftServiceRaceTest` uses "R14: ..." and "D25: ...", `InProcessLiveEventHubStateTest` uses "[live-lesson/hub] ...". The new race tests follow those forms.
- D12 (decided by the orchestrator under the engineer's delegation). The two R20 tests specify present behaviour, so they are green in pass 1. As earlier changes did (for example `import-suggested-answers`), each is named as green in pass 1 with the break that makes it fail. The race tests for (1) and (2) are the red ones.
- D13 (decided by the main agent on the engineer's delegation). Engineer must look, with D6. R20's override does not depend on a complete list. For the overflowing stream R20 takes precedence over every promise of this capability that an event is sent to or received by a stream; the requirements named are examples, not the full set, and R7 (`state-changed`) and R10 (`presence-changed`) join the examples. What those events carried comes back in the fresh `state` or by the page's re-read, with the exceptions of the event table (a student's announcement, D7 as D14 corrects it; `draft-changed`, `unfinished-changed` and `content-changed`).
- D14 (decided by the main agent on the engineer's delegation; corrects D7). Engineer must look. `web-live-lesson` R6-S13 allows the silent update for a review only, not for a reset. The lost "answer removed" announcement after an overflow reconnect is not covered by a web scenario; it is accepted for this change all the same: the gap exists on main today, the data on the page is right after the re-read, only the announcement is lost, and it needs both an overflow and a reset in the gap. The engineer may want an issue for it; none is filed.
- D15 (decided by the main agent on the engineer's delegation). The findings F1 to F4 of the first spec review are all fixed as each fix says, together with D13. If the held-write case of F1 needs a new test seam in production code, that is a risk the implementer reports, not a seam to invent.
- D16 (decided by the orchestrator under the engineer's delegation). The held-write case is a new scenario `live-lesson/R20-S3`, not a longer S1: one test then proves one claim. It is green in pass 1 (D12), with the break "close on the publisher thread".
- D17 (decided by the main agent on the engineer's delegation, after the code gate review). Its two low findings are fixed in this PR as each says. F1: since the race (2) fix, the test of D36 of live-presence no longer reaches the `released` guard of `sendFirstState`; one test is added that reaches it from `afterRegistration`, and the approved test stays unchanged. F2: the first sentence of R20 says "queued for" in place of "published to", because the hub skips some events before the queue (a `state-changed` before the first `state` is read, a second waiting `content-changed`, a `ping` while one is pending) and those close nothing. No behaviour, scenario or R20 test changes.

### Research

Two angles, run on the engineer's delegation.

1. The stream queue overflow. Conclusion: closing the stream and reconnecting loses nothing the pages show today, once their re-reads succeed, except a student's one-off "reviewed" or "answer removed" announcement (D7); keep the behaviour, specify and test it; no production change.
2. The two races against the hub as it is now. Conclusion: both still exist; (1) needs a "is the old session still running" question when a held draft is dropped; (2) needs the registration and the stop flag under one lock, a check before the registration alone is not enough; no migration.

## Why

Two small races of the live lesson backend can leave a teacher with a stale draft, or give a stream of a stopped hub a wrong first `state` (issue #1056). The same issue, after the merge of #793 into it, asks what a stream does when its queue of 64 events is full: the code already decides it, but no requirement and no test says so.

## What Changes

- A draft `PUT` that drops a held draft because its student was just removed from the running session announces the drop with `draft-changed`, as `live-lesson` R14 already requires. An end or expiry stays silent.
- A stream whose hub generation is already stopped is closed without ever being registered, so no other thread can write to it.
- The overflow of a stream queue is specified and tested. The wanted behaviour is already in the code; this change adds the requirement and the tests, and no production code for it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `live-lesson`: one ADDED requirement, R20 (a stream that falls too far behind is closed). No requirement is MODIFIED: the two race fixes are covered by R14 and by R6 as they are.

## Impact

- Backend only: `live/domain/LiveDraftService`, `live/domain/InProcessLiveEventHub` and their tests.
- No migration, no API path or payload change, no frontend change, no new dependency.
- Closes #1056.

## Out of scope

- The named heartbeat event of the issue's comment (issue #1242).
- A larger queue limit, coalescing of events, or any other change to what an overflowing stream does.
- Re-reading after a reconnect in pages that do not yet show drafts, unfinished answers or content changes.

The issue's line "Out of scope: the stream queue overflow (#793)" was written before #793 was merged into it; the overflow is in this change.
