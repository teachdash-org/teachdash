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

// pages/answerStore.ts, one record per item
type ItemRecord = {
  answer?: StoredAnswer       // from the newest applied read
  sent?: { submittedAt, result, value }  // a PUT 200 that no applied read covers
  at: number                  // number of what is held (read start or write answer)
  external: number            // grows when a read brings a save that is not this frame's
  dropped: number             // grows when files or an entry are found gone
  droppedAnswers: unknown[]
  told?: { submittedAt, checkedAt, commentedAt }  // live announcement only
  removing?: boolean          // own DELETE not answered
}
```

The store is readable synchronously after an `await` (a ref mirrors the state), so the announcement
and the lock focus do not use a stale record.

Order rules:

- A read, a load or an own read has the number of its start. It is applied to an item only if its
  start is greater than the record's `at` (an item never seen: than the newest whole read).
- A `PUT` 200 and a `DELETE` 204 take their number when the answer arrives (A11).
- A `PUT` 200 that stored something always moves `at`, also when it adds no `sent` (below), so a read
  sent before it cannot bring the previous answer back.
- `sent` is added unless the held answer has the same or a later `submittedAt` (O1, O2). Any applied
  read with a later number clears `sent`.
- A `PUT` with `submittedAt: null` stored nothing: no `sent`, no `told` (A13).
- Events carry no answer; they only start reads.
- An older request that succeeds after a newer one failed is applied if nothing newer was applied.
- A failed request changes nothing if something was applied since it started. One exception, as
  today: the homework read after "Send to" fails by start order, as the page is known stale.
- Homework "Try again": a failure other than 404 keeps the page when `appliedSince(retry start)`
  (case 7). A 404 keeps today's rule.

### What goes, what stays

| Today | Where | Becomes |
|---|---|---|
| `shown`, `seenStored`, `storedNow` | AF | `record.answer`; after an await, `store.get(itemId)` |
| `partial` | AF | derived: `record.sent && !busy` |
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
  again". No read path writes it.
- `baseline`: in the `View`'s fitted shape, so it cannot be computed from the stored JSON.
- `conflict {code, at, submittedAt}`: the refusal and its kind (A1). It is overturned when
  `record.at > conflict.at` and either `submittedAt` differs, or the code is `HOMEWORK_LOCKED` and an
  answer exists with `locked` false. `locked = readOnly || answer.locked || conflict stands`.
- `banner {kind, at, value}`: `sendFailed` is hidden when `record.at > at` and the answer holds
  `value`. The other banners are about the request only.
- The request and focus state (`busy`, `retrying`, `reloading`, dialog opener, `viewKey`, `status`);
  on the live page `updates`, `coveredUpdates`, the focus and announcement state and the read
  scheduling; on the homework page `lockedAt`, which is a refusal, not an entry.

Frame rules on the record:

- `dropped` grew: today's `forget()` (files passed to the `View`, baseline undefined, refusal ended).
  It is a counter set in the store, so it works when React batches a `sent` and the read that removes
  it into one render. A `sent` that a later read lacks counts as an entry gone (case 3).
- `external` grew (A5): the stored answer becomes the baseline; the fitted value is kept if
  `sameAnswer`. For an `itemChanged` answer the baseline is undefined. A save whose `submittedAt` is
  the one the own `PUT` returned is not external, so a finished unit that kept its old value (#1289)
  does not say "Not saved". After an O2 `PUT` the frame does not set the baseline to the sent value.
- A10: a blank field whose baseline is blank does not move its baseline.
- Replaced files (A2): the photo `View` drops every id of a dropped answer, so the kept answer is
  passed too and its ids are subtracted. Without that a kept photo would leave the field and the next
  "Save" would delete it on the server.
- A mount or remount starts from `sent.value` when the record has `sent`, else from
  `record.answer.answer`.

### The pages

- Live: a page read applies per item; if a write got a number after its start, the answers are read
  once more (O5, as today). `told` is set by page reads, loads, `PUT` (`submittedAt` only) and cleared
  by `DELETE`, never by own reads. `told && no entry && not removing` gives "Answer removed"; the same
  `submittedAt` with a new `checkedAt` or `commentedAt` gives "reviewed". An own read applies only its
  own item. A new session identity clears the store.
- Homework: `apply(homework, seq)` also applies the answers to the store. A frame takes no read
  itself, so a read the page refused is refused for the frame too.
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
| "Reload" or "Try again" load applied | lesson, live | every frame remounts and starts from the record; unsent text is dropped, as today (web-student-content R4-S11) | unsent files are dropped, as today |
| "Reload" of one item | homework | that item remounts from the record; others are kept | as typed text |
| Read that turns the homework read-only or follows "Send to" | homework | every frame remounts with the stored answer (R14-S6) | the same |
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
2. Two submits, a submit and a save, a submit and "send homework": does not apply to the server. No
   request is added, removed or reordered, and the frame still sends one request at a time.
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
| #1263 | a second slot per item, `unfinished`, with its own `at`; value init and "unsent" redefined; the queue per item lives in the store, replacing the frame's in-flight ref | none |
| #1261 | checks per unit go through that queue; send waits for all queues | none |

Nothing of these is built here. One difference to settle there: #1263 says a reset clears the typed
field, while web-live-lesson R6-S14 keeps typed text on a reset.

## Tests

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
- New (A7): the `focusInDetails` run with focus outside the frame, where focus stays.
- Page mocks of a `PUT` 200 without `submittedAt` (the R4-S9 runs among them) get one, as a real
  server sends one for a stored answer; without it the guard of A13 treats the send as not stored. A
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
- [A frame remounted by "Reload" while its own removal is pending starts with the removed text; after
  the 204 it keeps it as unsent] -> narrow, buttons of the reloading item are held; accepted.
- [A load that answers while a `PUT` or its own read is pending remounts the frame without the old
  frame's busy state, so it can show "details could not be loaded" until the read arrives, or the old
  answer until the 200] -> the older answer never overrides a newer record; a later save of another
  value is marked "previous answer" and unsent.
- [With A2 a photo field that lost a replaced photo can be saved, which before was a 400; the save
  removes the other device's new photo] -> the item says "Not saved" and "previous answer" first.
- [O1 as worded also covers an unchanged send, whose 200 repeats the held `submittedAt`: if its own
  read fails, no "details could not be loaded" block shows] -> the held result stays on screen.
- [A teacher reset found by a homework read can take the result block and "Answer again" from under
  focus; the homework focus plan does not cover it today, and A7 names a result line that is gone
  then] -> not changed by this design; reported to the main agent.

## UI design

### Screens touched

`/student/courses/:courseId/lessons/:lessonId`, `/student/homework/:homeworkId`, `/student/live`: the
answer frame, and the homework panel and bar. No new screen.

### Layout (desktop and 360 px)

No change at 1280 or 360 px.

### States per screen

- Empty: the field and recorder after a reset or a dropped file, as an unanswered item.
- Error: the existing banners and "details could not be loaded"; after a failed read with a newer read
  applied, none. Homework: no load error after a failed retry with a newer read applied.
- Loading and disabled: unchanged.
- Success: the existing result block; with a differing field, "Result of your previous answer".

### Copy

No new or changed key or text. Reused: `studentLesson.previousResult`,
`studentLesson.restart.item.done`, `homeworkPage.state.notSaved`, `homeworkPage.unsavedCount`,
`live.unsent`.

### A11y

Existing live regions and focus targets only. Focus never goes to `<body>`; when the details block
goes with focus on its "Try again", focus moves to the result line; focus elsewhere stays (A7). No tab
order or `aria-*` change.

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
- `/student/courses/:courseId/lessons/:lessonId`, photo item, student, en: replace one of two photos on
  a second device, refocus: the kept photo stays, the replaced one goes; reason: needs two sessions
  and real files. The lesson page re-reads only on "Reload" or after a send.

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
- Case 6: no shot: existing "Not saved" panel row and bar line, no look change; Vitest and live-check
  item 2.
- Case 7: no shot: existing read-only page; Vitest.

No "before" shots. If the gate needs one screen: a crop of the homework panel and bar in case 6.
