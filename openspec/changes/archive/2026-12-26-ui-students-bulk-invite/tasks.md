# Tasks

Frontend only: no "Failing tests" section and no test review. Tests and code are reviewed
together at the code gate. Read design.md before the first group. Each new test starts its title
with `[<scenario ID>]`, one per scenario. A slice runs only its own Vitest files and
`scripts/frontend-files` on its changed files (`openspec/workflow.md` "Test runs"); e2e specs are
written, linted and type-checked, never run. Each new Vitest test is proven able to fail
(constitution section 2).

## 1. Header button, dialog form and sending (frontend)

- [x] 1.1 `bulkStudents.ts` (design.md "Decisions"): lines, names, emails, problems and the 30 count; verify with `bulkStudents.test.ts`: every separator form (also `<` with no space and CR LF line ends), name cleaning with the quote pair, blank lines and line numbers, duplicates ignoring case, one problem per line, 30 and 31 lines
- [x] 1.2 `api/teacherStudents.ts`: `addStudentsBulk` and its reader, which drops link strings; verify with cases in `teacherStudents.test.ts` for both modes, created entries with neither, failed entries and each broken answer (too few entries, repeated or out-of-range `index` included)
- [x] 1.3 Take the "before" crop of the header for shot 5 (`.agents/zshots.md`) first. Then the "Add several" button, `pages/AddStudentsDialog.tsx` with the form, checks and submit, and the `students.bulk` keys in `en.json` and `ru.json` (design.md "Copy"); tests in `pages/StudentsBulk.test.tsx` for R9-S1 to R9-S15 (R9-S13 with the language list loading and failed); add the new dialog to the `FORMS` of `pages/timeZoneField.test.tsx` (the `[web-client/R2-S6]` and `[web-client/R2-S12]` tests) and an "Add several students" case of `[web-client/R2-S11]` to `frontend/e2e/timeZone.spec.ts` (linted and type-checked, not run)
- [x] 1.4 The busy state and the refused or lost answers in the form, with the list reload of M16; tests for R10-S1, R10-S2 and R10-S13 to R10-S17
- [x] 1.5 Header order: extend the R4-S1 test in `StudentsJoinLink.test.tsx`; update the Tab order and overlap check in `e2e/studentsJoinLink.spec.ts` and the Tab stops in `e2e/studentsHomework.spec.ts` (design.md "Files and existing tests to edit"); verify with `scripts/frontend-files check` on the three files and `test` on the Vitest file

## 2. Result view and the list after it (frontend)

- [x] 2.1 `Dialog` `titleRef`, the result view and its table in `src/ui`, "Add the failed lines again" and Close; tests for R10-S3 to R10-S8 (R10-S6 with the created entries with neither link nor `mailedTo`), R10-S18 and R9-S17; the existing `Dialog` tests stay green
- [x] 2.2 `StudentsPage.tsx`: the list of pinned ids and the bulk handler; tests for R10-S9 to R10-S12 and the list reload and kept messages of R10-S6; the existing tests of `StudentsPage.test.tsx` stay green
- [x] 2.3 `e2e/studentsBulk.spec.ts`: R10-S19 against the real stack in `response` mode (three students from a paste), and the 360 px checks R9-S16 (12 failing lines) and R10-S20 in `en` and `ru`; written, not run; verify with `scripts/frontend-files check` on the file
- [x] 2.4 `.agents/design/design-code.md`: update only the sentences this change makes false, in "Page header" (the quiet buttons beside "Add student") and "Data table" (the pinned "Just added" rows); verify by reading the diff

## 3. Checks and shots

- [x] 3.1 Take the final shots of design.md "Shot list" for the visual review (`.agents/zshots.md`)
- [x] 3.2 Run `scripts/full-build` once, before the code gate request: Vitest, checks and scenario coverage green; the backend group cannot run on this machine (no JDK), so the script ends FAILED and the backend proof is CI (no backend file changed)
- [ ] 3.3 The engineer does the live-check items of design.md "UI design"

## Workflow follow-up

- Code review gate: code and visual review of the whole diff.
- Archive the change in the same PR and sync the `web-teacher-students` and `web-client` specs.
- Mark the PR ready for the final code owner review.
