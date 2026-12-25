# Tasks

Every test carries "[<scenario ID>]" at the start of its title. Vitest runs use
`--maxWorkers=4` while another clone runs tests. Playwright in a slice runs only the spec
files of the changed pages, on desktop-chromium, phone-chrome and phone-safari, against a
freshly built stack (`design.md`, "Run load rules").

## 1. Navigation and the list (frontend/)

- [x] 1.1 Add `web-vocabulary` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`; proven by the script listing the new IDs as looked up in frontend tests
- [x] 1.2 `api/vocabulary.ts`: the list read with response checking, covered by its unit tests
- [x] 1.3 The student rail item (`book`, `rail.dictionary`) and the route. Change the existing tests listed in `design.md` "Changed existing tests" without removing a check. Vitest: [web-client/R36-S1], [web-client/R36-S2], [web-client/R47-S4], [web-student-teachers/R1-S1], [web-client/R36-S11] (a new run on `/student/vocabulary`). Playwright: [web-client/R36-S2], [web-client/R36-S12], [web-client/R36-S24] (with a student run), [web-client/R36-S26], [web-client/R36-S29], [web-client/R36-S34] (real stack), [web-homework/R12-S4], [web-homework/R12-S5]; the bar lists in the tests of [web-student-content/R1-S8] and [web-student-teachers/R1-S6]
- [x] 1.4 `ui/listQuery.ts` (moved from `AdminTeachersPage`, whose tests stay unchanged and green), `useVocabularyList`, `DataTable` `hideHead`, the group heading, the row detail, `VocabularyPage` with search, pager and states, and the `en` and `ru` strings of the list. Vitest: [web-vocabulary/R1-S1], [web-vocabulary/R1-S3], [web-vocabulary/R1-S4], [web-vocabulary/R1-S5], [web-vocabulary/R1-S6], [web-vocabulary/R1-S7], [web-vocabulary/R1-S10], [web-vocabulary/R1-S11], [web-vocabulary/R1-S12], [web-vocabulary/R1-S13], [web-vocabulary/R1-S14], [web-vocabulary/R1-S15], [web-vocabulary/R1-S17], [web-vocabulary/R1-S18], [web-vocabulary/R1-S19]. The list scenarios that also need "Add word" or the row buttons are named in the slice that builds them
- [x] 1.5 The other scenarios of the modified requirements keep their tests unchanged and green, among them Vitest [web-homework/R11-S12], [web-student-content/R1-S10], [web-student-content/R2-S15], [web-student-content/R3-S15] (their rail run satisfies the new wording)

Slice run: Vitest for the frame, "More" menu, vocabulary, admin teachers, student teachers,
homework, course, lesson and copy tests; Playwright for `rail`,
`studentHomework`, `studentCourses`, `studentTeachers` and `adminTeachers` specs;
`npm run lint`, `npm run build` and `scripts/check-scenario-coverage.sh` (the IDs of slices
2 and 3 are still pending).

## 2. Adding a word (frontend/)

- [x] 2.1 `api/vocabulary.ts`: the create call and its refusals; the page reads the courses with `listMyCourses`; "Add word" with its states. Vitest: [web-vocabulary/R1-S16], [web-vocabulary/R2-S2], [web-vocabulary/R2-S3], [web-vocabulary/R2-S15]
- [x] 2.2 The add dialog in `pages/VocabularyDialogs.tsx` with its strings and the `errors.*` keys. Vitest: [web-vocabulary/R2-S4], [web-vocabulary/R2-S5], [web-vocabulary/R2-S6], [web-vocabulary/R2-S7], [web-vocabulary/R2-S8], [web-vocabulary/R2-S9], [web-vocabulary/R2-S10], [web-vocabulary/R2-S11], [web-vocabulary/R2-S12], [web-vocabulary/R2-S13], [web-vocabulary/R2-S14]

Slice run: Vitest for the vocabulary and copy tests; lint, build and coverage.

## 3. Editing and deleting (frontend/)

- [x] 3.1 `api/vocabulary.ts`: update and delete; the row buttons and the edit dialog. Vitest: [web-vocabulary/R1-S2], [web-vocabulary/R1-S9], [web-vocabulary/R2-S1], [web-vocabulary/R3-S1], [web-vocabulary/R3-S2], [web-vocabulary/R3-S3], [web-vocabulary/R3-S4], [web-vocabulary/R3-S5], [web-vocabulary/R3-S10], [web-vocabulary/R3-S12]
- [x] 3.2 The delete dialog (`DeleteDialog`), focus, gone handling and the page messages. Vitest: [web-vocabulary/R3-S6], [web-vocabulary/R3-S7], [web-vocabulary/R3-S8], [web-vocabulary/R3-S9], [web-vocabulary/R3-S11], [web-vocabulary/R3-S13], [web-vocabulary/R3-S15], [web-vocabulary/R3-S16], [web-vocabulary/R3-S17]
- [x] 3.3 Playwright (`e2e/vocabulary.spec.ts`, real backend, `seedStudent` with a target language): [web-vocabulary/R1-S8], [web-vocabulary/R3-S14]

Slice run: Vitest for the vocabulary and copy tests; Playwright for the `vocabulary` spec;
lint, build and coverage (no pending ID left).

## 4. Checks of the whole change

- [x] 4.1 If `git merge-tree` shows a conflict with `origin/main`, merge it in with a plain merge commit (no rebase, no force-push)
- [x] 4.2 The full suite on all 3 projects on GitHub Actions, started by the main agent at the code gate. Run 51691653212 on f19ad6153 was not green: 4361 passed, 4 failed (`lessonMarks` R20-S13 on all 3 projects, `itemAudio` R3-S4 on phone-safari). The same tests fail the same way on `main` at b7d33653d, without this change, and #1078 fixed them on `main`. A local trial merge with `main` bd01b7aa6 passed: Vitest 5952, 11 e2e files 551, 0 failed; the full suite was not run again
- [x] 4.3 Final shots of the shot list (`design.md`), by `.agents/zshots.md`
- [x] 4.4 PR "Live check" block from the live-check items, with `scripts/flow/pr-block live-check`
- [x] 4.5 PR-level reviews: visual review of the shots and live-check items; the `design-code.md` text of `design.md` goes into the PR block "Decisions to check"

## Workflow follow-up

- [x] 5.1 Code review gate
- [x] 5.2 Archive the change in the same PR: check the Purpose of each capability whose scope grew (`web-vocabulary` new, taken from its delta; the modified capabilities gain no scope), and correct by hand in `openspec/specs/` the headings of `web-client/R36-S29` ("The student's four role links are current on their own routes"), `web-client/R47-S4` ("Only the student's role list shows More") and `web-homework/R12-S4` ("The student's tab bar has four columns with More"); proven by `openspec validate --specs` (79 passed; `--strict` fails 10 specs only on the older "requirement text is very long" warnings, the same as before the archive)
- Mark the PR ready for the final code owner review
