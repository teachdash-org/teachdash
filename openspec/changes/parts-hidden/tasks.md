# Tasks

Backend only, one PR. A slice runs only the tests it writes or changes. Every new or changed test is proven
able to fail: in pass 1 the red run, later a break of the code, restored after; the report names the break.
Tests set up a hidden part by SQL, never through the new endpoints. Race tests hold a row with
`answers/support/HeldLock` on real PostgreSQL, never a sleep. Paths of tests are under
`backend/src/test/java/com/teachdash/`. See design.md "Reads" and "Locks".

## 1. Failing tests

- [x] 1.1 Add `V53__part_hidden.sql` (the next free number against `origin/main`; open PR #1297 also plans V53) and `STUB` endpoints that answer 501: `PUT`/`DELETE .../parts/{partId}/hidden`, `POST .../parts/show-all`; write `.agents/reports/parts-hidden/stubs.md`.
- [x] 1.2 `parts`: R1-S15, R2-S8, R6-S1 to S12, R7-S1 to S7; add `hidden` to the expectations of R1-S1 (`parts/api/CreatePartTest.java`), R2-S2 (`ListPartsTest.java`) and R3-S1 (`RenamePartTest.java`).
- [x] 1.3 `parts` reads: R8-S1 to S16.
- [x] 1.4 `parts` races: R8-S17 to S19. `answers/api/TeacherOnlyAnswersRaceTest.java` is the pattern.
- [x] 1.5 `items` R10-S13 to S16, `live-lesson` R7-S17 to S19.
- [x] 1.6 `student-content` R3-S10, `content-copy` R1-S10, `content-sharing` R7-S13.
- [x] 1.7 `content-import`: change the tests of R15-S1, S3 and S14 (`imports/api/ImportDraftSaveTest.java`): the part is hidden, the items not teacher-only, the student sees it only after the show (set by SQL). Set the `@DisplayName` of R15-S14 to "[content-import/R15-S14] No student sees the page after the save, also during a live session, until it is shown" and name the method to match.
- [x] 1.8 Run the new and changed tests: each fails at its THEN step.

## 2. Engineer approves tests in the PR

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Flag and endpoints (backend)

- [x] 3.1 `hidden` in `Part`, `PartRepository` (every select, the insert) and `PartResponse`; `PartService` hide, show, show-all with the lock order and checks of design.md "Locks", `updatedAt`, logs with ids only; the two interfaces to homework (open homework holds an item of the part) and live (clear follow and focus of the part); replace the stubs. Proof: parts R1-S15, R2-S8, R6, R7 and the changed R1-S1, R2-S2, R3-S1; `parts/api/MovePartTest.java` still passes. The hide-first half of R6-S8 passes only with the course item of 5.3.

## 4. Student and share reads (backend)

- [x] 4.1 `StudentContentRepository` (lesson, share preview, one item for translation), filters on left joins in the ON clause. Proof: student-content R3-S10, parts R8-S11.
- [x] 4.2 `LiveSessionRepository.isTeacherOnlyItem` joins `parts`. Proof: parts R8-S16.

## 5. Answers, homework, media, vocabulary, groups (backend)

- [x] 5.1 `AnswerReadRepository` (student tree, counts, `teacherOnly` of entries with the join in `findForItems`) and `AnswerRepository` (three visible selects, answered ids of a lesson). Proof: parts R8-S1 to S5.
- [x] 5.2 `AnswerService.submit` takes the student's teacher row `FOR SHARE` for every type, before the assignment. Proof: parts R8-S17 and S18; `TeacherOnlyAnswersRaceTest` and `VoiceRecordingAnswerLockTest` still pass.
- [x] 5.3 `HomeworkRepository` (course item, student list and items), `GroupResultsRepository`, `MediaFileRepository` (`findReadable`, `findShared`), `VocabularyRepository` (item visible, item link). Proof: parts R8-S6 to S10, S12 to S14, S19.

## 6. Live and move (backend)

- [x] 6.1 A part's `hidden` is read after its lock (`isPartHidden`; `lockPartInLesson` keeps its signature, which an existing unit test mocks), `lockItemPartInLesson` the combined flag, `PART_HIDDEN`, clear follow and focus, `findItemIdsOfLesson` leaves hidden parts out. Proof: live-lesson R7-S17 to S19, parts R8-S15.
- [x] 6.2 `ItemService.moveToPart`: the 409 for a hidden target after `ITEM_LIMIT_REACHED` and before the answer cleanup. Proof: items R10-S13 to S16; breaks: drop the check, then limit it to moves inside the lesson, and see S14 fail each time; put it before `ITEM_LIMIT_REACHED` and see S15 fail. (The check after the cleanup is no break: the 409 rolls the whole move back.)

## 7. Copy and page draft (backend)

- [x] 7.1 `PartRepository.copyForLesson` keeps `hidden`. Proof: content-copy R1-S10, content-sharing R7-S13.
- [x] 7.2 `PageSaver` creates its part hidden. Proof: content-import R15-S1, S3, S14.

## 8. Verification

- [x] 8.1 Compare the specs and design.md "Reads" with what was built (corrections in one commit); compare the migration number with `origin/main` before the code gate and again right before the merge (open PR #1297 also plans V53: rename the file if taken, never edit one on `main`), and look at open PRs for `content-import` R15.
- [x] 8.2 Search `frontend/e2e` for a test that drafts a page and then reads it as a student (research found none); the texts of the import dialog stay for #1230.
- [x] 8.3 Run `scripts/full-build` once, green, the scenario coverage check included.

## Workflow follow-up

- Code review, then the code gate.
- PR block "Decisions to check": until #1230 the UI cannot show a drafted page and the import dialog still says students see it; the test of R15-S14 changes its THEN; every submit takes a shared lock on the teacher row; new code `PART_HIDDEN`.
- Archive in the same PR: the title of `content-import/R15-S14` could not change in the delta (`openspec` matches scenarios by title), so after the archive set it in the main spec to "No student sees the page after the save, also during a live session, until it is shown" (the test carries that title already). The same for `item-voice-recording/R2-S11`: after the archive set its title in `openspec/specs/item-voice-recording/spec.md` to "A submit to an item of another type takes no student row lock" (Clarification 26). Add hiding to the Purpose of `parts`, and hidden drafted parts to the Purpose of `content-import`.
- Mark the PR ready for the final code owner review.
