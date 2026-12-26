# Proposal

## Clarifications

The run is unattended (`unattended: yes`): decisions were taken by the orchestrator (O) or the main agent
(M) on the engineer's delegation. The "Decisions" of issue #1238 stand, except as D1 says.

### Checked against main (c24876120), 2026-12-26

- `items` R15 and R16 are free. The last migration on main is V55; draft PR #1305 still has its own V55 and
  will renumber.
- `content-import` R16 is "A draft runs page by page as jobs", not what a saved item holds; that is R15,
  which open PR #1312 (#1220) changes together with R11 and R12.
- PR #1305 (#1289) modifies `items` R12, S1 included, whose THEN lists "exactly the properties".
- Seven more requirements of `items` have such a list: R1, R3, R4, R6, R8, R10, R13.
- The answer source already reaches `PageSaver` (`PageAnalysis.Block.answerSource`: "page", "suggested",
  null for a type without answers) and is dropped there. A block that becomes an image loses it.

### Research (two angles chosen by the orchestrator, both on c24876120)

1. Which responses and writes of an item are touched: only `ItemResponse` carries the property (teacher
   calls and the admin lesson read); every student, share and homework response is its own allowlist, each
   one that carries item data with an exact-shape test. Tried in a copy: with the property added, 12 of 1185
   tests fail, all on the exact key set (`items` R1-S1, R3-S1, R4-S1, R6-S1, R8-S1, R10-S1, R12-S1 to S3,
   R13-S1; `admin-content` R3-S1, S2). With the column left out of the copy insert, all 186 lesson and share
   tests stay green: nothing guards the copy today. Untouched, a copy would lose the flag and an edit would
   keep it.
2. Where the answer source comes from, and races: the source stays with the answer that is saved (parser,
   retry, join and cut of `content-import` R22 and refusal work on one answer; a retried job analyses again).
   A suggested block always has stored answers. The prompt already says "suggested" when any answer of the
   exercise is proposed, so no prompt, model or parser change and no `llmCheck`. All item writes of a teacher
   are serialised by the user row, so the clear needs no lock of the item row.

### Decisions

- D1 (O): no requirement of `content-import` is modified, **although the issue names R16**: R16 is about the
  page jobs, the saved item is R15, and open PR #1312 modifies R15. "A page draft sets the flag" is in
  `items` R15 with its scenarios.
- D2 (M): `items` R1, R3, R4, R6, R8, R10 and R13 are MODIFIED, each edit minimal, so that the main spec
  says nothing false after the merge. R4 also says that a success clears the flag.
- D3 (M): `items` R12 is not modified while #1305 is open. `items` R15 says that the attempt limit calls have
  the property besides the properties their scenarios list. The tests of R12-S1 to S3 share one key set,
  which gets the new key (a logged changed test). If #1305 is merged before our archive, R12 goes into our
  delta; if not, one comment on #1289 at our archive says that R12-S1 needs the property. #1305 is checked at
  the code gate, at the archive and right before the merge; the comment is posted with
  `scripts/flow/issue-comment` (D15).
- D4 (O): `DELETE .../answers-suggested` checks and answers as R8 (403, 401, malformed id 404, unknown or
  mismatched id 404) without the homework check; body and query are ignored; `updatedAt` is now, also on a
  repeat and on an item without the flag; `version` stays. There is no `PUT`.
- D5 (O): the clear sends no live event, as an attempt limit: nothing a student sees changes. The log holds
  ids only.
- D6 (M): the admin lesson read carries the property (`admin-content` R3 says "exactly the fields of `items`
  R1", so it stays true). No student, share, homework or live response carries it, proven with an item whose
  flag is true.
- D7 (O): `answersSuggested` in the body of a create or an edit is ignored. Only a page draft sets the flag;
  region mode and items added by hand are false.
- D8 (O): items drafted before this change stay false: nothing stored says where their answers came from.
- D9 (M): lesson copy, share copy of a lesson and share copy of a course keep the flag, each with its own
  assertion that fails when the column is left out of the copy insert. The media remap of a fresh copy keeps
  it; an edit clears it. Moves, hint, attempt limit and teacher-only keep it; a refused edit keeps it.
- D10 (O): true means the model proposed at least one answer of the exercise, not all of them. #1239 must not
  say that all are proposed.
- D11 (O): a new `ItemService` method for a drafted item beside `create`, with a shared private body;
  `create` keeps its signature. `PageSaver.save` passes `!image && "suggested".equals(answerSource)`. The
  clear returns empty for a missing row (404), as `setHint`.
- D12 (M): `itemSnapshot()` in `ApiTest` also selects the column, so that every "nothing changed" check sees
  it.
- D13 (M): the draft tests are in a new class: #1312 changes `ImportDraftSaveTest`, both draft test bases and
  the record `PageAnalysis.Block`. These files are not edited and `new PageAnalysis.Block(` is not called in
  the new tests.
- D14 (M): migration `V56__item_answers_suggested.sql`, compared with origin/main again at the code gate, at
  the archive and right before the merge (D15); #1305 may take V56 first.

### After spec-critic round 1 (four low findings, fixed as proposed)

- D15 (M): #1305 (`items` R12) and the migration number are compared three times: at the code gate, at the
  archive and right before the merge. The comment on #1289 is posted with `scripts/flow/issue-comment`.
- D16 (M): R16-S8 also clears an answered item and a teacher-only item; R15-S13 also has the student submit
  an answer to the flagged item.
- D17 (M): R16-S9 checks that only keepalives follow the `DELETE`, and then exactly one event for the hint.
- D18 (M): R15 is reworded: a page draft sets the flag, a new item is otherwise false, copies keep it, R16
  clears it.
- D19 (M): test review F1: the breaks that pass 1 did not show are run in pass 2. No test changed.
- D20 (M): the SQL of the clear names `teacher_id`, though no test can show it alone (`lockForWrite` and the
  part condition hide it); the code review checks it.
- D21 (O): #1312 was merged on 2026-12-26. A block that goes on in another column is one image, one model call
  and one answer source, which still reaches `PageSaver`, so the flag is right for it without more code. `main`
  is not merged into the branch: there is no conflict.
- D22 (O): #1305 (open) also has a V56 now. V56 stays here while `main` ends at V55; the change that is merged
  second renumbers its migration.
- D23 (M): one break of pass 2 stays green: "`setHint` publishes twice" (R16-S9). The live hub keeps at most one
  queued `content-changed` per stream, so no client can rely on seeing two. The other halves of the test were seen
  red: an event after the clear, and no event after the hint. No test changed.

## Why

When a page prints no solution the model proposes the answers. Region mode says so (`web-import` R6), but a
page draft drops `answerSource`, so in the lesson a guessed answer looks like a printed one.

## What Changes

- Each item stores `answersSuggested` (migration `V56__item_answers_suggested.sql`, default false). A page
  draft sets it for a block whose answers the model proposed.
- The teacher item calls and the admin lesson read return it; student, share, homework and live responses do
  not.
- New `DELETE .../items/{itemId}/answers-suggested`: the teacher confirms the answers.
- A successful content edit clears it; copies, moves, hint, attempt limit and teacher-only keep it.

Out of scope: the UI (#1239), a per-answer mark, marking items drafted before this change, a way to set the
flag again, any prompt, model or parser change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `items`: ADDED R15 (the flag, who sets it, who sees it) and R16 (clearing it); MODIFIED R1, R3, R4, R6, R8,
  R10 and R13 (the property in the item response; R4 also clears the flag).

## Impact

Backend only: one column; `Item`, `ItemResponse`, `ItemRepository`, `ItemService`, `ItemController`,
`PageSaver`. One new endpoint and one new response property. No new dependency. #1239 is the frontend.
