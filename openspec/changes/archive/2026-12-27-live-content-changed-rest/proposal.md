# Proposal: live-content-changed-rest (#1242, part 2)

## Clarifications

Run mode: unattended; the engineer delegated gates and questions to the main agent.

A1 to A4, A10 and A11 were decided by the main agent on the engineer's delegation, A5 to A9 by the
orchestrator in the unattended run.

- A1: attempt-limit writes send `content-changed`; a path that stores nothing does not. This is the
  engineer's scope in #1242.
- A2: show and show-all of parts send it; hide already does and stays as it is. `live-lesson` R19
  names hide and show.
- A3: `DELETE .../answers-suggested` stays silent; `items` R16 is not modified. Engineer must look.
- A4: one PR with `Closes #1242`; it waited for #1305, which is merged.
- A5: a show of a part that is already visible still sends the event, because it stores a new
  `updatedAt` (R19: "even if unchanged"). Show-all with no hidden part stores nothing and sends
  nothing. Undo: one condition.
- A6: show-all publishes one event for the lesson, whatever the number of parts shown.
- A7: `live-lesson` R7 is not modified: R7-S18 says only that the show sends no `state-changed`,
  which stays true. Its test `HiddenPartLiveStateApiTest` allows no event at all after a show; it now
  expects exactly one `content-changed` and no other event (`assertContentChangedOnly`). As strict as
  before. Engineer must look.
- A8: R19-S6 lists set and clear of a limit as a silent write. That step is replaced by writes that
  store nothing (the `DELETE` of the limit of a theory item, a refused limit `PUT` on it, a show-all
  with no hidden part) and by the R16 confirm; the THEN stays word for word. The test
  `LiveContentChangedApiTest` R19-S6 follows. Engineer must look.
- A9: R12-S5 names the session's lesson as the English item's; the test already does that. The THEN
  "no stream receives an event" becomes: each stream receives exactly one `content-changed` for each
  write of the English item, each read before the next write, and no other event besides `ping`, and
  nothing for the Russian item, whose lesson has no session. `ItemAttemptsAnswersTest` follows.
  Engineer must look.
- A10: the critic's fix (F1), verbatim: "after the repeat each stream receives no event for a few
  heartbeats (as items/R16-S9), then the rename if still wanted. Fix touches: R19-S13 in the delta,
  task 1.1; task 1.4's `shown > 0` break may then name S13 too." A wrong event of the repeat could
  merge with that of the rename. The rename stays, made after the quiet heartbeats.
- A11: the critic's fix (F2), verbatim: "read `answersSuggested` into R12-S1". It is added to the
  property list of its THEN, between `maxAttempts` and `position`, as in R16-S1. Both calls return
  `ItemResponse`, which has it, and `ItemAttemptsTest` already asserts it since #1315, so no test and
  no production code changes. The text on `main` was false; it is a line in the area of #1315
  (Anton). Engineer must look.

Research angles, checked at clarify on the delegation:

- Open PRs (#1324, #1326, #1333, #1336, #1337, #1339): none modifies `items` R12 or `live-lesson`
  R19. #1305 and #1315 are merged.
- Writers of lessons, parts and items on `main`: only the attempt-limit write, show and show-all lack
  the publish. Hide already implies it. Clearing the suggested-answers flag is silent by decision
  (R16-S9). No new writer and no bulk writer that queues one event per item. No migration.

## Why

Part 1 (#1242) left an open live page unaware of two kinds of change: a new or removed attempt limit
and a hidden part that is shown again.

## What Changes

- A committed set or clear of an item's attempt limit sends `content-changed` to the streams of the
  lesson's active session.
- A committed show of a part sends it, and so does a show-all that shows at least one part.
- A write that stores nothing sends nothing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `items`: MODIFIED R12 (a limit write sends `content-changed`; the property list of R12-S1 gains
  the missing `answersSuggested`).
- `live-lesson`: MODIFIED R19 (hide, show and attempt-limit changes are announced; new scenarios
  R19-S12 to S14).

No requirement is added.

## Impact

- Backend only: `ItemService`, `PartService` and tests. No migration, no new dependency.
- API: more `content-changed` events; no request or response changes.

## Out of scope

- Any frontend change; the page side is #1223.
- `DELETE .../answers-suggested` and `items` R16.
