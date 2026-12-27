# Tasks

Frontend only. Every group leaves its tests green. A group runs only the Vitest files it wrote or
changed, and `scripts/frontend-files <check|format|test|late> <file>...` on its changed files. Every
new or changed test is proven able to fail: break the code it covers, see it fail for the right
reason, restore, and name the break in the report. No e2e run. Before the first group, compare the
open PRs again (`gh pr list`); in `StudentLivePage.tsx` and `StudentLessonPage.tsx` keep the edits
minimal because of #1349.

## 1. The order helper and the failed retry (case 7)

- [ ] 1.1 Add `pages/readOrder.ts` (`next`, `take`, `appliedSince`) with `pages/readOrder.test.ts`;
  verify an older start is refused after a newer one is taken
- [ ] 1.2 Use it in `StudentHomeworkDoPage.tsx` for loads and reads, a failed retry other than 404
  keeping the page when a read was applied since it started; add the tests
  `[web-homework/R14-S15]` to `StudentHomeworkDoPage.test.tsx` and verify the file passes, R13-S33
  and the send and retry runs unchanged

## 2. The answer store, loads numbered

- [ ] 2.1 Add `pages/answerStore.ts` (design "Shape" and "Order rules") with
  `pages/answerStore.test.ts`; verify the cases: older read refused, read after a write applied, same
  and older `submittedAt` add no `sent` and still move `at`, a `sent` that a later read lacks raises
  `dropped`
- [ ] 2.2 Keep the answers of `useStudentLesson.ts` in the store and number its loads; frames still
  get `stored`; verify `StudentLessonPage.test.tsx` and `StudentLivePage.test.tsx` pass unchanged

## 3. The frame renders the record (cases 1 to 4)

- [ ] 3.1 `AnswerFrame.tsx` takes `record` (design "What goes, what stays"), and the frame test
  harnesses (`AnswerFrame.test.tsx`, `items/photo-answer/Upload.test.tsx`,
  `items/gapFill/Marks.test.tsx`) hold the real store; change the frame tests as design "Tests" says,
  including the `HOMEWORK_LOCKED` run (A6) and the new `focusInDetails` run with focus outside the
  frame (A7); verify the three files pass
- [ ] 3.2 Wire writes, removals and own reads through the store in `StudentLivePage.tsx` and remove
  its `saves`, `removedSaves`, `removed`, `applies`, `appliedAnswers` and `writes`; add the tests
  `[web-live-lesson/R6-S25]` to `[web-live-lesson/R6-S30]`, and a `[web-live-lesson/R6-S11]` run where a
  re-read sent before the own read and applied while it ran leaves the own read taken; verify
  `StudentLivePage.test.tsx` passes with the existing R6 assertions unchanged
- [ ] 3.3 Wire the homework frames through the store in `StudentHomeworkDoPage.tsx` (the frame takes
  no read itself); add `[web-homework/R13-S36]` and `[web-homework/R13-S37]`; verify the page tests
- [ ] 3.4 Wire `StudentLessonParts.tsx` and `StudentLessonPage.tsx`; add
  `[web-student-content/R4-S29]` and `[web-student-content/R4-S30]`; verify
  `StudentLessonPage.test.tsx`
- [ ] 3.5 Search `frontend/src` and `frontend/e2e` for tests and mocks of the changed behaviour (a
  `PUT` mock followed by a list without the entry, `removedSave`, "an own read overtaken") and update
  mocks, never assertions; read `studentLesson.spec.ts`, `answerButton.spec.ts`, `liveLesson.spec.ts`
  and `studentHomeworkDo.spec.ts` and update what the change breaks: each waits for the state it reads,
  depends on no macOS font or focus, and works on all 3 projects

## 4. Answers from another device, deleted files, a blank send

- [ ] 4.1 Move the baseline on an external save, with the A10 and `itemChanged` rules; add
  `[web-live-lesson/R6-S31]` and `[web-homework/R13-S35]`; verify both page test files, R13-S27 and
  R6-S12 unchanged
- [ ] 4.2 Pass the dropped and the kept answers to the `View` (`items/registry.ts` `RemovedProps`,
  `items/photo-answer/usePhotoList.ts`); add `[web-live-lesson/R6-S32]`, with a test that a kept photo
  stays; verify it and `items/voice-recording/Review.test.tsx`
- [ ] 4.3 Treat a `PUT` with `submittedAt: null` as nothing stored; add `[web-live-lesson/R6-S33]`; give
  the page mocks of a stored `PUT` 200 a `submittedAt` (the R4-S9 runs among them) with every
  assertion unchanged; verify the four page and frame test files

## 5. Integration

- [ ] 5.1 Compare `StudentLivePage.tsx` and `StudentLessonPage.tsx` with #1349 again, then run
  `scripts/full-build` and verify it is green, the scenario coverage check included
- [ ] 5.2 Write the live-check block of design "UI design" for the PR and verify every item has its
  route, account and state

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR; update a capability's Purpose only if its scope grew (none is
  expected to).
- Mark the PR ready for the final code owner review.
