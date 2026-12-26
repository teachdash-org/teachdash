# Design

## Context

`PageSaver.save` creates the items of a drafted page with `ItemService.create` and drops
`PageAnalysis.Block.answerSource`. Items are written only through `ItemRepository`; only `ItemResponse`
returns an item as such. See proposal.md for why.

## Goals / Non-Goals

**Goals:** store the flag with the item, keep it through every write that keeps the answers, clear it on a
content edit or a confirmation, show it to the teacher only.

**Non-Goals (not done, and why):**
- No per-answer mark: the source is one value per exercise.
- No backfill: nothing stored says where the answers of older items came from (D8).
- No `PUT`: only a page draft sets the flag.
- No live event and no log content: nothing a student sees changes (D5).
- No item row lock in the clear: every item write of a teacher first locks the teacher's user row, students
  never read the column, and an update of a non-key column does not block the `for key share` of submit.
- No change to teacher homework, answers or group results records: they are their own records, not the item.
- No prompt, model or parser change, so no `llmCheck`.

## Decisions

### Column and migration

`V56__item_answers_suggested.sql`: `alter table items add column answers_suggested boolean not null default
false;`. Additive; the default covers existing rows and needs no table rewrite. Rollback of the app is safe:
old code does not name the column. No test only proves that it ran.

### Code

- `Item` and `ItemResponse` get `boolean answersSuggested` after `maxAttempts`.
- Every select and `returning` list of `ItemRepository` names the column (`toItem` reads by name, so a missed
  one is a 500).
- `ItemService.createDrafted(..., boolean answersSuggested)`, transactional, shares a private body with
  `create`, which passes false and keeps its signature; `insertAtEnd` takes the value (D11). A second UPDATE
  after `create` was rejected: an extra statement and a stale returned item.
- `PageSaver.save` calls it with `!image && "suggested".equals(block.answerSource())`. Every failed block has
  a null source today, so the `!image` half is defensive: no test can fail when only it is removed.
- Clear: `ItemService.clearAnswersSuggested` takes `lockForWrite` (user, course, lesson, part), then
  `ItemRepository.clearAnswersSuggested`, an update scoped by item, part and teacher that returns
  `Optional<Item>` (empty is 404, as `setHint`; never `.single()`, which would be a 500 after a delete). It
  publishes no event and logs teacher id and item id.

### Writes of an item

| Write (`ItemRepository`) | Flag | Why |
|---|---|---|
| `insertAtEnd` (add, region mode) | false | the teacher reads the answers before saving |
| `insertAtEnd` (page draft) | set from the source | nobody has read them |
| `updatePayload` | **cleared** (new) | the teacher has edited the item; reached only after the version check |
| `copyForLesson` | **kept** (new in insert and select) | the copy has the same answers |
| `setPayload` (media ids of a fresh copy) | keeps | same answers under new file ids; it must not clear |
| `shiftRange`, `setPosition`, `setPart`, `closeGap` | keeps | a move changes no answer |
| `setTeacherOnly`, `setHint`, `setMaxAttempts` | keeps | no answer changes |
| `clearAnswersSuggested` | cleared | the teacher confirms |

Nothing sets true after the insert, so no lost update can raise the flag again.

### Locks and races

The clear, an edit, a delete, a copy and a draft save of one teacher are serial behind the user row (a share
copy also locks the source course and lesson, which the clear takes). Clear and edit: false in both orders.
Delete first: the clear is 404. An editor opened before a clear still saves, since `version` stays.

### Responses

| Response | Flag | Proven by |
|---|---|---|
| teacher list, position, move, teacher-only, hint, attempts | yes | R15-S5 |
| teacher add, edit | yes | R15-S4; key sets of R1-S1, R4-S1 |
| clear | yes | R16-S1 |
| admin lesson read | yes | R15-S7; `admin-content` R3-S1, S2 |
| student lesson, lesson and course share previews | no | R15-S8 |
| student homework, live state | no | R15-S9 |

The other student responses (live events, vocabulary, progress, answers) carry no item object.

### Test support

`ApiTest.itemSnapshot()` also selects `answers_suggested` (D12), and gets helpers that set and read the flag by
SQL, so that setup does not depend on the new endpoint or the draft.

## Risks / Trade-offs

- The source is the model's own claim: a wrong "page" leaves a guess unmarked. Nothing checks it.
- True means at least one answer is proposed, not all (D10); #1239 must word it so.
- A title-only edit clears the flag, though the teacher may not have read the answers (issue decision).

## Points for the code phase

- D3, D15: check #1305 (#1289) at the code gate, at the archive and right before the merge. Merged: `items`
  R12 gets the property in this change (the delta; after the archive, the main spec). Open at the archive: one
  comment on #1289, posted with `scripts/flow/issue-comment`, that R12-S1 needs `answersSuggested` in its
  property list.
- D13: do not edit `ImportDraftSaveTest`, `ImportDraftTestBase`, `ImportDraftSaveTestBase`, and do not call
  `new PageAnalysis.Block(`. Look at #1312 before the code and before the merge (`PageSaver` is shared: keep
  the edit to the save loop).
- D14, D15: compare the migration number with origin/main at the code gate, at the archive and right before
  the merge.
