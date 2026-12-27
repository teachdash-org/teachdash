# Tasks

Backend only, one PR. Read design.md first. Each new or changed test is proven able to fail: in pass 1 by its red run, else by breaking the code it covers, seeing it fail for the right reason and restoring; the report names the break and the failure per test.

## 1. Failing tests

- [x] 1.1 Add `V59__vocabulary_terms.sql` (design.md "Migration"; check the number against `origin/main` and the open PRs). No stub is needed. Verify: the existing vocabulary tests still pass with it.
- [x] 1.2 Fixtures in `vocabulary/support/VocabularyApiTest`: an `insertTerm` helper (with `kind` and `term_course_id`); add `"kind"` to `ENTRY_PROPERTIES`. That set drives the exact-property checks of add, edit, import, word list add and the lists (`TeacherEditVocabularyEntryTest`, `EditVocabularyEntryTest`, `PracticeListStateTest`, `WordlistAddTest` and others). `PracticeBatchTest` (words) and `TeacherVocabularyCoursesTest` keep their key sets. The other direct inserts (`TeacherOnlyItemTest`, `HiddenPartShowTest`) omit `kind` and stay. Verify: those tests are red only for the missing `kind`.
- [x] 1.3 Change the existing tests of D24 and D23: `vocabulary` R1-S6, R5-S4, R10-S8, R11-S3, `item-wordlist` R3-S5 (the no-target case leaves; `{}` goes to case (b)) and R2-S4 in `WordlistItemTypeTest` (blank language). The tests of `item-wordlist` R1-S7 and R1-S9 do not change: their course has a target language already. Verify: no other assertion changed.
- [x] 1.4 Tests for `vocabulary` R2-S10 to S12, R3-S10, R5-S15, R9-S4, R10-S13, R10-S14, R11-S7, R12-S1 to S12, one each. Verify: they compile and each fails at its THEN step; one that already passes (access answers) is named in the report and proven by a break in 3.4.
- [x] 1.5 Tests for `vocabulary` R13-S1 to S7 and `item-wordlist` R1-S10 to S14, R2-S5, R4-S1 to S4. Verify: as 1.4.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Entries of both kinds (backend)

- [x] 3.1 `kind` in the records, row mappers and responses; the course's instruction language; add and edit of a term, the line-break helper (design.md). Verify: the tests of R12, R3-S10 and the changed exact-property tests pass.
- [x] 3.2 Batch, keys, insert and import for terms. Verify: the import tests of R10 and R11 pass, those of words unchanged.
- [x] 3.3 The `kind` parameter of both lists and of the teacher's courses. Verify: R2, R5-S15 and R9 tests pass.
- [x] 3.4 Prove the tests can fail, one break at a time: the term key lower-cased (R12-S2, R10-S13); the term key without `term_course_id` (R12-S3); the list without the kind filter (R2-S10, R2-S12); the line breaks not replaced, and replaced for words too (R12-S4, in an edit R3-S10); the replacement after the "did it change" comparison (R3-S10); the batch key of terms folding only the lower-case ё (R10-S14); the cap counting words only (R12-S6); the course access check skipped for a term (R12-S8, R5-S15); a break for each test of 1.3 and each test named green in 1.4. The "practise" case of R12-S8 is not broken here: practice of terms is group 4, so its break moved to 4.2. Verify: the report lists every break.

## 4. Practice of terms (backend)

- [x] 4.1 Practice queries, service, response and controller (design.md "Practice of terms"). Verify: `PracticeBatchTest`, `PracticeAnswerTest`, `PracticeRepeatTest`, `PracticeListStateTest` and the R13 tests pass.
- [x] 4.2 Breaks: `forLanguages` with the arguments of words (R13-S6); distractors from all terms of the student, and by `term_course_id` without the student (R13-S2); groups by `course_id` instead of `term_course_id` (R13-S3); the distractors of a term selected by `course_id`, with `=` and, separately, with `is not distinct from`, the latter in the answer's query and in the batch's grouping, each seen failing separately (R13-S3); ties by `UUID.compareTo` or no tie by newest (R13-S4, R13-S5); the words read without the kind filter (R2-S10); `lockEntry` without the student scope (R12-S8 "practise"). Verify: the report lists them.

## 5. Word list of terms (backend)

- [x] 5.1 Payload, `courseChecks`, validator, `ItemController`, `ItemService`, view, `WordlistAddService` (design.md). Verify: the wordlist item, lesson read and word list add tests pass, R1-S1 to S9 unchanged.
- [x] 5.2 Breaks: the course always taken as one with a target (R1-S10, R1-S11); never (R1-S7, R1-S9; on the edit path alone R1-S14); the view keeping a null property (R2-S5); the item's language used for terms (R4-S2); the access checks after the term path (R4-S4). Verify: the report lists them.

## 6. Build

- [x] 6.1 `scripts/check-scenario-coverage.sh`: no scenario of this change is missing. Then the main agent runs `scripts/full-build` once, before the first code gate request. No e2e and no frontend work.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR. The archive phase updates the Purpose of `vocabulary` (terms and definitions of courses with no target language) and of `item-wordlist` (a translation language only in courses with a target language; adds words or terms).
- Right before the merge compare the migration number again.
- Mark the PR ready for the final code owner review.
