## Rules for every group

Frontend only. Each group lands its own Vitest tests, one per scenario, the title starting with
`[<scenario ID>]`, and updates the older tests its change makes false. Run only the written or
changed test files and `scripts/frontend-files <check|format|test|late> <file>...` with paths from
the repo root. Every new or changed test is proven able to fail: break the code, see it fail for the
right reason, restore, name the break in the report; for a rule with two halves remove each half.
`en.json` and `ru.json` keys go next to their section, nothing is reordered. e2e specs are written
and updated, never run.

## 1. Mark, preview and import texts

- [x] 1.1 `api/parts.ts`: `hidden` read as `=== true`, `setPartHidden`, `showAllParts`; verify in `frontend/src/api/parts.test.ts` (also a part without `hidden`)
- [x] 1.2 The mark on the part head (`ui/PartOutline.tsx`, `aria-describedby`), in the tree and drawer (`ui/LessonTree.tsx`), and the hidden part always revealed; verify R28-S1 in a new `frontend/src/pages/LessonPageHiddenParts.test.tsx`
- [x] 1.3 Preview leaves hidden parts out with the line (`pages/LessonPreviewPage.tsx`); verify web-content-items R22-S15, S16, S17 in `frontend/src/pages/LessonPreviewPage.test.tsx`
- [x] 1.4 New `imports.pages.notice` and `checkItems` texts; verify web-import R8-S4, R9-S4, R9-S7, R10-S1 in the `ImportPages*.test.tsx` files that hold them, with the notice for a lesson with parts and with none, and both languages

## 2. Show, hide and show all

- [x] 2.1 The head button and its states, merge by id, failures and 404, the pressed button held (`ui/useRevealedParts.ts`) (design.md decisions 2-5); verify R28-S2 to S8, R28-S11 and R29-S5 (R28-S11: the test sets the measured tops itself, answers after more than 500 ms and checks the scroll, so it depends on no font; proven to fail without the compensation and without the new trigger) in `frontend/src/pages/LessonPageHiddenParts.test.tsx` (or a second file if it grows large)
- [x] 2.2 "Show all hidden parts"; verify R29-S1 to S4 there
- [x] 2.3 Data rules; verify R28-S9, R28-S10 and R29-S6 there, each proven able to fail by replacing the list or part with the answer and by taking the delete's "part gone" path
- [x] 2.4 Russian and keyboard; verify R30-S1 and R30-S3 there
- [x] 2.5 Update the older Vitest tests of the lists that gain a button: search `frontend/src` for "Down: ", "Вниз: " and the four-button assertions (`PartDialogs.test.tsx`, which also takes web-content-structure R10-S2; `LessonPage.test.tsx`, `ruPages.test.tsx`, `ui/useRevealedParts.test.tsx` uses its own harness); verify those files pass

## 3. Items of a hidden part

- [x] 3.1 Select mode (`LessonPage.tsx`, `ui/ItemRows.tsx`), homework dialog parts read, move dialog message, its parts read (only `hidden` and `updatedAt`) and the hint of a hidden target (`pages/MoveItemDialog.tsx`); verify R31-S1, S2, S3 and S8 in Vitest. In S2 the expected 409 and 404 texts come from the app's own `refusalReason(...)` for that answer, not from a key: `homeworkDialog.error.hidden` exists only on `main`
- [x] 3.2 Live page: hidden part, counters and panel (design.md decisions 11 and 12; `pages/LessonParts.tsx`, `pages/LiveTeacherPage.tsx`, `pages/liveAnswerCounts.ts`, `pages/LiveStudentAnswers.tsx`, `pages/useLiveAnswers.ts`); verify R31-S4 and S5 in Vitest beside the `LiveTeacher*.test.tsx` files, S5 in both runs. The third run of R31-S6 is written with 3.3; its breaks: render the panel's summary with nothing counted ("Answered: 0 of 0" appears), and let `answer-saved` read then (a read is sent)
- [x] 3.3 Refused follow and focus (`pages/useLiveFollow.ts`, `pages/useLessonPreview.ts`); verify R31-S6, S7 and web-live-lesson R10-S24, and that the other web-live-lesson R10 tests still pass

## 4. e2e specs and shots

- [x] 4.1 Read every tab-order and button list in `frontend/e2e/parts.spec.ts`, `partsPhone.spec.ts`, `items.spec.ts` and `lessonMarks.spec.ts` (R9-S14, S15, S16, S17, S21, S23, S33, S50, R20-S24) and add the new button where it stands now; search `frontend/e2e` for other lists and texts of these screens; verify by reading each once more: it waits for the state it reads, no macOS fonts or focus, all 3 projects
- [x] 4.2 Write e2e checks for R30-S2 (360 px), R30-S4 (1024 px touch drawer) in the parts specs, and update `importDraft.spec.ts` where the import texts are read (`lessonPreview.spec.ts` not needed: it reads no text that changed and seeds no hidden part, so the new preview line is never shown there; R22-S15 to S17 are in Vitest); verify by reading, not running
- [x] 4.3 Final shots of the design.md shot list, with the "before" shot from `main`; verify the files exist and match the list

## Workflow follow-up

- Before the code gate: `git fetch`, `git merge-tree --write-tree HEAD origin/main`, look at open PRs, one `scripts/full-build` (with the scenario coverage check).
- Look at #1326 three times: before the code gate request, at the archive and right before the merge (D20). Merged: `web-live-lesson` R2 gets the exception for hidden parts in this change. Still open at the archive: R2 stays, and one comment goes to its issue #1247 with `scripts/flow/issue-comment`.
- Code review gate; the texts of design.md "Decisions to check" go to the PR block.
- Archive in the same PR. No scenario title becomes false, so none needs a retitle. The archive also updates the Purpose of `web-content-structure` (showing and hiding parts, and how hidden parts are treated where items are picked or followed); `web-content-items` Purpose names the preview's hidden parts if it describes the preview.
- Mark the PR ready for the final code owner review.
