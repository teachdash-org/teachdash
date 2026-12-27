# Tasks

Frontend only: each group lands its own tests, titled "[<scenario ID>]". A slice runs only its
own Vitest files and `scripts/frontend-files` on its changed files. Each new or changed test is
proven able to fail by the break of the table below. No e2e spec is run in any way.

## 1. List, "Practise", navigation (about 420 production lines with i18n)

- [ ] 1.1 `api/vocabulary.ts`: entry union with `kind` (D10), list `kind` parameter (`ALL` on both pages), teacher courses `?kind=ALL` with a null target; guard the edit dialog's languages line. Tests in `api/vocabulary.test.ts`, `api/teacherVocabularyReads.test.ts`.
- [ ] 1.2 `pages/vocabularyGroups.ts` and its test; screen: groups, keys, column header, term row, focus in shown order.
- [ ] 1.3 Courses hook (D19, D22, D23), `pageKind`, `found(total, q, rows)`, the page-level strings of both roles, teacher lead.
- [ ] 1.4 `pages/useKnownWords.ts` and the header (D17); until `ui-dictionary-term-practice`, which MODIFIES R12 too (D28).
- [ ] 1.5 `api/dictionaryEntry.ts` (D18); `dictionaryEntry.test.tsx`.

## 2. Dialogs and import, both roles (about 320 production lines with i18n)

- [ ] 2.1 `texts.byKind` of both roles; add, edit and delete dialogs, messages, refusals (D4, D13, D14, D16, D20).
- [ ] 2.2 Import dialog (D4, D15, D25); both dialogs keep their kind (D29).
- [ ] 2.3 Search `frontend/src` for older tests and texts of the changed behaviour and update them.

## 3. E2e, shots, checks

- [ ] 3.1 Write `e2e/vocabularyTerms.spec.ts` (R12-S6, R12-S20; real backend, en and ru, 360 px, all 3 projects, waits on the state it reads, no reliance on macOS fonts or focus) and change the specs of the table below. Re-read each; do not run.
- [ ] 3.2 Shots of the shot list and the live-check items (`.agents/zshots.md`).
- [ ] 3.3 One `scripts/full-build` before the first code gate request.

## Tests and breaks

Vitest files: T = `pages/VocabularyTerms.test.tsx`, TT = `pages/TeacherVocabularyTerms.test.tsx`,
G = `pages/vocabularyGroups.test.ts`, A = `api/vocabulary.test.ts`, N = `dictionaryEntry.test.tsx`.

| Scenario | File | Break that must turn it red |
|----------|------|-----------------------------|
| R12-S1 | T, TT | leave `kind` out of the list read (URL); ask `kind=WORD` after every answer, or on any search with no match (extra request); announce "entries found" always |
| R12-S2 | G, T | group terms by course title (one "Physics"); gather only `course` not null (rows missing); column header from the first row only |
| R12-S3 | G, T | lesson runs keep only words (union short of 45) |
| R12-S4 | T | next row from the received order (focus on the word) |
| R12-S5 | T | trim the definition in the field (value differs, body not `{}`); trim the changed term (outer spaces lost) |
| R12-S6, S20 | e2e | no Vitest: jsdom has no layout and no backend |
| R12-S7 | T | send `kind` or `courseId` on edit (body); keep the languages line; trim the changed definition and example before sending; collapse their double spaces |
| R12-S8 | T | `lang` from the target language (no `lang`); add `kind` to the POST; "Other words" in the message |
| R12-S9 | T | do not replace line breaks on the switch ("ab", not "a b"); clear the texts on a course change; title from the chosen course |
| R12-S10 | T | keep the pair line or the example; trim the text; word texts for `BOTH`; leave out the `ru` `many` form of `vocabulary.import.addedTerm` (5 terms) |
| R12-S11 | T | preselect the single course left after a refusal; reset the course after a partial result; keep the totals over a change of course (the message counts 3); take the kind or the title from the first course of the dialog; reset the totals in the select's `onChange` for a term course (there and back counts 1); a dialog falls back to `pageKind` when its last term course goes ("Add a word") |
| R10-S10, other language course before the last import | `VocabularyPage.test.tsx` | restart the totals on every change of course (the message counts 1) |
| R12-S12 | TT | no `kind=ALL` on the courses read; keep the lead or `lang`; word delete body for terms; keep the word deactivated hints or the word empty text of both kinds; word `added` of the teacher's import for terms (the `ru` counts) |
| R12-S13 | T | `pageKind` from the rows instead of the courses (empty list reads as words); `pageKind` counts the native-target course ("Add word or term" in the further run); drop the `ru` `many` form |
| R12-S14 | T | pair line on a term; `lang` of the definition from `translationLanguage` |
| R12-S15 | T, TT | index the refusals and reasons by `WORD` only; the refused import keeps the word `full` text; the teacher's term duplicate takes the word string |
| R12-S16 | A, T | accept any `kind`; drop the pairing check |
| R12-S17 | T | never send the words read (link stays); render today's rule while it is held (link early) |
| R12-S18 | T | do not bump the sequence (a late `total` 0 removes the link); delete leaves `W` `yes` (no new read); the gone handler leaves `W` `yes` (no new read after a 404); ask only while `W` is unknown, never after `no` (no second read after the add and the import); no focus handoff |
| R12-S19 | T | ask only on answers with terms (search run); apply today's `total` 0 rule to `TERM` (disabled button stays); decide about the read only when the list answers (held courses run keeps the link) |
| R36-S38, S35 | N | dictionary read without `kind=ALL` (URL) |
| R36-S39, S42 | N | as above, in their no-course runs |
| R36-S44 | N | keep `targetLanguage !== null` (a dictionary read is sent) |
| R2-S1, R2-S3, R2-S4, R10-S1 | `VocabularyPage.test.tsx` | offer a native-target course (button enabled, two offered) |

R36-S36 changes only its Given. R6-S4 keeps its test; R6-S3 changes only a fixture.

## Existing tests that change

| Test | Change and reason |
|------|-------------------|
| Every entry fixture (`VocabularyPage.test.tsx`, `TeacherVocabularyPage.test.tsx`, `api/vocabulary.test.ts`, e2e mocks) | gains `kind: 'WORD'` (D10) |
| `api/vocabulary.test.ts` "listVocabulary sends the page, size and q", "leaves an empty q out" | `kind` in the URL |
| Exact list and courses URLs in both page tests | `kind=ALL` |
| `VocabularyPage.test.tsx` R2-S1, R10-S1 | the "no target" run is removed. Engineer must look |
| `VocabularyPage.test.tsx` R2-S4 | the null-target course leaves the fixture. Engineer must look |
| `VocabularyPage.test.tsx` R2-S3 "with none", R6-S3 "none" | the fixture's null-target course, now offered, becomes a native-target one (R2-S3) and no course (R6-S3); the Thens stay |
| `api/teacherVocabularyReads.test.ts` "fails on the course" `targetLanguage: null` | replaced: a null target is read; a number and a missing key still throw (D24). Engineer must look |
| `dictionaryEntry.test.tsx` R36-S35, S36, S38, S39, S42 | D18; S35 and S38 lose the null-target run (it moves to S44, with the opposite result). Engineer must look |

## E2e specs to change (written, never run here)

| Spec | Change |
|------|--------|
| `teacherVocabulary.spec.ts` | the courses route matches `?kind=ALL`; entry mocks gain `kind` |
| `vocabulary.spec.ts` | entry mocks gain `kind` |
| `studentSetup.ts` `isFrameRead` | the dictionary read is `?kind=ALL&page=0&size=1` |
| `dictionaryEntry.spec.ts` | the dictionary read it waits for is `?kind=ALL&page=0&size=1`; R36-S35 needs a student with no course (a course without a target language now shows the entry, and no dictionary read is sent) |
| Specs using `seedStudent` with its default `targetLanguage: null` | the student now has "Dictionary" ("More" at phone width): search tab orders and navigation counts, `rail.spec.ts` first |

## Workflow follow-up

- [ ] Code review gate.
- [ ] Archive in the same PR; update the Purpose of `web-vocabulary` (words and terms).
- [ ] Mark the PR ready for the final code owner review.
