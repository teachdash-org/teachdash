# Proposal: live-events-followups (#1242)

## Clarifications

Run mode: unattended; the engineer delegated gates and questions to the main agent.

The engineer's decisions:

- The issue's Scope, Capability and reserved R range, Decisions, Edge cases and Out of scope sections
  are taken as they stand (as narrowed by B2 below).
- E1: #1242 goes first and does not wait for #1271, which changes the same capability. The proposal
  lists the MODIFIED requirements.
- E2: no migration. If one turns out to be needed, say so.
- E3: R16-R17 are reserved for #1243; this change adds only R18 and R19.

Answers of the main agent, each decided by the main agent on the engineer's delegation:

- A1: `items` joins the change (R11-R13 named), with a new THEN as strict as the old one; test diffs
  get a fresh `reviewer`. Reason: its hint and limit requirements say that no live event is sent.
  Narrowed by B2.
- A2: a same-requirement check against #1294-#1297 is made before the spec. Reason: two changes must
  not MODIFY one requirement unnoticed.
- A3: course rename is out of scope. Reason: the issue's list of writes does not have it.
- A4: a successful write that changes nothing visible still sends `content-changed`; a path that
  writes nothing does not. Reason: an extra refetch is harmless.
- A5: at most one `content-changed` is queued per stream and the last change is always followed by
  one; a delete or hide sends `state-changed` first. Reason: a bulk action must not flood a stream.
- A6: the test stream support reads `ping` `{}` as a heartbeat and does not hide `content-changed`.
  Reason: hiding it would let "no event" tests pass wrongly.
- A7: at archive the Purpose line is edited by hand and the MODIFIED requirements are re-diffed.
  Reason: archive keeps an existing Purpose and replaces whole requirements.
- A8: no migration. Reason: nothing stored changes.
- B1: `live-lesson` R5, R7, R14 and R15 are not modified; R18 defines what "keepalive" means.
  Reason: only their heartbeat wording is affected.
- B2: attempt-limit writes (`PUT` and `DELETE .../attempts`) stay out of this PR and `items` R12 is
  untouched; part 2 follows the merge of #1297. The PR says "Part of #1242". Reason: #1297 modifies
  `items` R12.
- B3: before the code gate, if #1295 is on `main`, hide and show of a part also publish; else they go
  to part 2. Reason: that write does not exist on `main` yet.

Fixes of spec-critic round 1, decided by the main agent on the engineer's delegation:

- F1: `MoveItemLiveTest` changes too: it reads the first move's `content-changed` before it reads on.
- F2: the `on review` and `completed` items of items/R13-S14 are in a lesson with no live session.
- F3: the T plus 4 h case is its own scenario, R19-S11, with the streams still open; no run "after the
  end", as ending closes the streams.
- F4: R19-S10 also makes a change while a `content-changed` is being written, and counts up to a marker.
- F5: the R19 body states the order (`state-changed` first when nothing is queued) and that a move to
  another lesson reaches both lessons' sessions.
- F6: R18 defines "nothing" for what a scenario's THEN says about a stream, not for titles; R7 stays.
- F7: the R6 body keeps "checked after access".
- F8: the tasks name the break that proves R6-S11 can fail.
- F9: R19-S5 reads until the draft run is finished and the stream is quiet, then reads the lesson.

Research angles, decided by the main agent on the engineer's delegation:

- Stream, spec and tests: `ping` changes only the hub's tick and the current page ignores both new
  events; the 4 h maximum is one property; `items` must join the change.
- Content writers and coalescing: all writers are service methods with the lesson id at hand; a
  per-stream pending flag coalesces without a timer.

Tests phase, decided by the main agent on the engineer's delegation:

- The existing tests of design D8 change as the approved scenarios say; none loses an assertion. R6-S4
  shares the helper of R6-S3, so it now expects `ping` too.
- R19-S5 is in its own class, `LiveContentChangedImportApiTest`: it needs the import test base.
- R7-S12 reads the streams after each of its two deletes, so each delete gives exactly one
  `content-changed`.
- R18-S1 and S2: "no other event" is read from the moment both streams are open; the first stream's
  `presence-changed` for the second connect comes before that.

Code phase, decided by the main agent on the engineer's delegation:

- 2026-12-26: #1295 and #1297 were merged to `main` before the code gate. B3 is revised: this PR adds no
  publish for hide and show of a part and R19 stays as approved. Both go to part 2 with the attempt-limit
  writes (B2). Reason: a new scenario and an edit of R19 would need all three gates again.
- With both changes on `main`, hiding a part still sends `content-changed`: #1295 publishes
  `LessonContentDeleted` for it, and that event implies a content change (D2). Suppressing it would need
  extra code that part 2 removes again. Showing a part (one or all) sends nothing until part 2.
- `HiddenPartLiveStateApiTest` (#1295) changes for that: its scenario R7-S18 says "no `state-changed`",
  the test allowed no event at all. It now expects exactly the `content-changed` of each hide.
- The test of R19-S5 reads the lesson as the teacher, no longer as the student: since #1295 an imported
  page starts as a hidden part, so the student's read has no parts. The scenario names no reader and
  stays as approved; the same part title and item types are asserted.
- Approved tests changed after pass 2, no assertion lost: the `events` helper of
  `InProcessLiveEventHubStateTest` and `InProcessLiveEventHubReconnectStateTest` skips `ping`. A tick
  in the middle of a test was an invisible comment before and is a named event now, so the full build
  failed once. In `MoveItemLiveTest` only a comment about the order of two events changes (D5).

## Why

A dead stream looks connected, because the page cannot see the comment heartbeat. An open live page
does not learn that the teacher changed the lesson. A forgotten live lesson runs for 12 hours.

## What Changes

- The heartbeat is a named event `ping` with data `{}` instead of the `:keepalive` comment.
- A new event `content-changed` with data `{}` goes to every stream of the active session of a lesson
  after a committed write to the lesson's content. Attempt-limit writes follow in part 2 (B2).
- `teachdash.live.max-duration` becomes `4h`; `docs/deployment.md` follows. A session started more
  than 4 h ago counts as ended at once after the deploy.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `live-lesson`: MODIFIED R2, R4, R6, R8, R11, R12; ADDED R18 (`ping`), R19 (`content-changed`).
  R4 and R6 are also shortened below 500 characters, with detail left to their scenarios. The Purpose
  text ("12 h") is edited at archive.
- `items`: MODIFIED R11 (heartbeat wording), R13 (the hint write sends `content-changed`).

Two scenario titles (live-lesson/R4-S3, items/R13-S14) keep their old words in the deltas and are
edited at archive (design D9).

Overlap with open changes: Anton's #1271 (same capability), #1295 (`live-lesson` R7) and #1297
(`live-lesson` R5, R14, R15, `items` R12). The requirements of #1295 and #1297 are avoided here, not
modified.

## Impact

- Backend only: the live hub and listener, `common/`, `PartService`, `ItemService`, `LessonService`,
  `application.properties`, tests, `docs/deployment.md`. No migration, no new dependency.
- API: the stream events change; the current page ignores unknown events. The page side is #1248
  (`ping`) and #1223 (`content-changed`).

## Out of scope

- Attempt-limit writes and `items` R12 (part 2); hide and show of a part unless #1295 is merged (B3).
- Course rename. Lesson create, move and delete, lesson copy and share copy.
- Ending a lesson because the teacher is idle. Content diffs in the event.
- Any frontend change.
