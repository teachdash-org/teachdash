# Design

## Context

See proposal.md "Why". All code is in `backend/src/main/java/com/teachdash/live/domain/`; "hub" is `InProcessLiveEventHub`. No Flyway migration, no new dependency, no frontend change. Logs keep to ids and reasons (constitution section 5); every event still goes only to the streams of its own session (section 8).

## Goals / Non-Goals

**Goals:** the two races are closed; the overflow is specified and proven by tests.

**Non-Goals:** no change to what an overflowing stream does, no new seam for tests, no change to an event, a payload or an endpoint.

## Decisions

### 1. Queue overflow: keep what the code does (D6)

**Present behaviour.** `submit` in the hub, when a stream already has `MAX_QUEUED_PER_STREAM` (64) tasks queued, logs a warning with the session id, clears the queue (the triggering task is not queued), releases the stream with `QUEUE_OVERFLOW` and calls `close` on a new virtual thread. `release` runs once (compare-and-set): the user's presence goes to the grace period with no event, the slot is freed at once and the stream leaves `streams`. A reconnect inside the grace period is silent to others.

**No production change.** The publisher never blocks (R20-S3 proves it): `submit` takes only short locks, and the stream's write lock is taken only by the stream's own tasks and the close thread. The client's `EventSource` reconnects by itself, gets a fresh `state` and re-reads. A production change is made only if the deterministic test shows one is needed.

**What R20 does not promise.**
- When the client sees the end. A write that is blocked holds the emitter's write lock, so `complete()` waits for it: the slot and the stream list are freed at once, the end of the response comes when that write ends or fails.
- That nothing follows the gap. A publisher holding an old stream list can queue a task after the queue was cleared, and `write` does not check `released`, so a late event may reach the client before the end of the response, or fail and be caught. It is harmless: the client reads again on the next `state`.
- An exact limit. The check and the add are not atomic, so concurrent publishers can leave more than 64 tasks queued, by at most their number. A later event then finds 64 or more and closes the stream. Two overflows of one stream give two `close` calls, which is harmless.

**Rejected.**
- Coalescing by type, student and item (about 40-60 lines): the events of a restart are for distinct items, so the close would still be needed behind it.
- A larger limit: it only moves the threshold, and a stalled client holds more.
- A `released` check in `submit` (2-4 lines): needed only to promise "nothing after the gap".

**What the client loses and recovers.** For the closed stream, R20 takes precedence over every promise of `live-lesson` that an event is sent to or received by a stream; the requirements it names are examples, not the full set (D13). What those events carried comes back in the fresh `state` or by the page's re-read, with these exceptions: a student's announcement (D7, as D14 corrects it) and `draft-changed`, `unfinished-changed` and `content-changed`.

| Event | Page today | After the reconnect |
|---|---|---|
| `state`, `state-changed` | follows | fresh `state` |
| `presence-changed` | marks, teacher line | `state.presence` |
| `participant-added`, `participant-removed` | no handler | `state.presence.participants`; an added student's name needs a session read, with or without an overflow |
| `answer-saved` | teacher reads that student | every listed student is read again |
| `answer-updated` | student reads again, then announces | read again on `state`; the announcement can be lost (below) |
| `draft-changed`, `unfinished-changed`, `content-changed` | no handler | not in `state` |
| `ended` | ends the page | a new open is 404, the page reads the session and ends |
| `ping` | not listened to | nothing to recover |

A failed re-read of the student page is silent until the next event or focus (`web-live-lesson` R6-S10), with or without an overflow.

**D7, as D14 corrects it (Engineer must look).** After such a reconnect a student may see a reviewed or removed answer update without its announcement. `web-live-lesson` R6-S13 allows the silent update for a review only. The lost "answer removed" announcement is not covered by a web scenario; it is accepted for this change: the gap exists on main today, the data on the page is right after the re-read, only the announcement is lost, and it needs both an overflow and a reset in the gap. The engineer may want an issue for it; none is filed.

**Observation, no change and no issue filed.** `state` does not carry `draft-changed`, `unfinished-changed` or `content-changed`, so the pages that will use them (issues #590, #1223 and the like) must re-read when the stream is restored.

**Not verified.** Tomcat's timeout of a blocked write, and how the production proxy handles the end of the stream. How often an overflow happens was not measured.

### 2. Race (2): registration and the stop flag under one lock (D8)

**Interleaving.** `open()` counts the presence in generation 0 (`connectPresence`). Before `streams.compute`, another thread runs `stop()` (it iterates `streams` without this stream, then clears the presence) and `start()`. `open()` registers the stream. A publish or tick of generation 1 drains it and the queued `sendFirstState` writes `teacherConnected: false`. Only then does `open()` see that its generation is stopped and close the stream.

**Why a check before the registration is not enough.** A check before `streams.compute`, or inside its lambda, does not close the race: `stop()` iterates `streams.values()` without the bin lock, so it can miss a new key that is not yet visible, or a `list.add` made after its snapshot, although the check had already read `stopped` false. After `start()` the same race remains.

**Fix.**
- In `open()`, under `presenceLock`, register only if `opened.generation.stopped` is false.
- In `stop()`, the compare-and-set of `stopped` moves under `presenceLock`. The loop that closes the streams stays outside the lock.
- A stream that was not registered is closed with `close(opened, HUB_STOPPED)` and its emitter returned. The check of `stopped` after the registration goes; the check of `released` stays.

Registration is then either before the flag is set, and the loop of `stop()` sees the stream and completes it before `presence.clear()`, or it never happens.

**Lock order.** `presenceLock`, then the bin of `streams`. This order already exists (`connectPresence`, then `announce`, `publish`, `submit`, `release`, `removeEntry`), and no lambda on `streams` takes `presenceLock`, so no new deadlock.

**Released once.** The slot (`released` compare-and-set, then `unreserve`); the presence (the `presenceCounted` flag: an older generation takes nothing back, and in the same generation `stop()` already cleared it); the emitter is completed once. A stream counted while the hub is already stopped is not counted and now never registered.

**What the caller sees.** 200 `text/event-stream` with `no-store`, an empty body that ends at once, as today. Completing the emitter before Spring initializes it completes the response then and registers no callbacks, so the release stays explicit.

**Departure from the issue.** The issue's preferred fix is to close before registration "(check before `streams.compute`)". The substance is kept, the literal mechanism is not, for the reason above. The issue also says a test needs a new seam between the registration and the check; the existing hooks `afterPresenceCounted` and `afterRegistration` are enough.

**Rejected.** Returning from `sendFirstState` when the generation is stopped (about 4 lines): it leaves the stream registered, against D3, and a test of it depends on timing.

### 3. Race (1): ask whether the old session still runs (D9)

**Interleaving.** An earlier draft is held and was announced. A `PUT` passes the first checks and replaces it. The removal of the student commits. `stillValid` is false, `store.drop` removes the draft, and `send` announces nothing. The next sweep finds no draft, so the teacher keeps a stale one. A removal is a cascade of the database with no event of its own, so only `send` can announce here.

**Fix.** In `LiveDraftService.send`, the condition `sessionValid` of the announcement becomes `sessionValid || running(session.id())`, last in the `&&` chain so that the query runs only when a held draft was dropped. `running` is `sessionRows.findById(id)` present, `endedAt` null and `startedAt` plus `teachdash.live.max-duration` after the clock's now. A deleted, ended or expired session stays silent. The student gets the same 404.

**Why not `isParticipant`.** `stillValid` false on a running session means the student was removed, even if added again since. With `isParticipant`, an add before the query would leave nobody announcing: the add's listener (R16) finds the draft already gone.

**Meets R16 and R17.** Each announcer (the tick sweep, the add listener, `send`) announces only what it removed itself from the synchronized store, so one draft gives one `draft-changed`. A sweep before the put announces the old draft, and the new put then has no held draft to announce. A removal and add between the two checks leaves the session valid: the add listener drops the new draft and announces it.

**Harmless late event.** The session may end after the query. The result is at most one ids-only `draft-changed` near `ended`; a write on a completed stream is caught, and a read of the drafts after the end is 404.

## Testing

- **R20 (green in pass 1, D12).** A hub on its own mocked database, as `hubWithStateRead` of `InProcessLiveEventHubStateTest`, whose heartbeat of 1 h leaves only the tick that runs at start. Wait for `presenceChecksCompleted()` to reach 1 before opening a stream, so that this tick does not queue a task on it.
  - All streams of one session read their first state under one monitor. So the stream that receives is opened first and has its `state` before the hook is armed; the hook then holds the read of the next stream only.
  - `open()` returns before the stream's thread takes the first task. Await an "entered" latch in the hook before counting 64, otherwise the first-state task still counts as waiting and the stream closes one event early.
  - Publish numbered events one at a time and await each on the receiving stream, so that stream can never overflow itself.
  - The hook's wait is bounded and longer than the whole publishing loop. THEN is checked while the hook is still held: assert that the held read has not returned.
  - S2 releases the hook, sets the stored state the new stream must carry, then opens the new stream. `hubWithStateRead` returns a fixed empty state today, so it is changed to return the test's `stored` value, which is empty by default.
  - S3 holds a write, because a held read takes no write lock of the emitter. It uses `hubWithStateRead` with a hook that does nothing and the existing filter `holdingContentWrite`, as the R19-S10 test does. Open one stream, call `contentChanged` and await the "writing" latch before counting 64: the first state is then written and nothing waits. Publish 64 events; the stream is still open.
  - S3 publishes the 65th event on another thread and awaits it with a bound shorter than the filter's hold (`BOUND`, after which the write goes on by itself). THEN, with the write still held: the publish has returned and the count of open streams is 0. Then release the write and await the end of the response. With the break "close on the publisher thread" the publish waits for the held write, so the test fails at its THEN and does not hang. No seam in production code.
- **Race (2), red.** `afterPresenceCounted` resets itself and runs `stop()` then `start()`. `afterRegistration` publishes an event and awaits the participants latch of `hubWithParticipantLatch` with a short bound, with no assertion inside the hook. THEN: the latch was never counted and the stream got neither `state` nor the event. Today it fails there. The hook may run on the registered path only or on both; either passes.
- **Race (1).** In `LiveDraftServiceRaceTest`, the `LiveSessionRepository` mock is kept in a field. A removal with a running session row announces the drop once (red today). An ended row and an expired row announce nothing (green today, each with a named break). The existing silent tests pass unchanged, because the mock's empty answer means a deleted session.

## Risks / Trade-offs

- [The held-write case of R20-S3 cannot be built with the existing hooks and would need a new test seam in production code] → the implementer reports it and invents none (D15).
- [A client that is slow on every burst reconnects each time, and only the warning log shows it] → accepted; one burst does not loop, because events published before the new registration are not queued.
- [A fix of race (1) with `isParticipant` passes the simple test] → decision 3 forbids it.
- [A fix of race (2) inside the `compute` lambda passes the hook test and stays racy] → decision 2 requires the lock; no test can tell the two apart, so the reviews check it.
- [`stop()` and `start()` are assumed not to run at the same time as each other (Spring lifecycle)] → inferred, not changed here.
