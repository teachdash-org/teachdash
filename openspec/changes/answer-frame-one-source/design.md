# Design

## Context

Paths: `AF` = `frontend/src/ui/AnswerFrame.tsx`, `LP` = `pages/StudentLivePage.tsx`, `HW` =
`pages/StudentHomeworkDoPage.tsx`, `SL` = `pages/useStudentLesson.ts`. See proposal.md for the why.

A stored answer is held today as `shown`, `seenStored`, `storedNow`, `partial`, `removed` in the
frame, as `saves`, `removedSaves`, `removed`, `applies`, `appliedAnswers`, `writes` on the live page,
and as `overrides` on the homework page. Each new event has to correct several of them.

## Goals / Non-Goals

**Goals:** one record per item with one order number; lock, banner, "unsent" and details derived from
it; one "newest applied read" helper for the lesson, homework and live pages; a place for #596, #1263
and #1261.

**Non-Goals:** attempts, unfinished answers, a request queue; a new look or copy; any backend change.

## Decisions

### Shape (option A, decision A9)

```ts
// pages/readOrder.ts
next(): number                // start of a request; also the number of a write's 200/204
take(start): boolean          // false if a newer whole read is held
appliedSince(start): boolean  // something was applied after this request started
newestRead(): number          // start of the newest applied whole read

// pages/answerStore.ts, one record per item
type ItemRecord = {
  answer?: StoredAnswer       // from the newest applied read
  sent?: { submittedAt, result, value }  // a PUT 200 that no applied read covers
  at: number                  // number of what is held (read start or write answer)
  external: number            // grows when a read brings a save that is not this frame's
  dropped: number             // grows on a reset
  droppedAnswers: unknown[]   // what the server held before: reset or replaced; only grows
  told?: { submittedAt, checkedAt, commentedAt }  // live announcement only
  removing?: boolean          // own DELETE not answered
  unseenRemoval?: boolean     // a 204 whose frame was gone (C17); see below
  sending?: {                 // from the start of a send to its end (A17)
    value                     // what is sent
    at                        // number of the send's start; it names the send
    dropped                   // `dropped` as the send started (A26)
    earlier?                  // `sent` as the send started (A26)
  }
  ended?: SendEnd             // how the last send ended; set as `sending` goes, until a frame shows it
}
type SendEnd = {
  value, at                   // what was sent and the number of its start
  dropped                     // `dropped` as the send started
  sent?: SentAnswer           // the PUT answered 200
  failure?: {                 // the PUT failed
    cause
    at                        // number of the refusal: a read the 409 started is not older
    submittedAt?              // the save the record knew then
  }
}
```

`unseenRemoval` is true only for the read that drops the removed answer: the next read, a read
that still holds an answer and a stored `PUT` end it, so a later reset is the teacher's again.

A later save of another device does not raise `dropped`. It only adds the replaced values to
`droppedAnswers` (also the sent one, when a read covers the `PUT` 200), and the `View`s that hold
files compare them with what is held now. The store knows no answer shape.

The store is readable synchronously after an `await` (a ref mirrors the state), so the announcement
and the lock focus do not use a stale record.

Order rules:

- A read, a load or an own read has the number of its start. It is applied to an item only if its
  start is greater than the record's `at` (an item never seen: than the newest whole read).
- Among whole-lesson loads the newest started one wins, and an earlier one is dropped whole: two
  "Reload" presses can run at once, and applying the earlier answer first would remount every frame
  twice and lose what was typed between the two.
- A `PUT` 200 and a `DELETE` 204 take their number when the answer arrives (A11).
- A `PUT` 200 that stored something always moves `at`, also when it adds no `sent` (below), so a read
  sent before it cannot bring the previous answer back.
- `sent` is added unless a read that started after this send did holds the same or a later
  `submittedAt` (O1, O2, A18). A read that clears `sent` or finds the entry gone clears
  `sending.earlier` in the same write. A held answer from an earlier read does not cover the save: an
  unchanged answer sent again keeps its `submittedAt`, and its failed own read still shows "details
  could not be loaded". Any applied read with a later number clears `sent`.
- A `PUT` with `submittedAt: null` stored nothing: no `sent`, no `told` (A13).
- Events carry no answer; they only start reads.
- An older request that succeeds after a newer one failed is applied if nothing newer was applied.
- A failed request changes nothing if something was applied since it started. One exception, as
  today: the homework read after "Send to" fails by start order, as the page is known stale.
- Homework "Try again": a failure other than 404 keeps the page when `appliedSince(retry start)`
  (case 7). A 404 keeps today's rule.

### A send and its end (A17, A18, O6 to O8)

`submit` refuses while `record.sending` exists, and the frame is busy for the same reason. The
function that started the send does the requests (`PUT`, after a 404 `recheck`, then the own read)
and ends the send in a `finally`, whether or not its frame is still mounted: `sending` goes and
`ended` is set in one store write. The writes of a send (`sendSaved`, the guarded 200, and
`endSend`) carry the number of its start and do nothing when `sending.at` is another, so a late
outcome after a new session writes nothing and cannot end a newer send.

The mounted frame, the one that started the send or a later one, shows the end once and takes it
out of the record (`endShown`, only the end it has shown). A held frame has no record and takes
nothing. A successful end already there at a mount is not shown: no late result word.

A failed end still there at a mount was never shown, as when the send failed while the fields were
held (C19, C25). The frame starts as at a mount during a send: the field from `ended.value`, which
counts as unsent, a reset seen since the start staying (baseline unset, the dropped files leaving),
and no recorder note for a take that is not stored (A27). It then shows the failure as below, and
moves no focus. A homework that no longer takes answers stays with A25 (O17): the stored answer,
nothing said, and the end is taken out too. After the end was shown, a "Reload" drops the unsent
text as any other.

On the live page a "Reload" whose answers read fails keeps the page and its frames
(web-live-lesson R6-S21), so there the frame on screen shows the failure itself.

What the frame does with an end:

- `failure`: the one failure handling of today (banner, unit errors, lock line, "too large"). A frame
  that did not start the send runs the same unit-error fallback: when no `[aria-invalid="true"]` is
  drawn (a "Reload" brought fewer gaps) it shows the "could not be sent" banner (A26). It arms no
  focus move;
- a homework that no longer takes answers is the exception (A25): after any failed send its frame
  sets field and baseline back to the stored answer (empty with none), as a mount does, and remounts
  the `View`, so photos and recordings follow, as R14-S6. Nothing is said at the item: the page's
  status line stands, as at the end of R13-S10. The homework page passes this state as its own prop:
  `readOnly` with `hideLockLine` is also the ended live page and a `done` item, and only the homework
  status decides. The ended live page keeps the typed text (R6-S6), and an item locked alone
  (R13-S11) keeps its rule;
- `sent`: the baseline becomes `ended.value`, unless the record holds a later save (O2) or
  `record.dropped` is greater than `ended.dropped`: a reset or a later save seen since the send
  started stays, also in a remounted frame (A26). `dropped` never grows for files the frame's own save
  left out. A `submittedAt: null` still takes the value. The frame that sends makes the same write,
  as soon as the `PUT` answers 200, when `record.sent` appears and before the own read, under the
  `dropped` condition only (a later save is looked at at the end), as today; so does a remounted
  frame. So a stored answer is not "Not saved" while its own read runs;
- announcement: if the record has `sent`, the "details could not be loaded" block speaks; else the
  result word of the held answer goes to the frame's live region, only when its `submittedAt` is the
  one the `PUT` returned (A18, O8). A later save of another device, a reset or a `submittedAt: null`
  announces nothing;
- focus moves only in the frame that started the send. A remounted frame moves none: after "Reload"
  focus is on the h1.

`sending` is not a queue (O7): one entry per item, no list, no waiting send, no order between sends
and no retry of its own. It is not an answer: no read writes its value, and only the busy state, the
field's start value, the end's `dropped` count and the earlier details block come from it. #1263's queue replaces it.

| How the send ends | `sending` | Field and baseline | Result shown | Announced by the item | Remounted by "Reload" in between |
|---|---|---|---|---|---|
| `PUT` failed (400, 404 with the lesson there, 409, 413, 5xx, network, timeout) | removed | the typed value; baseline unchanged, so it counts as unsent; in a homework that no longer takes answers, the stored answer (A25) | the record's stored answer, if any | the banner's alert, unit errors (the banner when none is drawn) or the lock line; no "could not be sent" banner when a read applied since the send holds the value; nothing at the item of a homework that no longer takes answers | starts busy with the typed value (a read-only item: a disabled field, no busy button), baseline from the record; then the same, with no focus move |
| 200, own read applied | removed | the sent value; baseline the sent value (not after a reset or later save seen since the start, A26), then the `external` rule for another save | the record's answer | the held result word, under the O8 condition | the same |
| 200, own read failed or timed out | removed | the sent value; baseline the sent value (not after O2 or A26) | `sent` alone with "details could not be loaded"; else the record's answer, or none after a reset | with `sent`, the block's alert; else the held result word, under the O8 condition | the same; before the `PUT` answers the field starts from `sending.value` |
| 200, own read refused as older | removed | as "applied" | what the newer read or write left | the held result word, under the O8 condition | the same |
| 200 with `submittedAt: null` | removed | the sent value | no `sent` | nothing | the same |
| `PUT` failed while the fields were held (the answers read of a "Reload" failed, lesson page) | removed; `ended` stays until the fields open | the frame that opens them: the typed value, unsent (A25 as above) | as the `PUT` failed row | the same, once | it is the remount |
| `PUT` answers 404 and `recheck` says the lesson is gone | removed | gone with the page's frames, or read-only on the ended live page | as the page's not-available or ended state | nothing at the item | the same |
| A new session, another lesson or the page left | gone with its store | the new page starts from its own reads | nothing of the old send | nothing | a late outcome writes nothing |

No row leaves an item busy: `sending` goes in a `finally`, and both requests have the timeout of
`apiRequest`.

### What goes, what stays

| Today | Where | Becomes |
|---|---|---|
| `shown`, `seenStored`, `storedNow` | AF | `record.answer`; after an await, `store.get(itemId)` |
| `partial` | AF | derived: `record.sending ? record.sending.earlier : record.sent`, so a resend keeps the earlier "details could not be loaded" block, busy, as today (A26) |
| `busy`, the submit's `inFlight` | AF | `record.sending`; `inFlight` stays for "Try again" |
| `detailsRead` | AF | layout effect on the details block going away |
| `removed` | AF | `record.droppedAnswers` |
| `apply()` over the list | AF | `reread()` returns the item's record after applying |
| `saves` | LP | `record.sent` and `record.told` |
| `removedSaves`, prop `removedSave` | LP, AF | `record.dropped` |
| `removed` map | LP | `record.removing`; an answered removal is an empty record |
| `applies`, `appliedAnswers` | LP | per item `at` |
| `writes` | LP | "a write got a number after this read's start" |
| `onLoad` | LP | the load is applied to the store with its number |
| `recordAnswer`, answers as state | SL | the store; `loaded.answers` stays as a derived map |
| overrides `saved`, `submittedAt` | HW | the record (`answer` or `sent`) |
| `appliedSeq`, `loadSeq` | HW | `readOrder` |

What stays real state:

- `value`: the typed text. Writers: mount, the `View`'s report, the student's confirmed "Answer
  again", and a failed send in a homework that no longer takes answers (A25). No read path writes it.
- `baseline`: in the `View`'s fitted shape, so it cannot be computed from the stored JSON.
- `conflict {code, at, submittedAt}`: the refusal and its kind (A1). It is overturned when
  `record.at > conflict.at` and either `submittedAt` differs, or the code is `HOMEWORK_LOCKED` and an
  answer exists with `locked` false. `locked = readOnly || answer.locked || conflict stands`.
- `banner {kind, at, value}`: `sendFailed` is hidden when `record.at > at` and the answer holds
  `value`. The other banners are about the request only.
- The request and focus state (`retrying`, `reloading`, dialog opener, `viewKey`, `status`);
  on the live page `updates`, `coveredUpdates`, the focus and announcement state and the read
  scheduling; on the homework page `lockedAt`, which is a refusal, not an entry.

Frame rules on the record:

- `dropped` grew: today's `forget()` (files passed to the `View`, baseline undefined, refusal ended).
  It is a counter set in the store, so it works when React batches a `sent` and the read that removes
  it into one render. A `sent` that a later read lacks counts as an entry gone (case 3).
- `droppedAnswers` grew: the frame passes them, with the baseline, to the `View` as a new
  `removed`, with `kept` (the answer the last read holds; a sent value can still name files a
  reset deleted) and `replaced`. Every file of `removed` that `kept` does not name leaves the
  field; a newer unsent or uploading one stays. A read of the frame's own save therefore takes
  only files the student removed. Two reads in one render lose nothing, as the list only grows.
- Removed or replaced (A22): `replaced` is true when the record still holds an answer (`answer`
  or `sent`). The voice `View` then keeps the note "You already sent a recording" and still drops
  the deleted file; no new record field.
- A mount during a send, or after a failed send that no frame showed, starts `removed` as
  `droppedAnswers`, so the deleted files leave; with a reset since the send started the baseline
  is unset. The value it starts from is not added to `removed`: a just sent photo would leave
  with it.
- `external` grew (A5): the stored answer becomes the baseline; the field is not written. The
  frame needs no fitted copy: the baseline is only compared by the body it sends. For an
  `itemChanged` answer the baseline is undefined. A save whose `submittedAt` is the one the own
  `PUT` returned is not external, so a finished unit that kept its old value (#1289) does not say
  "Not saved"; a read that shows the own save before the `PUT` has answered is external until
  then, and the end sets the baseline to the sent value. After an O2 `PUT` the frame does not set
  the baseline to the sent value.
- After its send a frame does not take the focus back when the student has moved it outside the form
  meanwhile.
- A10: a blank field whose baseline is blank does not move its baseline.
- A19: after the entry's `check`, `submit` sends nothing when the value is blank, the baseline is
  blank and the shown stored answer differs from the value. No busy state; focus goes to the result
  line of that answer. A field that the student emptied has a baseline that is not blank, so it is
  sent. In practice this is the unchecked test and the auto-checked types: the other teacher-checked
  types refuse a blank value in `check`.
- Replaced files (A2): without `kept` a photo that both answers hold would leave the field and
  the next "Save" would delete it on the server.
- The voice note (A27): `RemovedProps` gets `unstored?: boolean`. The frame sets it while the value
  it mounted with from `sending.value` or `ended.value` is not the record's stored answer (`sent.value` when the record has `sent`, else `answer.answer`) (the A25 reset drops that
  value), and the voice `View` then shows no "You already sent a recording". So the note is hidden
  during the pending send and after a failed one, and shown once the record holds the take; with an
  older stored recording it is hidden too. A later send of the frame that stores something ends
  the hiding (C30).
- A mount or remount takes its baseline from `sent.value` when the record has `sent`, else from
  `record.answer.answer`. Its field starts from `sending.value` while a send is pending (A17), from
  `ended.value` after a failed send that no frame showed (C25), else from the baseline.

### The pages

- Live: a page read applies per item; if a write got a number after its start, the answers are read
  once more (O5, as today). `told` is set by page reads, loads, `PUT` (`submittedAt` only) and cleared
  by `DELETE`, never by own reads. `told && no entry && not removing` gives "Answer removed"; the same
  `submittedAt` with a new `checkedAt` or `commentedAt` gives "reviewed". An own read applies only its
  own item. A new session identity clears the store.
- Live, a refused item (A20): the announcement compares the records before and after the apply, not
  the read's entries, so a refused item shows no change. `coveredUpdates` does not move for a read
  that refused an item: the counter is one for the page, so the read-again still announces that
  item's review; the changes of other items are already in `before`, so nothing is said twice.
- Homework: `apply(homework, seq)` also applies the answers to the store, in one batch with the
  page state. A frame takes no read itself, so a read the page refused is refused for the frame too.
- Homework focus (A21): when the control that had focus as the read arrived is no longer in the
  page, its item is still there and focus is still on `<body>`, focus goes to the item's question
  heading. Not for the item whose own request asked for this read: its frame places focus.
- Lesson: the store lives in `useStudentLesson`; `StudentLessonPage` passes the write and own read
  wiring to `StudentLessonParts`, which has none today on that page.

### Why each case ends

| Case | Why |
|---|---|
| 1 | a failed read writes nothing; `sent` was cleared by the newer read, or was never added (O1) |
| 2 | the own read is older than the read that saw the reset: refused; the frame takes no read itself |
| 3 | an own read without the entry raises `dropped` |
| 4a | per item `at`: the old read of X cannot override the load |
| 4b | the load started before the removal's number: refused for that item; `told` is cleared |
| 6 | `external` moves the baseline; the field is kept |
| 7 | `appliedSince(retry start)` is true |
| A2 | loads are numbered; dropped files leave, kept ids stay |
| A3 | `submittedAt: null` adds nothing |
| Remount during a send (A17) | `sending` keeps the frame busy and its value; `ended` shows the outcome |
| Send that fails while the fields are held (C19) | `ended` stays until a frame has shown it |
| Unchanged send, own read failed (A18) | no read started after the send, so `sent` is added |

Case 5 is dropped (A1).

### Alternatives

- B, the record inside the frame, pages only numbering their reads: fewer lines (about 450), but two
  copies stay (page map and frame), so cases 4a, 4b, A2 and the homework panel need separate fixes,
  and #1263's queue would be lost on a remount.
- C, keep all states and add order checks at each point: about 200 lines, but it is the "single case"
  fixing the reviews of #1188 stopped, and #1263 would rewrite it.

## What touches a field, page by page

"Files" are a chosen photo or a recording take. A failed read, load or retry writes nothing anywhere,
except that a failed lesson or homework load shows its existing error state.

| Path | Pages | Typed text | Chosen file |
|---|---|---|---|
| First load | all | starts from the stored answer | the stored files |
| Page re-read (event, focus, tab return) applied | live | kept | kept; files of a reset or replaced answer leave, a newer unsent one stays |
| Page re-read or own read refused as older | all | kept | kept |
| Own read after "Send", "Save" or "Try again", applied | all | kept | as a page re-read |
| Homework read by another item's save, "Reload", 404 probe or 409 | homework | kept | as a page re-read |
| Teacher reset, found by any applied read | all | kept, counts as unsent | stored files leave; a newer unsent take or photo stays |
| Answer changed on another device | all | kept, counts as unsent; a blank untouched field stays clean (A10) | deleted files leave, kept ones stay, new ones are not added |
| Own "Answer again" (204) | all | emptied, as confirmed | emptied |
| Load sent before an own "Send" or removal | lesson, live | refused for that item; the remounted frame starts from the newer record | as typed text |
| Any remount while a send is pending ("Reload", "Try again", lesson restart, homework turning read-only) | all | starts from `sending.value`, busy | the same |
| A send ends with a failure after such a remount | all | keeps the sent value, counts as unsent; a homework that no longer takes answers shows the stored answer (A25) | kept; the same exception shows the stored files |
| A send fails while its fields are held, then they open | lesson | the sent value, unsent, with the failure (C19); closed homework as above | kept, except files of a reset seen since the send started |
| "Reload" or "Try again" load applied | lesson, live | every frame remounts and starts from the record; unsent text is dropped, as today (web-student-content R4-S11), also the text of a failure a frame has shown | unsent files are dropped, as today |
| "Reload" of one item | homework | that item remounts from the record; others are kept | as typed text |
| Read that turns the homework read-only or follows "Send to" | homework | every frame remounts with the stored answer (R14-S6), except one with a pending send (row above) | the same |
| Held fields opened by a later read | live | the fields were held, nothing typed | none |
| Lesson restart | lesson | a load after the `DELETE`: fields start empty | the same |
| End of the live lesson | live | kept, read-only; nothing is read again | kept |
| Another live session | live | a new tree and an empty store | the same |

## The opposite case of A11

A read sent before the `PUT` answers, served after the commit and holding a teacher's newer verdict,
is refused, because the `PUT`'s number is higher.

| Page | What brings the verdict | If that read fails |
|---|---|---|
| Live | the item's own read after the 200; the answers are read once more because a write got a number after the refused read's start; the teacher's `answer-updated` starts another | the item shows the `PUT` result with "details could not be loaded" and "Try again" (own read failed), or the own read's state; the next event, focus or tab return reads again |
| Homework | the item's own read after the 200 | "details could not be loaded" with "Try again"; any later save, "Reload" or retry also brings it. No events on this page |
| Lesson | the item's own read after the 200 | "details could not be loaded" with "Try again"; else the next "Reload" or opening of the page |

An own read served before the verdict was given shows the state before it, as today.

## Data checks of the run

1. Migration: does not apply. No migration and no backend change; no stored row changes.
2. Two submits, a submit and a save, a submit and "send homework": no request is added or
   reordered. An item sends one `PUT` at a time, now also across a remount (A17), and one blank `PUT`
   over another device's answer is no longer sent (A19). The server is not changed.
3. An item edited between two attempts: does not apply. Counts are kept by the server and no student
   page reads them; an `itemChanged` answer keeps its note.
4. What the response must not show: does not apply. No response changes; marks and accepted answers
   are shown as today.
5. Readers of `result` and `attempts`: nothing that is written changes, so progress (lesson list
   counts), group results, homework counts, the live lesson counters and participant answers and the
   teacher review read the same data. In the student client the readers of `result` this change moves
   are the frame's result block and the homework panel. `attempts` is read only by the teacher's
   results and item settings, which are not touched.

## Fit for the next issues

| Issue | Adds | Rewrite of the store? |
|---|---|---|
| #596 | `units` and attempts in `StoredAnswer` and `sent`; the restart's 409 passes its code into `conflict.code`; "Answer again" hidden from the record; what a finished unit's field shows | none |
| #1263 | a second slot per item, `unfinished`, with its own `at`; value init and "unsent" redefined; the queue per item lives in the store, replacing `sending` | none |
| #1261 | checks per unit go through that queue; send waits for all queues | none |

Nothing of these is built here. One difference to settle there: #1263 says a reset clears the typed
field, while web-live-lesson R6-S14 keeps typed text on a reset.

## Tests

New frame tests beside the scenarios (`ui/AnswerFrame.test.tsx`): a resend after a failed own read
keeps the earlier block and "Try again", busy (A26); a remounted frame shows the "could not be sent"
banner for a 400 whose units are not drawn, with no focus move (A26); a voice item remounted during
its send shows no recorder note, nor after a failed `PUT`, and shows it after a 200 (A27); a mount
after a failed send that nobody saw (C25); the store takes out only the end that was shown.

Existing tests that change, none weaker:

- Frame harnesses (`ui/AnswerFrame.test.tsx` `setup`, `items/photo-answer/Upload.test.tsx`,
  `items/gapFill/Marks.test.tsx`) render a host holding the real store; a page read becomes a numbered
  read. The default own read must bring the sent entry, as an empty list now means "reset".
- `a read with the saved answer ends "the details could not be loaded"`: the middle step delivers an
  older number; same assertions.
- The R6-S14 frame tests that pass `removedSave` (removed save, removed during the re-read, unsent
  text of a save never read, lock of a refused send) use a newer read without the entry instead; "no
  other save" becomes "an older read without the entry". Same assertions.
- `a lock that the read still says stays` (A6): refuse with `HOMEWORK_LOCKED` and let the read bring
  another `submittedAt` with `locked: true`. With the same `submittedAt` the conflict keeps the lock
  by itself and the test cannot fail for `locked`.
- `a send that ended before the mount is not shown again` seeds a successful end: a failed one
  found at a mount is now shown (C25).
- New (A7): the `focusInDetails` run with focus outside the frame, where focus stays.
- Page mocks of a `PUT` 200 without `submittedAt` (the R4-S9 runs among them) get one, the same as
  in the listed entry, as a real server sends one for a stored answer; without it the guard of A13 treats the send as not stored. A
  mock that answers a `PUT` and then a list without the entry now means "reset": the mock is fixed,
  never the assertion.

E2e: no spec is expected to need an update. No e2e spec holds a read or changes a stored answer from
a second device, and the stubbed `PUT` answers of `studentLesson.spec.ts` carry a `submittedAt`. The
tasks read them once more.

## Migration Plan

None: frontend only, no Flyway migration, no new dependency. Rollback is a redeploy of the previous
build.

## Risks / Trade-offs

- [Merge conflict with #1349 in `LP` and `StudentLessonPage`] -> small edits there, compare again
  before the code.
- [A frame remounted by "Reload" while its own removal is pending starts with the removed text] ->
  a 204 whose frame is gone tells the new frame nothing (`web-student-content/R8-S1`); the page reads
  the item again, and that read decides what is shown: without the entry the text stays as unsent and
  the result goes. If that read fails, the old answer stays until the next read, as today.
- [With A2 a photo field that lost a replaced photo can be saved, which before was a 400 that stored
  nothing; the save removes the other device's new photo] -> before it the student sees "Result of
  your previous answer" with the stored photos in the result, and on the homework page also "Not
  saved" in the panel; accepted.

## Size

Changed production lines, without tests, by task group.

| Task group | Lines |
|---|---|
| 1. Order helper, failed retry | 60 |
| 2. Store, numbered loads | 180 |
| 3. The frame renders the record (with A18, A20, A21) | 360 |
| 4. A remount during a send (A17, A25 to A27), as built | 290 |
| 5. Another device, deleted files, blank sends (with A19, A22) | 100 |
| Total | about 990 |

A little above 800: it could be split after group 1 (case 7 alone). It is not split (A23: only above
about 1000).

## UI design

### Screens touched

`/student/courses/:courseId/lessons/:lessonId`, `/student/homework/:homeworkId`, `/student/live`: the
answer frame, and the homework panel and bar. No new screen.

### Layout (desktop and 360 px)

No change at 1280 or 360 px.

### States per screen

- Empty: the field and recorder after a reset or a dropped file, as an unanswered item. A replaced
  recording keeps the note "You already sent a recording" (A22); a take that is not stored has none
  (A27).
- Error: the existing banners and "details could not be loaded"; after a failed read with a newer read
  applied, none. Homework: no load error after a failed retry with a newer read applied, and no banner
  at an item whose save failed after the homework turned read-only (A25).
- Loading and disabled: the existing busy button and disabled field, now also on an item remounted
  during its send (A17); a read-only item has the disabled field and no button.
- Success: the existing result block; with a differing field, "Result of your previous answer".

### Copy

No new or changed key or text. Reused: `studentLesson.previousResult`,
`studentLesson.restart.item.done`, `homeworkPage.state.notSaved`, `homeworkPage.unsavedCount`,
`live.unsent`, `items.voiceRecording.view.replaces`.

### A11y

Existing live regions and focus targets only. Focus never goes to `<body>`; focus elsewhere stays.
When a block goes with focus in it, focus moves to the result line (A7); with no result line left, to
the send button on the lesson and live pages after the item's own "Try again" (R4-S29), to the
question heading on the homework page after a reset (A21), and to the h1 on the live page after a
re-read (R6-S24). When the read after a removal its frame did not see takes the focused "Answer
again" or result line, focus goes to the send button on the lesson and live pages and to the question
heading on the homework page. A press skipped by A19 moves focus to the result line. After a failed own read with
no error block the frame's live region says the result (A18). No tab order or `aria-*` change.

### Components and tokens

All reused. No token added or changed.

### Visual plan

No new look, component, token or copy key. Every state below already exists; only when it shows
changes. Density and layout unchanged at 1280 and 360.

- Live/homework item after a failed own read with a newer read applied (1, 2): primary the applied
  result block (or none after a reset); secondary "Check"/"Save"; no error block.
- Item after a reset first seen by own read (3): no result, no "Answer again"; typed text kept;
  recorder/photo field empty; live end notice adds the unsent sentence (`live.unsent`).
- Item after "Reload" (4): the loaded entry; no page announcement for an own removal.
- Photo or recording replaced elsewhere (A2): the deleted files leave the field, kept photos stay;
  under it the existing result of the new answer with `studentLesson.previousResult`; the recorder
  keeps `items.voiceRecording.view.replaces`.
- All-blank send (A3): no result and no error block, the item as before the press.
- Item remounted during its send (A17): the sent value in the disabled field, the busy button
  ("Sending…"; a read-only item has no button); then the outcome as without the remount.
- Save refused on a read-only homework (A25): the disabled field with the stored answer; no banner,
  no "Not saved", the page's status line.
- Skipped blank send (A19): nothing changes but focus, on the existing result line.
- Homework item reset under focus (A21): the item without result and "Answer again", focus ring on
  its question heading.
- Item changed elsewhere (6): field as typed; result block with `studentLesson.previousResult`;
  homework panel "Not saved" (`homeworkPage.state.notSaved`, `info` icon), bar
  `homeworkPage.unsavedCount`, send dialog's existing line; live: unsent sentence at the end only.
- Homework after a failed retry with a newer read applied (7): the read-only page as R14-S6; no load
  error.
- An untouched empty field answered elsewhere (A10): only the result block with
  `studentLesson.previousResult`; the panel stays "Answered".
- Tokens used: none added or changed. A11y: existing live regions and focus targets only.

### Live-check items

- `/student/live`, student, en: verdict arrives while the network is throttled right after "Send"
  (case 1); reason: timing, not a shot.
- `/student/homework/:id`, student, ru, 360 px: change an answer on a second device, save another
  item: "Не сохранено" in the panel and the count line wraps in the bar; reason: phone width and
  locale are not shot.
- `/student/live`, student, ru, 360 px: end the lesson after case 6: the two-sentence notice; reason:
  same.
- `/student/live`, student in a running live lesson, en, a photo item answered with two photos:
  replace one of them on a second device and refocus the window: the kept photo stays, the replaced
  one goes; reason: needs two sessions and real files.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Status is never colour alone: success, neutral and danger always carry an icon and a word."
  (`design-code.md#Direction`)
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at
  `--focus-offset`, on every interactive element" (`design-code.md#States`)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ...,
  `aria-busy=\"true\"`, and its width does not change" (`design-code.md#States`)
- "One exception, the focus-keeping pending retry ...: `aria-disabled=\"true\"` and no native
  `disabled`, so focus stays on it" (`design-code.md#States`)
- "A form-level error is a banner." / "Error banners are `role=\"alert\"`; success and neutral banners
  are `role=\"status\"`." (`design-code.md#States`, `design-code.md#Components/Banner`)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`" and "nothing
  is restored when the person moved focus to another control during the request"
  (`design-code.md#Accessibility`)
- "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher
  (neutral)." (`design-code.md#Components/Lesson and homework (student)`)
- "Action bar: sticky at the bottom of the text area (above the tab bar on phones) ..., progress and
  the saved note on the left, \"Send to Anna\" (primary, text only) on the right." (same)
- "UI copy is neutral, sentence case, second person, no apologies" (`design-code.md#Copy and
  languages`)
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping and fixed per-language widths
  ..., not by truncating." (`design-code.md#Layout and screens`)
- "At 360 every page fits without horizontal scroll" (`design-code.md#Layout and screens`)
- "Every sticky or fixed bottom bar ... reserves its height on the scrolling container with
  `scroll-padding-bottom`" (`design-code.md#Accessibility`)
- "work kept when something fails (no wiped form)." (`critique-rubric.md#5. Error prevention`)
- "Does anything look like it worked but didn't?" (`critique-rubric.md#4. Deliberate stress tester:
  \"Riley\"`)
- "broken or blocked tasks, data loss, misleading state, inaccessible paths" are fixed first
  (`visual-passes.md#3. Triage`)
- "A button says exactly what happens when it is used ... An action keeps the same name through the
  whole flow" (`frontend-design-copy.md#Writing in the interface`)
- "Say what went wrong and how to fix it (C10)." (`frontend-design-copy.md#Writing in the interface`)
- "Use live regions to announce dynamic content changes without moving focus."
  (`accessibility.md#Live regions (4.1.3)`)
- "Warn before navigation with unsaved changes (`beforeunload` or router guard)"
  (`checklist.md#Forms`); not added by this change, out of scope.
- "Do empty, loading and error states keep the layout steady, with no jumps?"
  (`visual-criteria.md#6. Density`)

### Shot list

No shots (A8): no state looks new.

- Case 1: no shot: existing result block; Vitest in the page tests.
- Case 2: no shot: absence of a block; Vitest.
- Case 3: no shot: existing empty field and notice; Vitest.
- Case 4: no shot: existing states; Vitest.
- Photo or recording replaced elsewhere (A2): no shot: existing state; Vitest.
- All-blank send (A3): no shot: existing state; Vitest.
- Item remounted during its send (A17): no shot: existing busy state; Vitest.
- Save refused on a read-only homework (A25): no shot: the read-only page of R14-S6; Vitest.
- Skipped blank send (A19): no shot: existing result line with focus; Vitest.
- Homework item reset under focus (A21): no shot: existing focus ring on the heading; Vitest.
- Case 6: no shot: existing "Not saved" panel row and bar line, no look change; Vitest and live-check
  item 2.
- Case 7: no shot: existing read-only page; Vitest.
- Untouched empty field answered elsewhere (A10): no shot: existing state; Vitest.

No "before" shots. If the gate needs one screen: a crop of the homework panel and bar in case 6.
