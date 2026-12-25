# Proposal

## Why

Every answerable item has a "Send" button, also the types that are checked at once, and it stays under a right answer, where pressing it again does nothing useful (issue #943). The button should say what happens and should go when there is nothing left to check.

## Clarifications

The engineer was not asked: the run is unattended. The options rejected for each, and how to undo it, are in design.md.

Decided by the main agent on the engineer's delegation:

1. **Copy.** `studentLesson.check` "Check" / «Проверить», `studentLesson.checking` "Checking…" / «Проверка…», `studentLesson.previousResult` "Result of your previous answer" / «Результат предыдущего ответа». Free text, voice recording and photo answer keep "Send" / "Sending…".
2. **Flag.** An opt-in `teacherChecked?: true` on those three registry entries; the default is auto-checked.
3. **Right answer.** The stored result is `correct`, the item is not `itemChanged`, and the body of the current answer equals the body of the checked one. Then the submit button is not rendered. Editing brings it back; restoring the checked answer hides it again, with no request.
4. **One rule for all types,** also when a teacher marked a free text, voice recording or photo answer correct.
5. **Banner or unit errors.** The button shows while either is set, whatever the answer.
6. **Hidden submit.** `submit()` returns early while the button is hidden, so Enter in a form with one text input sends nothing.
7. **Stale result.** Marked, not hidden: a muted `previousResult` line is first in the result block; the rest stays in full colour. With the `itemChanged` note, only that note shows.
8. **Focus** after a request whose button is gone stays on the input if it was there, else goes to the wrapper of the result line (`tabIndex={-1}`), never `<body>`. One function serves the send and the retry of the result. No `preventScroll` or `focusUnmoved` change.
9. **Failure texts** keep "could not be sent".
10. **Hidden means not rendered:** not disabled, no reserved space, no empty actions wrapper.
11. **Spec scope.** Only `web-student-content` R4, R5 and R8 are modified. R4 says that "Send" in a scenario of an auto-checked type, of any capability, names the frame's submit button, labelled "Check" ("Sending…" is "Checking…").
12. **Tests.** Rename in the tests of auto-checked types, the negative asserts for "Send" included. Attempts used up (#596) is not designed here.

Details, decided the same way:

13. **Precedence.** Where a scenario of any capability expects the button after a result, R4-S21 wins: it is read with a result that is not right. This covers R3-S15, R6-S8, R7-S3, R9-S7 and the item type specs.
14. **`PUT` 200 with a failed re-read** (R4-S9): the checked pair is the value sent and the result of the `PUT`, which counts as not `itemChanged`. With `correct` no button, only "Try again"; a successful retry puts focus on the result line when the result is right, else on the button. Editing brings the button back and adds the `previousResult` line.
15. **A pending take** (`pending: true`, voice or photo) never equals the checked answer.
16. **No trimming** or other normalisation in the comparison: "go " differs from "go".
17. **One helper** `sameAnswer(entry, a, b)` in its own file under `frontend/src/ui/`, comparing the JSON of `answerBody(value)` (default `{answer: value}`), `undefined` read as `null`. Edits in `AnswerFrame.tsx` stay minimal.
18. **During a send** the old result block stays; the `previousResult` line stays with it.
19. **After "Answer again"** (204) the button is there and takes focus, also after a right answer.
20. **A send in flight** keeps the button shown (R4-S5), also when the answer equals the checked one.

## Research

One angle, a frontend research (frontend-researcher-1): one frontend-only PR. An opt-in flag per teacher-checked entry, one derived "answer equals the checked one" in the answer frame and a focus fallback to the result line are enough; the lesson API has no auto or teacher field and no attempts; restating every item type's scenarios would cost about 1,800 delta lines and block on open PRs, so one naming sentence replaces it.

## What Changes

- The submit button of an auto-checked item reads "Check" ("Checking…"); teacher-checked types keep "Send".
- After a right answer the button is not shown; editing the answer brings it back, restoring it hides it again.
- An edited answer marks the result below it as the result of the previous answer.
- Focus goes to the result line when the button it was on goes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-student-content`: R4 (label, hidden button, naming and precedence rules, focus), R5 (previous-answer line), R8 (scenarios that name the button). No ADDED requirement.

## Impact

Frontend only, one PR. `ui/AnswerFrame`, a new `ui/sameAnswer`, `items/registry.ts` and three entries, `en.json`, `ru.json`, unit and e2e tests. No API, backend, migration or dependency.

## Out of scope

- The attempts-used-up state (#596), per-unit notes on an edited answer (#944), focus scrolling (#700, #1051).
- Restating the item type specs that name "Send".
- The failure texts that say "send".
- A lesson API field for the kind of checking.
