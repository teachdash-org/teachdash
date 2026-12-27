# Tasks

Frontend only. Every group leaves its tests green. A group runs only the Vitest files it wrote or
changed, and `scripts/frontend-files <check|format|test|late> <file>...` on its changed files. Every
new or changed test is proven able to fail: break the code it covers, see it fail for the right
reason, restore, and name the break in the report. No e2e run. Before the first group, compare the
open PRs again (`gh pr list`); in `StudentLivePage.tsx` and `StudentLessonPage.tsx` keep the edits
minimal because of #1349.

## 1. The order helper and the failed retry (case 7)

- [x] 1.1 Add `pages/readOrder.ts` (`next`, `take`, `appliedSince`) with `pages/readOrder.test.ts`;
  verify an older start is refused after a newer one is taken
- [x] 1.2 Use it in `StudentHomeworkDoPage.tsx` for loads and reads, a failed retry other than 404
  keeping the page when a read was applied since it started; add the tests
  `[web-homework/R14-S15]` to `StudentHomeworkDoPage.test.tsx` and verify the file passes, R13-S33
  and the send and retry runs unchanged

## 2. The answer store, loads numbered

- [x] 2.1 Add `pages/answerStore.ts` (design "Shape" and "Order rules") with
  `pages/answerStore.test.ts`; verify the cases: older read refused, read after a write applied, same
  and older `submittedAt` add no `sent` and still move `at`, a `sent` that a later read lacks raises
  `dropped`, and `sent` added when the only read with that `submittedAt` started before the send (A18)
- [x] 2.2 Keep the answers of `useStudentLesson.ts` in the store and number its loads; frames still
  get `stored`; verify `StudentLessonPage.test.tsx` and `StudentLivePage.test.tsx` pass unchanged

## 3. The frame renders the record (cases 1 to 4)

- [x] 3.1 `AnswerFrame.tsx` takes `record` (design "What goes, what stays"), and the frame test
  harnesses (`AnswerFrame.test.tsx`, `items/photo-answer/Upload.test.tsx`,
  `items/gapFill/Marks.test.tsx`: not needed: it renders the `View` alone, with no frame) hold the real store; change the frame tests as design "Tests" says,
  including the `HOMEWORK_LOCKED` run (A6) and the new `focusInDetails` run with focus outside the
  frame (A7); verify the three files pass
- [x] 3.2 Wire writes, removals and own reads through the store in `StudentLivePage.tsx` and remove
  its `saves`, `removedSaves`, `removed`, `applies`, `appliedAnswers` and `writes`, with the refused
  item of A20 and the announcement after a failed own read (A18); add the tests
  `[web-live-lesson/R6-S25]` to `[web-live-lesson/R6-S30]` and `[web-live-lesson/R6-S35]`, and a `[web-live-lesson/R6-S11]` run where a
  re-read sent before the own read and applied while it ran leaves the own read taken; verify
  `StudentLivePage.test.tsx` passes with the existing R6 assertions unchanged
- [x] 3.3 Wire the homework frames through the store in `StudentHomeworkDoPage.tsx` (the frame takes
  no read itself), with the question-heading focus of A21; add `[web-homework/R13-S36]`,
  `[web-homework/R13-S37]` and `[web-homework/R13-S38]` to `StudentHomeworkDoPage.test.tsx`; verify
  it passes with the existing focus assertions unchanged
- [x] 3.4 Wire `StudentLessonParts.tsx` and `StudentLessonPage.tsx`; add
  `[web-student-content/R4-S29]`, `[web-student-content/R4-S30]` and
  `[web-student-content/R4-S32]`; verify
  `StudentLessonPage.test.tsx`
- [x] 3.5 Search `frontend/src` and `frontend/e2e` for tests and mocks of the changed behaviour (a
  `PUT` mock followed by a list without the entry, `removedSave`, "an own read overtaken") and update
  mocks, never assertions; read `studentLesson.spec.ts`, `answerButton.spec.ts`, `liveLesson.spec.ts`
  and `studentHomeworkDo.spec.ts` and update what the change breaks: each waits for the state it reads,
  depends on no macOS font or focus, and works on all 3 projects

## 4. A remount during a send

- [x] 4.1 Add `sending` and `ended` to `pages/answerStore.ts` (design "A send and its end"); verify
  in `pages/answerStore.test.ts`: a send ends on every path, a second send is refused while one is
  pending, an end or a 200 of a cleared store writes nothing, and `sending` holds `dropped` and the
  earlier `sent` of its start (the earlier one cleared by a read that clears `sent`)
- [x] 4.2 Take the busy state and the start value from the record in `ui/AnswerFrame.tsx` and show the
  end from `ended`; add `[web-live-lesson/R6-S34]` to `StudentLivePage.test.tsx` and
  `[web-student-content/R4-S31]` to `StudentLessonPage.test.tsx`; verify both files and
  `ui/AnswerFrame.test.tsx`; add an `ui/AnswerFrame.test.tsx` case that with the own read held the item is no longer unsaved
- [x] 4.3 Keep a reset or later save at the end of a send (A26): add `[web-live-lesson/R6-S36]` to
  `StudentLivePage.test.tsx` and verify R6-S27 and R6-S28 still pass
- [x] 4.4 Reset the field after a failed send on a homework that no longer takes answers (A25), with
  its own prop from `StudentHomeworkDoPage.tsx`; add `[web-homework/R14-S16]` to
  `StudentHomeworkDoPage.test.tsx`; verify it, R13-S10, R13-S11 and R6-S6 unchanged
- [x] 4.5 Keep the earlier details block during a resend and run the unit-error fallback in a
  remounted frame with no focus move (A26); add one `ui/AnswerFrame.test.tsx` case for each and verify
  the file
- [x] 4.6 Pass `unstored` to the voice `View` (A27, `items/registry.ts`,
  `items/voice-recording/View.tsx`); add an `ui/AnswerFrame.test.tsx` case: no recorder note while the
  take is pending or after a failed `PUT`, the note after a 200; verify it and
  `items/voice-recording/Review.test.tsx`

## 5. Answers from another device, deleted files, a blank send

- [x] 5.1 Move the baseline on an external save, with the A10 and `itemChanged` rules; add
  `[web-live-lesson/R6-S31]` and `[web-homework/R13-S35]`; verify both page test files, R13-S27 and
  R6-S12 unchanged and R6-S36 unchanged
- [x] 5.2 Pass the dropped and the kept answers and `replaced` to the `View` (`items/registry.ts`
  `RemovedProps`, `items/photo-answer/usePhotoList.ts`, `items/voice-recording/View.tsx`); add
  `[web-live-lesson/R6-S32]`, with a test that a kept photo stays; verify it and
  `items/voice-recording/Review.test.tsx`
- [x] 5.3 A `PUT` with `submittedAt: null` as nothing stored: no production change needed, the
  store of 2.1 returns early (no `sent`, no `told`), the end takes the value and announces nothing;
  add `[web-live-lesson/R6-S33]`. The page mocks of a stored `PUT` 200: not needed, those with a
  listed entry already carry its `submittedAt` (groups 3 and 4, C27)
- [x] 5.4 Skip the blank send of A19 in `ui/AnswerFrame.tsx`; add `[web-homework/R13-S39]` to
  `StudentHomeworkDoPage.test.tsx` and an `AnswerFrame.test.tsx` case that an emptied answer is sent;
  verify both files and R4-S4 unchanged

## 6. Integration

- [ ] 6.1 Compare `StudentLivePage.tsx` and `StudentLessonPage.tsx` with #1349 again, then run
  `scripts/full-build` and verify it is green, the scenario coverage check included
- [ ] 6.2 Write the live-check block of design "UI design" for the PR and verify every item has its
  route, account and state

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR; update a capability's Purpose only if its scope grew (none is
  expected to).
- Mark the PR ready for the final code owner review.
