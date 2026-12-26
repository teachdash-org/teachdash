# Design

## Context

Backend only; see proposal.md for the problem and the delta for the behaviour. The names below are those of `main` after PR #1301. `LiveSessionService.start` already locks the teacher row, checks ownership and locks the access rows. `InProcessLiveEventHub` runs every write of a stream on that stream's serial queue, and its tick (`tick(Stream)`) writes `ping`, then `check` returns `Keep`, `Ended` or `Close`. Removal of a participant happens through many paths, some only by database cascade.

## Goals / Non-Goals

**Goals:** add participants to a running session; tell teacher streams of added and removed students without a hook in any removal path.

**Non-Goals:** see "Out of scope" in proposal.md. No change to the start, the student streams, presence or R14.

## Decisions

### The add call

`POST .../{id}/participants` in `LiveSessionController`, `addParticipants` in `LiveSessionService`, in one transaction, in this order:

1. `users.findActiveByIdForUpdate` (teacher row, 401).
2. `lockByIdAndTeacher` (session row, 404; a malformed id is a 404).
3. `requireRunning` on the locked row (409 `LIVE_SESSION_ENDED`).
4. Body: none or `null` is `REQUIRED` at `studentIds`; a non-object is `ApiException.malformed()`; an object is converted with the application's JSON mapper to a record `{List<String> studentIds}`, errors mapped by `ApiException.fromJackson`; then the `studentIds` checks of `validate`, extracted so the start and the add share them (required, nulls and duplicates, the cap of one body).
5. Parse the ids (404), `ownsCourseLessonAndStudents` with the session's course and lesson (404).
6. `lockOpenAccess` for all requested ids (409 `LESSON_NOT_OPEN`).
7. New ids = requested minus `findParticipantIds`; current plus new over `max-participants` is `TOO_LONG`.
8. `insertParticipants` with the new ids; publish `LiveParticipantsAdded(sessionId, newIds)` when there is at least one; return the session as the start does.

The controller takes `@RequestBody(required = false) JsonNode`, as the state `PUT` does: a typed body would answer 400 before the 404 and 409 checks. The JSON mapper stays in the controller: it passes the conversion to the service as a function, which step 4 calls, because the approved `LiveSessionServiceStateTest` fixes the service's constructor. A top-level non-object is checked by hand because the conversion of one has no field path. The log line holds the session id and the count only.

No migration (the table has the key and the cascade) and no new dependency. The add writes nothing to `live_sessions`, so it cannot move the session's time limit.

### Locks: no deadlock, no 500

The add holds the teacher row, then the session row, then the access rows `FOR SHARE` in student order. It waits for no lesson, part or item row, and a participant row references only the session and the access row, both held.

- Every removal path (close lesson, unassign, remove student, lesson or course delete, deactivation) takes or updates the teacher row first, so it serialises with the add. An access row cannot vanish between the lock and the insert: no foreign key violation.
- Parallel adds queue on the teacher row, so "already in" and the count are exact and the primary key cannot collide.
- `end` and the follow-state write take no teacher lock but take the session row; the add takes no row that either of them holds before it. An end that commits first makes the locked read see `ended_at` (409); an add first makes the end wait, then 204.
- Expiry has no job; `endExpired` runs under the teacher lock in the start.

Locking the session before the teacher was rejected: the start's order is teacher first.

### participant-added

`LiveEventListener` (after commit) calls a new `LiveEventHub.participantsAdded(sessionId, studentIds)`: for each teacher stream of the session it submits a queued task that adds the id to the stream's known set and writes `participant-added`. The id is added and the event written even when the set already holds it (D13).

The listener also drops the held drafts of the added ids (`LiveDraftStore.removeIf`) and calls `hub.draftDropped` for each, on the committing thread, so a draft read after the 200 does not return an old draft. It is memory only, so the listener still does no database work. Only newly inserted ids are in the event, so other drafts stay. Without this, a student removed and added again between two ticks would keep the pre-removal drafts, because the sweep sees a participant again. R14 is not changed.

### participant-removed: the known set

Each teacher stream has a set of student ids, read and written only by tasks on its own queue: filled from the participants of its first `state` in `sendFirstState`, extended by `participant-added`. When the set is not empty, `check` calls `findParticipantIds` first, before the user, HTTP session and session checks, and carries the result in `Keep`. In the `Keep` branch, outside the check permit, the stream gets `participant-removed` for each known id not in the result, and drops it from the set. A later `participant-added` puts it back, so each removal is told once, the next one of the same student too.

No false removal is possible. An add queued before the tick task has committed, so the read sees it. An add queued after the tick task is not yet in the set. An add committed before the registration is in the first `state`; one committed after it is queued behind `sendFirstState`.

The read order matters: read after the user check, it could tell a teacher being deactivated of removals; read after the session row, a lesson delete in between would send `participant-removed` for everybody before `ended`. Read first, such a change shows in the later checks, and `Ended` or `Close` sends nothing else (D12).

Alternatives: explicit events from every removal path (rejected by the issue: database cascades); a combined `findWithParticipants` read in place of the session read (rejected: approved mocked hub tests stub only `findById`); one read per session per tick shared by its streams (rejected: taken off the stream's queue it can give a false removal).

### Cost

One extra query per teacher stream per heartbeat, none when its set is empty (which also keeps the call counts of the mocked presence tests). At most 5 streams per user, one active session per teacher.

### Presence

Nothing to add. The same tick closes the removed student's stream (R6), and the presence check drops the entry of a non-participant with no event (R10), so the teacher gets no `presence-changed` false.

### Testing

- R16: a new API test class on `LiveEventApiTest`, on the test-profile heartbeat with `assertOpenAndQuiet`; R16-S13 needs no tick and goes to a class with a 1 h heartbeat and a `readFor` quiet window. Ordered races use `HeldRace.behind` with `HeldLock`, which also asserts no 500: hold the teacher's `users` row for two parallel adds and for add against lesson close; hold the `live_sessions` row for add against end, both orders (the end takes no teacher lock).
- R17: a new API test class for removals through the real endpoints (R17-S1, S2, S6), on the test-profile heartbeat with `assertOpenAndQuiet`; R17-S6 waits for each event, so it drives no tick by hand. R17-S3 and S4 go to the 1 h heartbeat class with `hub.tickNow()` and a `readFor` quiet window, as `LiveDraftDropApiTest` (`assertOpenAndQuiet` waits for heartbeats; a second `tickNow` is skipped for a stream whose first still runs, so wait for the effect of one before the next). In R17-S3 the lesson of teacher B's student is closed before the logout with no tick in between, so each of A to D has a removal that a closing stream must not tell.
- R17-S5: a hub test with a mocked repository, as `InProcessLiveEventHubStateTest`: `participantsAdded` from the `afterRegistration` seam for the connect race, and a latch in `findParticipantIds` for the tick race.
- Read order of the tick (D17): two tests in the same hub test class, named by the behaviour and not by a scenario. A deactivation that lands during the participant read closes the stream with no `participant-removed`; a session deleted right after the session read gives one `ended` and no `participant-removed`.
- D8: `LiveEventClosingApiTest` R6-S5 asserts that the teacher stream has no event after the removal. It changes to exactly one `participant-removed` with the id of "Борис" and no other event but `ping`; this is not weaker than the scenario, whose THEN stays true.
- A "no event" window tolerates `ping`, with `assertOpenAndQuiet` and with `readFor` alike.

## Risks / Trade-offs

- [The draft sweep reads participants, then removes: an added student's first draft sent in between is dropped] -> accepted (D14); the next keystroke restores it. The same holds for a draft sent between the commit of the add and the listener's drop.
- [A student removed and added again between two ticks keeps the old stream open] -> harmless, the student is a participant (D13).
- [A removal shows only on the next tick] -> by the issue, within two heartbeats.
- [One add can queue up to 30 `participant-added` plus the `draft-changed` of dropped drafts; a teacher stream that already has 64 tasks queued at a new one is dropped (queue cleared, stream closed)] -> accepted (D16); it reconnects as today and the page reads the current state. No code.
- [Merge with #1305] -> it modifies R5, R14 and R15 only; no requirement of this change overlaps.
