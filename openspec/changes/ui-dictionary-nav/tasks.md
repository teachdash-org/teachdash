# Tasks

## Rules for every group

Frontend only: no "Failing tests" section and no test review stop. Run only the written or changed Vitest files and `scripts/frontend-files <check|format|test|late> <file>...`. Every new or changed Vitest test is proven able to fail: make the named break, see it fail for the right reason, restore, and name the break and the failure per test in the report. No existing test loses an assertion or gets a changed Then. e2e specs are written and updated, never run. `en.json`, `ru.json`, `.agents/design/`, `.agents/roles/`, `scripts/flow/` and permission files are not edited.

## 1. The entry and its Vitest tests

- [ ] 1.1 Before any production change: the `before/` shot `student-home-no-language` by `.agents/zshots.md`; verify the file exists
- [ ] 1.2 `api/dictionaryEntry.ts`, the state in `App`, the hook read by `AppFrame`, the `Rail` flag and the focus hand-over (design.md decisions 1-4)
- [ ] 1.3 `test-setup.ts` mocks `./api/dictionaryEntry` so that `readDictionaryEntry` resolves `true`, as for the live-session read; the new test file calls `vi.unmock`. Verify the existing frame, "More" menu, practice and student-teachers tests pass (a `findBy` may be needed, no changed Then). Break for D8: remove the mock and see an existing student test end on the login page
- [ ] 1.4 One Vitest test per scenario R36-S35 to R36-S43, the title starting with `[web-client/R36-S<n>]`, each red under the breaks below, one break for each Then

| Scenario and Then | Break |
| --- | --- |
| S35 rail: three links, Profile directly below | `Rail` ignores the flag; and, separately, an empty element is rendered in the link's place |
| S35 bar: four items, no "More" | `Rail` filters after the bar is split |
| S35 with a null-language course | the rule is `courses.length > 0` |
| S36 the page opens | the route redirects when the entry is hidden |
| S36 nothing current, stays hidden | the flag is off on `/student/vocabulary` |
| S36 no `aria-current` | the Home item matches every path under `/student` |
| S37 shown, no dictionary read | the dictionary read is sent before the courses are looked at |
| S37 stays through `/join` | the state is held in `AppFrame` |
| S37 no further read | the hook reads although `stored === key` |
| S38 the request | `size` is not 1 |
| S38 shown | `return false` without a dictionary read |
| S39 shown | the catch returns `false` |
| S39 no dictionary read after a failed courses read | a failed courses read counts as an empty list |
| S40 session ends | the reads go out with `sessionCheck: false` |
| S41 nothing while pending | pending counts as shown |
| S41 focus on "More" | no focus hand-over |
| S41 other focus stays | focus is handed over without checking where it was |
| S41 wide "Teachers" stays | the connected check is dropped and Profile is the fallback when there is no "More" |
| S42 after a shown entry, held reads: hidden (first student again) | the key lacks the epoch |
| S42 after a shown entry, held or "none": hidden (second student) | the stored value is a bare boolean |
| S42 late answer, second student's entry stays hidden (held and "none" runs) | compound, no one-line break reaches it: the answer is stored without the abort check AND under the key current when it arrives (epoch and user id both read then, through a ref), a hook with neither guard |
| S42 late answer, second student's shown entry stays, no further read | only the abort check is dropped (the stale key overwrites the new one) |
| S43 teacher and admin | the hook ignores the role |
| S43 public pages | the hook is called in a component inside `AuthProvider`, above both frames, not in `AppFrame` |

In both S42 late-answer runs the fetch stub ignores the abort signal and the first student's courses read is held over Log out. S36 waits for both of the navigation's reads before it asserts "hidden".

The app's own flows always move the epoch with the user, so no page-level test reaches "the key lacks the user id". S42 has one more case on the hook alone: the same epoch, another user id, not shown. Break: the key lacks the user id.

## 2. e2e, shots, live check

- [ ] 2.1 e2e (D11), verified by reading, not running: each waits for the state it reads, needs no macOS fonts or focus, works on all 3 projects

| Spec | Change |
| --- | --- |
| `rail.spec.ts` | `actAsStudent`'s course (R36-S2, S12, S24, S25, S26, S29) gets `targetLanguage: 'en'`; R36-S34's real student gets a course with a target language (D14) |
| `studentCourses.spec.ts` | the mocked `course` helper gets `targetLanguage: 'en'` |
| `studentHomework.spec.ts` | the mocked courses `[]` become one course with `targetLanguage: 'en'` |
| `studentTeachers.spec.ts` | `actAsStudent` mocks `student/courses` with one course with `targetLanguage: 'en'` |
| `studentHomeworkDo.spec.ts` | the mocked courses `[]` become one course with `targetLanguage: 'en'` and an id other than the homework's `7` |

Need nothing: `railMore.spec.ts` (stand-in links); `vocabulary`, `practice`, `teacherVocabulary`, `itemWordlist` (by address or teacher flows); `join`, `linkStateUsers`, `profileMenuLanguage`, `adminTeacher`, `adminTeachers`, `auth` and the other real-student specs (they use Home, Homework or the bar's box, not "Dictionary" or "More"). Before finishing, search `frontend/e2e` again for `rail.dictionary`, `openMore`, `rail.more` and `student/courses`

- [ ] 2.2 New `e2e/dictionaryEntry.spec.ts` with real accounts, at 1280 and 360, `en` and `ru`: a student with no course has no entry (R36-S35), one with a language course has it (R36-S37). For "hidden" it waits for the dictionary response before asserting; verify by reading
- [ ] 2.3 Final shots of the design.md shot list by `.agents/zshots.md`; verify the files match the list
- [ ] 2.4 Live check of the design.md items; record what was checked and what was not

## Workflow follow-up

- Before the code gate: `git fetch`, `git merge-tree --write-tree HEAD origin/main`, look at open PRs, one `scripts/full-build` (with the scenario coverage check).
- Code review gate; design.md "Decisions to check" and "Text for design-code.md" go to the PR blocks.
- Archive in the same PR. No Purpose change unless the scope of `web-client` grows.
- Mark the PR ready for the final code owner review.
