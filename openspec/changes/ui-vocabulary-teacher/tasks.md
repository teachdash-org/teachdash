# Tasks

One pass: tests and code together (`openspec/config.yaml`). Every test carries "[<scenario ID>]" at the start of its title. Playwright in a slice runs only the spec files of the changed pages, on desktop-chromium, phone-chrome and phone-safari, against a freshly built stack; the full suite is the main agent's (GitHub Actions). Vitest runs use `--maxWorkers=4` while another clone runs tests.

## 1. The shared screen (frontend/)

- [x] 1.1 Move the body of `VocabularyPage` to a shared screen with the parameters of `design.md`; `useVocabularyCourses` takes a loader, `useVocabularyList` reports `notFound`, `api/vocabulary.ts` takes a base path. Proven by the student page tests of `design.md` passing with no edit: `VocabularyPage.test.tsx`, `PracticePage.test.tsx`, `api/vocabulary.test.ts`

## 2. The row link (frontend/)

- [ ] 2.1 `ButtonLink` `rowAction`, the "Dictionary" link in `StudentsPage.tsx`, its strings. Vitest: [web-teacher-students/R7-S1], [web-teacher-students/R7-S4]. Playwright (`e2e/students.spec.ts`): [web-teacher-students/R7-S3], [web-teacher-students/R7-S5]
- [ ] 2.2 Change the existing tests of `design.md` "Changed existing tests", dropping no assertion: `students.spec.ts` (R2-S1, R5-S13), `studentsHomework.spec.ts` (R17-S1, R17-S5, R18-S2, R18-S3, R18-S4, R18-S5), `StudentsHomework.test.tsx` (R17-S2, R17-S3, R18-S1). The [web-teacher-students/R3-S2] tests pass unchanged

## 3. The page and its list (frontend/)

- [x] 3.1 `getStudent` with `active`, the teacher courses read, the route, the page with title, way back, language line, badges, marker, states and not-found, strings in `en` and `ru`. Vitest: [web-vocabulary/R4-S1], [web-vocabulary/R4-S2], [web-vocabulary/R4-S3], [web-vocabulary/R4-S4], [web-vocabulary/R4-S5], [web-vocabulary/R4-S6], [web-vocabulary/R4-S7], [web-vocabulary/R4-S8], [web-vocabulary/R4-S9], [web-vocabulary/R4-S10], [web-vocabulary/R4-S11], [web-vocabulary/R4-S12], [web-vocabulary/R4-S13], [web-vocabulary/R4-S14], [web-vocabulary/R4-S15], [web-vocabulary/R4-S16], [web-vocabulary/R4-S17], [web-vocabulary/R4-S18]. [web-teacher-students/R7-S2] is not done here: it needs the row link of 2.1 and is left for a later slice, in Playwright (`e2e/teacherVocabulary.spec.ts`)

## 4. Add, edit and delete (frontend/)

- [ ] 4.1 "Add word" with its states and hints, the add dialog. Vitest: [web-vocabulary/R5-S2], [web-vocabulary/R5-S3], [web-vocabulary/R5-S4], [web-vocabulary/R5-S5], [web-vocabulary/R5-S6], [web-vocabulary/R5-S7], [web-vocabulary/R5-S8], [web-vocabulary/R5-S9], [web-vocabulary/R5-S10], [web-vocabulary/R5-S11], [web-vocabulary/R5-S12], [web-vocabulary/R5-S13], [web-vocabulary/R5-S14], [web-vocabulary/R5-S15], [web-vocabulary/R5-S16]
- [ ] 4.2 Edit and delete, messages and focus. Vitest: [web-vocabulary/R5-S1], [web-vocabulary/R5-S17], [web-vocabulary/R5-S18], [web-vocabulary/R5-S19], [web-vocabulary/R5-S20], [web-vocabulary/R5-S21], [web-vocabulary/R5-S22], [web-vocabulary/R5-S23], [web-vocabulary/R5-S24], [web-vocabulary/R5-S25]
- [ ] 4.3 Playwright (`e2e/teacherVocabulary.spec.ts`, real backend): [web-vocabulary/R4-S19], [web-vocabulary/R5-S26], [web-vocabulary/R5-S27]

## 5. Checks of the whole change

- [ ] 5.1 Targeted Playwright on the 3 projects: `students`, `studentsHomework`, `studentsJoinLink`, `teacherVocabulary`, `vocabulary`, `practice`; lint, build and coverage
- [ ] 5.2 Shots of the shot list, the PR "Live check" block, and the `design-code.md` text of `design.md` in the PR block "Decisions to check"

## Workflow follow-up

- [ ] 6.1 Code review gate (the main agent runs the full suite with it)
- [ ] 6.2 Archive in the same PR; update the Purpose of `web-vocabulary` (also the teacher's page of a student's dictionary) and of `web-teacher-students` (also the link to a student's dictionary) in `openspec/specs/`
- [ ] 6.3 Mark the PR ready for the final code owner review
