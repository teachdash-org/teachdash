# Design: live-events-followups

## Context

`InProcessLiveEventHub` keeps one queue of at most 64 tasks per stream; a queue runs its tasks one at
a time. The first `state` is queued before the stream is registered. Services publish application
events inside the transaction and `LiveEventListener` receives them `AFTER_COMMIT`. See proposal.md
for the motivation.

## Goals / Non-Goals

**Goals:** `ping`, `content-changed` and the 4 h maximum of the specs.

**Non-Goals:** frontend changes, attempt-limit writes (part 2), replay of missed events.

## Decisions

### D1 `ping`

`tick(stream)` writes `SseEmitter.event().name("ping").data(Map.of(), APPLICATION_JSON)` where it
writes the comment now, before the access check. It goes through the stream's queue, so it cannot
precede the first `state`. No `id:` is set.

### D2 `content-changed`: publish and receive

A new `common/LessonContentChanged(lessonId)` is published inside the transaction.
`LiveEventListener` receives it `AFTER_COMMIT` and calls `LiveEventHub.lessonContentChanged(lessonId)`,
so a refused or rolled-back write sends nothing. The hub dispatches one task: it looks up the active
sessions of the lesson with the existing `findActiveSessionIdsForLesson` (not ended, started after
now minus the maximum) and calls a package-private, synchronous `contentChanged(sessionId)`. That
queues the event on every stream of the session, teacher and student. No session gives no event, and
only the lesson's own teacher can have a session on it. A lookup failure is logged with the lesson id
and the exception class, as for the other events.

`LessonContentDeleted` keeps its meaning (a delete, a move to another part, a hide) and now also
implies a content change: its writers publish no second event for that lesson.

### D3 Writers

| Method | Event | Lesson id |
|---|---|---|
| `LessonService.rename` (gets an `ApplicationEventPublisher`) | Changed | `lessonId` |
| `PartService.create`, `rename`, `move` | Changed | `lessonId` |
| `PartService.delete` | Deleted (as now) | `lessonId` |
| `ItemService.create`, `move`, `edit`, `setHint` | Changed | `lessonId` |
| `ItemService.delete` | Deleted (as now) | `lessonId` |
| `ItemService.setTeacherOnly`, hide | Deleted (as now) | `lessonId` |
| `ItemService.setTeacherOnly`, clear | Changed | `lessonId` |
| `ItemService.moveToPart` | Deleted (as now) | source |
| `ItemService.moveToPart`, another lesson | also Changed | target |

The import draft save (`PageSaver`) calls `parts.createHidden` and `items.create`, so it needs no publish of
its own. `ItemService.setMaxAttempts` publishes nothing until part 2. `PartService.hide` (#1295)
publishes `LessonContentDeleted` on `main`, so by D2 it already sends `content-changed` too; `show` and
`showAll` publish nothing until part 2, which also adds hide and show to R19. Lesson create, move, delete and
copy, share copy and course rename publish nothing.

### D4 Coalescing

Each stream has an `AtomicBoolean` "content pending". `contentChanged` sets it from false to true and
only then queues a task; when it is already true it does nothing. The task sets the flag to false
**before** it writes.

The last change is never lost: a signal is skipped only when the flag is true, so the queued task has
not yet cleared it, so its write comes after this signal, which comes after this commit. The client's
refetch therefore sees the change. At most one `content-changed` is queued per stream, so one import
page (up to 51 publishes) cannot fill a queue. A fast stream may still get several events.

Rejected: no coalescing (a slow stream can overflow); a throttle window as for drafts (delay, more
state, a drain).

### D5 State before content

Two separate dispatches on the 4-thread scheduler give no order. So `lessonContentDeleted` does all in
one task: for each session the state step, then `contentChanged`, then the dropped drafts as now. The
state step is today's body of `stateChanged`, extracted into a method that `stateChanged` dispatches
and this task calls inline (today `lessonContentDeleted` calls `stateChanged`, which dispatches again).

One case keeps the order reversed: if a `content-changed` of an earlier write is still queued on a
stream, `state-changed` is queued behind it and the new signal is skipped. The client then refetches
after the delete anyway (D4). So R19 states the order only for when no `content-changed` is queued,
and R19-S9 starts with empty queues.

### D6 A stream that opens after the send

It misses the event; nothing is replayed. Every new stream starts with `state`, and the page (#1223)
refetches the lesson on `state`.

### D7 4 hours

Only `teachdash.live.max-duration` in `application.properties` changes. No constraint and no other
override holds 12 h. A `TEACHDASH_LIVE_MAX_DURATION` on the server would override it.

### D8 Test support

- `SseStream` maps an event named `ping` with data exactly `{}` to the heartbeat item it now makes of
  a comment (`Comment`, `awaitComments` and `readThroughComments` keep their names; the javadoc says
  heartbeat). `ping` with any other data stays an event. R18 and R4-S3 assert `rawLines()`.
- `content-changed` is not hidden.
- R19-S10 runs in the hub unit harness (`InProcessLiveEventHubStateTest`). The mocked `findState` holds
  the stream's first state on a latch, and a filter of this `MockMvc` wraps the response so that the
  write of a `content-changed` blocks on a second latch (the stalled emitter). The test calls
  `contentChanged` directly twenty times, releases the first latch, waits until the write is blocked,
  calls it once more, releases the second latch, publishes a `marker` event and counts every
  `content-changed` up to the marker: exactly two. No sleeps. Both latches are released in `finally`.
- R19-S5 reads each stream until the draft run is finished and a heartbeat passed with no further
  `content-changed`, and reads the lesson only then. The read is the teacher's: an imported part
  starts hidden (#1295).
- R19-S11 has a class of its own, `live/api/LiveContentChangedExpiredApiTest`, with
  `teachdash.live.heartbeat=1h`, so no tick closes the expired streams; absence is read over a fixed
  quiet window, after the rename at T plus 3 h 59 min has shown that events arrive.
- A rename after the session ended is in no scenario: ending closes the streams (R6), so nothing can
  be observed.

Existing test files that change:

| File | Why | Changed THEN |
|---|---|---|
| `live/support/SseStream` | `ping` mapping | - |
| `live/api/LiveEventStreamApiTest` | R4-S3 raw lines | yes |
| `live/api/LiveEventClosingApiTest` | helper compares `:keepalive` (R6-S3) | yes |
| `live/domain/InProcessLiveEventHubPresenceTickTest` | counts `:keepalive` lines, now `event:ping` | no |
| `live/api/LiveSessionTeacherReadApiTest` | R2-S4, R2-S6: 4 h | yes |
| `live/api/LiveEventClosingOtherApiTest` | R6-S6: 4 h | yes |
| `items/api/ItemHintAnswersTest` | R13-S14 | yes |
| `items/api/MoveItemLiveTest` | items/R11-S5: the `content-changed` of the first move is queued behind pings already buffered, so it is read explicitly before the test reads on | no |
| `live/api/TeacherOnlyLiveStateApiTest` | R7-S15 is quiet after a hide or clear; now expects `content-changed` | no |
| `live/api/LiveStateApiTest` | R7-S12 allows no event at all; now only `content-changed` | no |
| `live/domain/LiveEventListenerShutdownTest` | R6-S11 announces the content change too | yes (WHEN) |
| `live/domain/InProcessLiveEventHubStateTest`, `InProcessLiveEventHubReconnectStateTest` | their `events` helper skips `ping` with data `{}`, as it skipped the comment | no |
| `live/api/HiddenPartLiveStateApiTest` (from #1295) | R7-S18 allows no event at all after a hide; now exactly one `content-changed`, after the `state-changed` when the followed part is hidden; after a show still no event | no |

The draft tests filter by name or by heartbeat and need no edit. `items/api/ItemHintTest` holds the
second test of R13-S14 (the `on review` and `completed` items); it has no live session and no stream,
so it needs no edit.
`items/api/ItemAttemptsAnswersTest` is not touched.

### D9 Two scenario titles keep their old words until the archive

`openspec validate` matches the scenarios of a MODIFIED block by title and refuses a renamed one. So
live-lesson/R4-S3 ("A keepalive comment follows each heartbeat") and items/R13-S14 ("... sends no live
event ...") keep their titles in the deltas, while their steps say the new behaviour. The titles are
edited by hand in the main specs at archive; the tests' display names take the new titles at once.

## Risks / Trade-offs

- [Another change MODIFIES the same requirement first] → re-diff every MODIFIED requirement against
  `main` before the archive.
- [One extra select per content write, up to 51 for an import page] → the query is small: unended
  sessions are few (one per teacher).
- [An attempts write gives an open page no `content-changed`] → accepted until part 2 (B2).
- [Showing a part gives an open page no `content-changed`] → accepted until part 2 (B3).
- [A session older than 4 h at deploy] → it counts as ended at once: reads show `endedAt` = start +
  4 h, a reconnecting stream gets 404 (no `ended`, the restart closed the old stream).

## Migration Plan

No Flyway migration. Deploy as usual; the restart closes all streams and clients reconnect. Rollback:
deploy the previous image. Events are not stored. A session older than 4 h and younger than 12 h whose
`ended_at` was not yet stored counts as active again after the rollback; a stored end stays.
