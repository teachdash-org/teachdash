# Tasks

Frontend only: no "Failing tests" section and no test review. Tests and code are reviewed together
at the code gate. Read design.md before the first group. Each new test starts its title with
`[<scenario ID>]`, one per scenario. A slice runs only its own Vitest files and
`scripts/frontend-files` on its changed files (`openspec/workflow.md` "Test runs"); Vitest runs as
"Run rule: Vitest only through the machine lock" in
`.agents/reports/ui-teacher-students-search/clarify.md` says. e2e specs are written, linted and
type-checked, never run. Each new Vitest test is proven able to fail (constitution section 2).
`StudentsPage.test.tsx` is very large: read it by search. A changed existing test that would check
less than its scenario is a `QUESTION`, not a change.

## 1. Search, pager and states (frontend)

- [x] 1.1 `api/teacherStudents.ts`: `listStudentsPage`; verify with cases in `teacherStudents.test.ts` for the query parameters and a body that is not a page
- [x] 1.2 `pages/useVocabularyList.ts`: the three options of design.md "Decisions"; verify that the vocabulary and import list tests stay green
- [x] 1.3 Take the "before" shot of design.md "Shot list" first. Then `StudentsPage.tsx` on the hook with `SearchField`, the pagers, the count, the empty, no-match, loading and error states, the homework total rule, and the `students.search` keys and new `students.empty` in `en.json` and `ru.json`; tests for R11-S1 to R11-S13, R11-S16 to R11-S20 and R11-S31 in a new `pages/StudentsSearch.test.tsx`
- [x] 1.4 Update the existing tests this breaks: replace "A two-page student list shows every row" with the paged behaviour and fix mocks that depend on the full list; verify with the `pages/Students*.test.tsx` files green
- [x] 1.5 `.agents/design/design-code.md` (Data table): the "Search and paging ship on ..." sentence, and the matching "Search field, pager, live status" row of `.agents/design/index.md`, name the teacher Students page too; those lines only

## 2. Pinned students, removal, messages and Tab order (frontend)

- [x] 2.1 The pin with its lookups; tests for R11-S21 to R11-S25, R11-S29 and R11-S32
- [x] 2.2 Removal (count lowered only for a row in `items`, never below 0; last page; failed reload), messages on a view change, late row answers in `onLink`/`rowMessages` with their focus rule (also browser Back with focus on a row control) and the corrected address; tests for R11-S26 to R11-S28, R11-S30 and R11-S33
- [x] 2.3 Tab order: test for R11-S15; add the search field to the Tab stops in the tests of R3-S12 and R7-S3, and in the walks of R2-S1 and R6-S2 where they break; keep R1-S4 and R1-S5 (focus on the h1)
- [x] 2.4 Search `frontend/e2e` and `frontend/src` for older tests and texts of the full list, the Tab order and `students.empty`, and update them; add the phone check R11-S14 to `frontend/e2e/students.spec.ts` (written, not run); verify with `scripts/frontend-files check` on the changed files

## 3. Checks and shots

- [x] 3.1 Take the final screenshot set of design.md "Shot list" for the visual review (`.agents/zshots.md`)
- [x] 3.2 Run `scripts/full-build` once, before the code gate request, and record the result: red on a5a767455 in exactly one test, `web-auth` R6-S6 in `src/auth/sessionEnded.test.tsx` (code-gate-reviewer F2), everything else ok; fixed in the fix round; CI on the PR was green on f0f480bba, eead2792c and c99b57535; no second local full build
- [x] 3.3 PR-level reviews of the whole diff: `code-gate-reviewer` and `visual-reviewer`; their findings are fixed or recorded

## Workflow follow-up

- Code review gate: code and visual review of the whole diff.
- The live-check items of design.md "UI design" are for the engineer.
- Archive the change in the same PR and sync the `web-teacher-students` spec.
- Mark the PR ready for the final code owner review.
