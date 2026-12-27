# Tasks

Frontend only: each group lands its own tests, titled "[<scenario ID>]". A slice runs only its
own Vitest files and `scripts/frontend-files` on its changed files. Each new or changed test is
proven able to fail by the break of the table below. No e2e spec is run in any way.

## 1. Api, choices, start view, dictionary page (about 280 production lines, about 180 deleted)

- [ ] 1.1 `api/vocabulary.ts`: `PracticeGroup`, `getTermBatch` (design "Reads"); tests in `api/vocabulary.test.ts`.
- [ ] 1.2 `pages/practiceChoices.ts`; `PracticePage` and `PracticeStart`: two arrival reads, choices, select and labels, requests by choice, numbers by kind, courses-read flag; i18n of the start view. Tests in `pages/PracticeTerms.test.tsx` (R13-S1, S2, S4) and the changes to `pages/PracticePage.test.tsx` below.
- [ ] 1.3 Dictionary page (P14): `practise` prop, hints by `pageKind`, delete `pages/useKnownWords.ts` and `readWords`; delete the R12-S17 to S19 tests and the `words` mock option; R13-S16 in `pages/VocabularyTerms.test.tsx`.

## 2. Task, feedback, summary, loss (about 230 production lines)

- [ ] 2.1 Texts by kind, `lang` from the courses read, `bodyText` in `ui/Practice*` and its CSS, summary; R13-S3, S5 to S9, S15.
- [ ] 2.2 Status line, gone choice, nothing left, blocked and learned groups, start over; R13-S11 to S14.
- [ ] 2.3 Search `frontend/src` for older tests and comments of the changed behaviour (`kind=WORD`, "Practise", `pairKey`) and update them.

## 3. E2e, shots, checks

- [ ] 3.1 Change `e2e/practice.spec.ts` as in the table below, with R13-S10 and R13-S17 added there. Re-read each; do not run.
- [ ] 3.2 Shots of the shot list and the live-check items (`.agents/zshots.md`).
- [ ] 3.3 One `scripts/full-build` before the first code gate request.

## Tests and breaks

Vitest files: P = `pages/PracticePage.test.tsx`, PT = `pages/PracticeTerms.test.tsx`, V =
`pages/VocabularyTerms.test.tsx`, A = `api/vocabulary.test.ts`.

| Scenario | File | Break that must turn it red |
|----------|------|-----------------------------|
| R13-S1 | PT | read the courses on every load (extra request); label the select "What to practise" always; show the line of a gone pair without the group flag |
| R13-S2 | PT | put groups before pairs; number no null group (two equal options); drop the `ru` `many` form (5 terms); decide the empty view by `pairs` alone |
| R13-S3 | PT | leave `groupId` or `kind=TERM` out (URL); key a choice by course title (second "Physics" sends the first id); key it by place (the reordered answer moves the choice); a term batch clears `pairs`, a word batch `groups`; keep word mode texts for a group |
| R13-S4 | PT, A | accept any `groupId`; default a missing `groups` to `[]`; skip the four-options check |
| R13-S5 | PT | word field error for a term; `lang` left off the field or the expected text |
| R13-S6 | PT | wait for the courses in the load (no start view while held); take the first course's language; show an alert on a failed read |
| R13-S7 | PT | remove the `shown` guard of `PracticeQuestion` (the old session comes back); send the answer to `tasks[0]` |
| R13-S8 | PT | count the score by the position, not the judged answers |
| R13-S9 | PT, A | `trim()` the option or the prompt in the reader; collapse double spaces; render the definition as Markdown (compare `textContent`, not `getByText`) |
| R13-S10, S17 | e2e | no Vitest: jsdom has no layout and no backend |
| R13-S11 | PT | word hint or word "All words learned." for a group; keep `chooseBlocked` on a change of choice |
| R13-S12 | PT | fall back with no line; keep the gone group selected; name with its counts; keep the line on a mode change; key a choice by course id (the unassigned run shows the line); treat `tasks` `[]` as gone |
| R13-S13 | PT | pick the empty text without the group flag |
| R13-S14 | PT | take the line's kind from the running session (word line after the start over); start over reads words only |
| R13-S15 | PT | "Missed words" for terms; definition first in `TYPE`; "Practise again" sends no `groupId` |
| R13-S16 | V | hide or disable "Practise" for terms; keep the word hint for term courses; keep a `kind=WORD` read |
| R6-S6 | P | send the term read only after the word read answers (hold the word read: one request) |
| R6-S8 | P | unchanged Then; break as today (no empty text) |
| R6-S11 | P | catch the term read into an empty batch (no error); "Try again" sends one read; apply each read as it arrives (the late word answer changes the page) |
| R7-S14 | P | start over reads words only |
| R12-S14 | V | no test change (it already asserts both markers); break: no `LearnedMarker` on a term row |

R6-S4 changes only its Given; its test stays.

## Existing tests that change or go

| Test | Change and reason |
|------|-------------------|
| `PracticePage.test.tsx` helpers `backend`, `practice`, `laterBatches` | a `kind=TERM` read with no `groupId` answers `{mode, groups: [], groupId: null, tasks: []}`, a fresh `Response` each time (P1) |
| `PracticePage.test.tsx` R6-S6, S7, S9 to S13, R7-S14, S15, R8-S3, S4 | request counts and indexes move by the term read; R6-S6 and R7-S14 assert both URLs. No other assertion changes. Engineer must look |
| `PracticePage.test.tsx` R6-S11 | runs for either read failing, and the late run. Engineer must look |
| `VocabularyTerms.test.tsx` R12-S17, the four R12-S18, both R12-S19 tests | deleted with the behaviour (P14, P16). Engineer must look |
| `VocabularyTerms.test.tsx` `backend` `words` option | removed; the `toEqual([])` assertions on `kind=WORD` stay |

## E2e specs to change (written, never run here)

| Spec | Change |
|------|--------|
| `practice.spec.ts` R6-S14 route and `mockPractice` | answer `kind=TERM` with no group (today they give the word shape, a load error) |
| `practice.spec.ts`, new R13-S10 (mocked) | 360 px, en and ru: long term and definitions on start, both modes, feedback and summary; `expectNoSideScroll`, nothing cut |
| `practice.spec.ts`, new R13-S17 (real backend) | course with no target language, four terms; "Practise", "Choose the definition" (pick by the shown term), summary; back, "Practise", "Type the term" (type by the shown definition), summary; en, and ru at 360 px with no side scroll; waits on the state it reads, no reliance on macOS fonts or focus beyond what the page sets, all 3 projects |
| `vocabulary.spec.ts`, `vocabularyTerms.spec.ts`, `teacherVocabulary.spec.ts` | none found: no `kind=WORD` mock and no practice request |

## Workflow follow-up

- Code review gate.
- Archive in the same PR; update the Purpose of `web-vocabulary` (practice of terms).
- Mark the PR ready for the final code owner review.
