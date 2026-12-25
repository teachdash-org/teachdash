# Tasks

Frontend only: no "Failing tests" section and no test review. Tests and code are reviewed
together at the code gate. Read design.md before the first group. Each new test starts its title
with `[<scenario ID>]`. A slice runs only its own Vitest files and `scripts/frontend-files` on
its changed files (`openspec/workflow.md` "Test runs"); no slice runs e2e.

## 1. Badge and invite actions

- [x] 1.1 `api/teacherStudents.ts`: add `Student.hasPassword?: boolean`, kept only when boolean; proven by new cases (`true`, `false`, missing, non-boolean) in `teacherStudents.test.ts`
- [x] 1.2 `StudentsPage.tsx` and `en.json` / `ru.json` (design.md "Copy"): the "Invite not used" badge after "Just added"; tests in `StudentsPage.test.tsx` for R1-S11, R1-S12, R1-S13
- [x] 1.3 The relabelled link button and the new "Change email" button (disabled while any row request runs); tests for R3-S9 to R3-S13; update the R3-S1 test as design.md "Tests" says

## 2. Change email from a row

- [x] 2.1 Generalise `correcting` to the dialog target of design.md, wire the row's "Change email" (clearing old messages) and the row's fallback focus; tests for R8-S15 to R8-S19, R8-S22, R8-S23
- [x] 2.2 The focus move when a focused "Change email" is removed; tests for R3-S14, R8-S20, R8-S21; verify by the existing R8 and R5 tests of `StudentsPage.test.tsx` staying green

## 3. Wide layout of an invited list and end to end

- [x] 3.1 `DataTable` prop and CSS of D4 and D14, set while any shown student is invited; verify with `scripts/frontend-files check` and `test` on the changed files, a `StudentsPage.test.tsx` assertion that the table has the class only while an invited row is shown, and a look at 1024, 1280 and 1440 in `ru` and `en`
- [x] 3.2 Update `.agents/design/design-code.md` (required by this change): in "Button roles", "Data table", "Layout and screens" and "Tokens/Layout" (the container list), while any shown row is invited the actions line of the Students table applies in Russian at every wide width and in English when the main container is 72rem or less; verify by reading the four places against the CSS
- [x] 3.3 One Playwright test for R1-S14 in `e2e/students.spec.ts` (design.md "Tests"); written, not run; verify with `scripts/frontend-files check` on the file
- [x] 3.4 One Playwright test for `web-client` R40-S4 in `e2e/dataTable.spec.ts` with the opt-in Students table in `e2e/fixtures/dataTable.tsx` and `mountDataTable.ts` (design.md "Tests"); written, not run; verify with `scripts/frontend-files check` on the three files

## 4. Checks and shots

- [x] 4.1 Run `scripts/full-build` once, before the code gate request: Vitest, checks and scenario coverage green at f8417884a; the backend group could not run on this machine (no JDK), its proof is the green backend CI jobs of the same head (this change touches no backend file)
- [ ] 4.2 Take the shots of design.md "Shot list" for the visual review (`.agents/zshots.md`)
- [ ] 4.3 The engineer does the live-check items of design.md "UI design"

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR and sync the specs.
- Mark the PR ready for the final code owner review.
