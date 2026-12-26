# Tasks

Frontend only: no "Failing tests" section and no test review; the gates are spec, code and
archived. Read design.md before the first group. Each new test starts its title with
`[<scenario ID>]`, one per scenario. A slice runs only its own Vitest files and
`scripts/frontend-files` on its changed files (`openspec/workflow.md` "Test runs"). The e2e spec
is written, linted and type-checked, never run by an agent. Each new or changed Vitest test is
proven able to fail (constitution section 2). The list, toolbar and row messages are not moved or
restyled (#931).

## 1. Lookup and the student's details (frontend)

- [x] 1.1 Take the "before" shot of `/admin` (`.agents/zshots.md`) before any UI edit
- [x] 1.2 `lookupStudent(email)` with its answer check in `api/adminTeachers.ts`; `ui/DetailList`, the `first` variant of `Section`; verify by the tests of 1.3
- [x] 1.3 `pages/StudentLookup.tsx` on `AdminTeachersPage` with the form, result and states of R9, and the `studentLookup` keys of R9 in `en.json` and `ru.json` (design.md "Copy"); add `studentLookup.searching` to `BUSY_KEYS` in `i18n/busyLabels.test.ts`; verify with tests for R9-S1 to R9-S13 in `pages/AdminStudentLookup.test.tsx` (completed later: the Teacher row parts of R9-S2, R9-S4 and R9-S10 and the teacher link of R9-S12 in 2.1; the box part of R9-S10 in 3.2)
- [x] 1.4 Edit the existing test at `pages/AdminTeachersPage.test.tsx` line 1452 as design.md "Files and existing tests to edit" says (the only change to it); verify that the whole file passes and that the count still fails with a second link field
- [x] 1.5 `e2e/adminStudentLookup.spec.ts`: R9-S14; verify with `scripts/frontend-files check` on the file
- [x] 1.6 In `e2e/skeleton.spec.ts` `expectFitsPhoneScreen`, query `getByRole('heading', { level: 1 })` (design.md "Files and existing tests to edit"); verify with `scripts/frontend-files check` on the file

## 2. The student's teacher (frontend)

- [x] 2.1 `listStudentTeachers(id)` in `api/adminTeachers.ts` and the Teacher row with its link, empty, loading, error and retry states, with its keys; complete the Teacher row parts of R9-S2, R9-S4, R9-S10 and R9-S12; verify with tests for R10-S1 to R10-S6 (completed later: "Send password link" in R10-S1 and R10-S3 in 3.1, the focus of R10-S4 in 3.2)

## 3. The password link (frontend)

- [x] 3.1 "Send password link" and the student's box inside the section, on the page's one `shownLink` state, with its keys; add `studentLookup.sending` to `BUSY_KEYS`; complete the "Send password link" parts of R10-S1 and R10-S3; verify with tests for R11-S1 to R11-S6 (the "Close" run of R11-S4 and the alert runs of R11-S2 included)
- [x] 3.2 "Send again" for a student, every error of the button and of the resend, unshowable links and late answers, and "Wrong address?" disabled while a student's request runs; complete the R9-S10 and R10-S4 tests; verify with tests for R11-S7 to R11-S14 and R11-S17 and the existing tests of `pages/AdminTeachersPage.test.tsx` green
- [x] 3.3 Add R11-S15 (real stack) and R11-S16 (360 px, `en` and `ru`) to `e2e/adminStudentLookup.spec.ts`; verify with `scripts/frontend-files check` on the file

## 4. Checks and shots

- [x] 4.1 Take the final shots of design.md "Shot list" for the visual review (`.agents/zshots.md`)
- [x] 4.2 The live-check items of design.md "UI design" that a browser on the development machine can do are done and their result recorded; the screen reader item is not done (no screen reader in the run) and is left to the PR "Live check" block
- [ ] 4.3 Run `scripts/full-build` once, before the code gate request: Vitest, checks and scenario coverage green (run twice; those are green, the backend half cannot start without a JDK on this machine, so the task stays unticked: D21)

## Workflow follow-up

- Spec gate before group 1.
- Code gate: code and visual review of the whole diff.
- Archive the change in the same PR and sync the `web-admin-teachers` and `web-client` specs; archived gate.
- Mark the PR ready for the final code owner review.
