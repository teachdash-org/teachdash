# Proposal

## Clarifications

Asked of the engineer: nothing directly (unattended run; gates and questions are delegated to the main agent). D1 to D4 are the decisions of issue #1243, which counts as the engineer's words, and what research changed in them. D5 to D16 are decided by the main agent on the engineer's delegation.

- D1. All of the "Scope", "Decisions", "Edge cases" and "Out of scope" sections of issue #1243.
- D2. `live-lesson` R16 and R17 are ADDED. Nothing is MODIFIED unless research proves an existing requirement false after this change. Research found none.
- D3 (replaced after research). `main` with PR #1301 is merged into the branch. The change is written against the merged text: the heartbeat is the `ping` event (R18), and "nothing" already means no event but `ping`.
- D4 (replaced after research). The only open PR with a `live-lesson` delta is #1305 (MODIFIED R5, R14, R15). This change modifies nothing.
- D5 (decided by the main agent on the engineer's delegation). The body is taken as `JsonNode` (not required) and converted to a typed record only after the 404 and the 409 `LIVE_SESSION_ENDED` checks, so the issue's order holds. Broken JSON is still answered first by the framework, as for the follow state (R7). Routine.
- D6 (decided by the main agent on the engineer's delegation). More than 30 ids in the body is `TOO_LONG` at `studentIds` at the body step, before the ownership check. The total after the call (current participants plus new ids) is checked last, after `LESSON_NOT_OPEN`, with the same code. Ids already in the session do not count twice. Routine.
- D7 (decided by the main agent on the engineer's delegation). No body or `null`: `REQUIRED` at `studentIds`. A top-level value that is not an object (array, string, number): the same status, code and `errors` as the R1 start gives for it, which is 400 `MALFORMED_REQUEST` with no `errors`; no new code. Routine.
- D8 (decided by the main agent on the engineer's delegation). Engineer must look. `LiveEventClosingApiTest` (R6-S5) changes in the tests phase: the teacher stream gets exactly one `participant-removed` with the id of "Борис" and no other event but `ping`. The text of R6-S5 stays true, so R6 is not MODIFIED. A fresh `reviewer` checks the test diff in the tests phase.
- D9 (decided by the main agent on the engineer's delegation). A student removed and added again: after commit of an add, the held drafts of the newly inserted ids are dropped, with `draft-changed` for each dropped draft, as R14 does for a drop. This is a sentence and a scenario of R16; R14 is not MODIFIED (#1305 modifies it). An id that was already a participant keeps its drafts.
- D10 (decided by the main agent on the engineer's delegation). `participant-removed`: a known set of student ids per teacher stream, filled from its first `state` and from `participant-added`, touched only on the stream's own queue. On a tick the current ids are read inside the queued tick task, before the access checks, and the events are sent only when the checks keep the stream. One extra query per teacher stream per tick is accepted.
- D11 (decided by the main agent on the engineer's delegation). A removed student gives the teacher no `presence-changed` false (as R10-S7 today). R17 says, as R10 does, that "nothing" statements elsewhere concern their own events.
- D12 (decided by the main agent on the engineer's delegation). A teacher stream that closes on the tick (deactivated, logged out) gets no `participant-removed`; one whose session is ended, expired or deleted with its lesson gets only `ended` (R6-S1 and R6-S6 stay true).
- D13 (decided by the main agent on the engineer's delegation). Removed and added again between two ticks: `participant-added` only, no `participant-removed`, and the student's old stream may stay open. A student may be in the first `state` and also be announced by `participant-added` when the add commits around the connect: allowed, the page treats it as the same student.
- D14 (decided by the main agent on the engineer's delegation). Accepted risk: the draft sweep can drop an added student's first draft sent within milliseconds around the sweep, and the listener's drop can take a draft sent between the commit of the add and that drop; in both cases the next keystroke restores it. Routine.
- D15 (decided by the main agent on the engineer's delegation). No migration. An add never extends the session's time limit (`teachdash.live.max-duration`).
- D16 (decided by the main agent on the engineer's delegation). One add may queue up to 30 `participant-added` plus the `draft-changed` of dropped drafts; if that passes the stream's queue limit, the stream closes and reconnects as today, and the page reads the current state. Accepted, no code. Routine.
- D17 (decided by the main agent on the engineer's delegation). After the code review: the read order of the tick (participants first, then the access checks) gets two hub tests in `InProcessLiveEventHubParticipantTest`, because no test failed when the order was swapped. They are added after the tests gate, so that gate is requested again; no assertion of an approved test changes, and no production code. Routine.

### Research

Two angles, run by the main agent on the engineer's delegation.

1. The add call (checks, order, locks, races, codes). Conclusion: the add is built from the start's parts with no migration and no MODIFIED requirement; every removal path takes the teacher row first and the add waits for no lesson, part or item row, so there is no deadlock and no path to a 500; nothing in the specs says participants are fixed at the start.
2. The hub and the two events. Conclusion: a known set per teacher stream, filled from the first `state` and `participant-added` and compared on the tick inside the stream's queue, needs no change to R8 and cannot give a false removal; R6-S5's approved test must change (D8); drafts of a re-added student must be dropped (D9); the deployed page ignores unknown event names.

## Why

The participants of a live session are fixed at the start. A student who was not ticked, joined the course later or got the lesson opened again can join only if the teacher ends the session and starts a new one. A removed participant stays in the teacher's list until the stream reconnects, because no event tells of the removal.

## What Changes

- `POST /api/teacher/live-sessions/{id}/participants` with `{"studentIds": [...]}` adds students to the caller's running session and returns the session with all participants. Ids already in the session are ignored; a refused call adds nobody.
- Teacher streams get `participant-added {studentId}` after commit, one per student actually added.
- Teacher streams get `participant-removed {studentId}` on a heartbeat tick for each known student who is no longer a participant, whatever removed them.
- Drafts still held for an added student are dropped, with `draft-changed`.
- No migration, no new dependency, nothing **BREAKING**: the deployed page ignores unknown event names.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `live-lesson`: ADDED R16 (add participants) and R17 (`participant-removed`). No existing requirement changes.

## Impact

- Backend `live` feature: controller, service, event listener, event hub.
- Tests: new backend tests for R16 and R17; the approved test of R6-S5 changes (D8).
- No database, configuration, frontend or deployment change.

## Out of scope

- The page part (#1247). Until it lands, an added student is not listed on the teacher page before a reload of the data.
- Removing a participant by hand (closing the lesson does it).
- An event for the added student: the existing student bar polls `GET /api/student/live-session` (R3).
- Names in the events: the page reads them from the presence read (R9).
