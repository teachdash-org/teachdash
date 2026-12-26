# Tasks

Frontend only: no "Failing tests" section and no test review; the gates are spec, code and
archived. Read design.md before the first group. Each new test starts its title with
`[<scenario ID>]`. A slice runs only its own Vitest files and `scripts/frontend-files` on its
changed files (`openspec/workflow.md` "Test runs"). The e2e specs are written, linted and
type-checked, not run. Each new or changed Vitest test is proven able to fail (constitution
section 2). Existing tests to change, and how strong they stay: design.md "Existing tests to
change".

## 1. Shared parts and text (frontend)

- [x] 1.1 Take the "before" shot of design.md "Shot list" (`.agents/zshots.md`) before any UI edit; verify the file exists under `frontend/screenshots/ui-row-action-messages/before/`
- [x] 1.2 The `src/ui` width wrapper for a row message (`--content-width`); verify with a unit test of its rendering and `scripts/frontend-files check`
- [x] 1.3 The two texts of design.md "Copy" in `en.json` and `ru.json`; change the literals in `api/client.test.ts` (R2-S4, add the `ru` one to R2-S5) and `ui/SearchField.test.tsx`; verify those two files pass, and test admin R6-S1 in `pages/AdminTeachersPage.test.tsx`
- [x] 1.4 `ui/MailedLinkNotice.tsx`: "Try again" disabled while another request runs (D11); verify the existing `ui/MailedLinkNotice.test.tsx` passes (R8-S20 and R6-S28 are page scenarios, proven in 3.3 and 4.1)

## 2. `/admin` messages (frontend)

- [x] 2.1 Per-row and no-row messages in `pages/AdminTeachersPage.tsx`, in the follow row above the box or notice, `follow` undefined when empty; verify with tests for R4-S19, S21, S22, S23, S30 in `pages/AdminTeachersPage.test.tsx`
- [x] 2.2 Change the existing R4-S10 table (a row-failure kind, 500, in `KINDS`/`staleBackend`; same-row press for the row alert, another row's press keeps it, the above-list alerts still go), R9-S13 and R11-S2 in `pages/AdminStudentLookup.test.tsx`; verify both files pass

## 3. `/admin` focus and notice (frontend)

- [x] 3.1 The focus targets of D7 in `pages/AdminTeachersPage.tsx`; verify with tests for R4-S24 to S28 and S31, including the two-rows run of S24 and the row-gone runs (focus lost and focus moved runs; drop focus by hand, jsdom keeps it on a disabled button)
- [x] 3.2 Both resends use `focusUnmoved` (D10); delete the local `NoticeSlot` and import `ui/NoticeSlot.tsx`, updating its comment (D9); verify with a test for R8-S21 (teacher and found student, focus on `<main>`) and the existing R8-S13 tests green
- [x] 3.3 Test R8-S20 in the page tests, the teacher's run in `pages/AdminTeachersPage.test.tsx` and the found student's in `pages/AdminStudentLookup.test.tsx`; run both and `ui/MailedLinkNotice.test.tsx` and verify they pass

## 4. `/teacher/students` (frontend)

- [ ] 4.1 Per-row and no-row messages in `pages/StudentsPage.tsx`, in the follow row above the box or notice; verify with tests for R3-S15, S17, S18, S19, S22 and R6-S28 in `pages/StudentsPage.test.tsx`, the place assertions added to R3-S7 and R6-S22 to S24, and R5-S12 green
- [ ] 4.2 Focus after a failed link request, to "Add student" when the reload dropped the row after any failure; verify with a test for R3-S20

## 5. Browser specs (frontend)

- [ ] 5.1 `e2e/adminTeachers.spec.ts`: R4-S20 (the pressed button's `boundingBox()` before the press and after the message, also with an older message in the first row, at 1280 and 360) and R4-S29 (360, `en` and `ru`, no horizontal scroll); verify with `scripts/frontend-files check` on the file
- [ ] 5.2 `e2e/students.spec.ts`: R3-S16 and R3-S21, the same way; verify with `scripts/frontend-files check` on the file
- [ ] 5.3 `e2e/errorBanner.spec.ts` R31-S12, students block: replace the `getByRole('alert').first()` comparison, which would now compare the reload banner with itself, by the row alert found by `en.errors.INTERNAL_ERROR`, asserted in the table after the student's row and below the reload banner, which is outside the table; `e2e/adminDialogs.spec.ts` R32-S6: assert the alert in the teacher's row. Verify with `scripts/frontend-files check` on both files

## 6. Shots and live checks (frontend)

- [ ] 6.1 Take the final shots of design.md "Shot list" (`.agents/zshots.md`); verify the files exist
- [ ] 6.2 Do the live-check items of design.md that a browser on the development machine can do and record the result; the screen reader and Safari ones not done are left to the PR "Live check" block

## Workflow follow-up

- Spec gate before group 1.
- `scripts/full-build` once, before the code gate request.
- Code gate: code and visual review of the whole diff.
- Archive the change in the same PR and sync the `web-admin-teachers`, `web-teacher-students` and `web-client` specs; archived gate.
- Mark the PR ready for the final code owner review.
