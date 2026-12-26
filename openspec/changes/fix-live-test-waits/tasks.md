# Tasks

A tooling change with `skip_specs: true`: no "Failing tests" section, no tests gate. Test files are under `frontend/src/pages/`; the proof config, the modes and the breaks are in design.md "Proof config".

## 1. Runs on the unchanged files

- [ ] 1.1 Rebuild the proof config outside the repo and run the five files of the count table with no delay, `SLOW=first`, `SLOW=all`, and `translate.test.tsx` also with `BLOCK=1`. Proof: the record has the counts and the names of the failing tests, matching the "unchanged" rows (a difference is explained); under `BLOCK=1` they include web-translate R1-S9 "The title of a closed homework item offers nothing", the test that failed in CI.
- [ ] 1.2 Run the breaks on the unchanged files: `BREAK=courses` on `CoursesPageLive.test.tsx`, `BREAK=hidden` with `SLOW=courses MS=600` on the R1-S17 rows, and the three of design "Counts" (`early`, `stale`, `late`, each with its late body). Proof: R15-S12 passes under its break (23 of 23); the 6 lesson and homework rows of R1-S17 whose course read succeeds pass under theirs; R5-S2, R5-S16 and R6-S4 pass under theirs.

## 2. Edits

- [ ] 2.1 Edit `translate.test.tsx` (design, Decisions). Proof: 28 of 28 with no delay, `SLOW=first`, `SLOW=all` and `BLOCK=1`, R1-S9 "The title of a closed homework item offers nothing" among them; with `BREAK=hidden SLOW=courses MS=600` the 6 lesson and homework rows of R1-S17 whose course read succeeds now fail, and 9 of the 12 rows in all.
- [ ] 2.2 Edit `StudentLivePage.test.tsx`. Proof: 116 of 116 with no delay, `SLOW=first`, `SLOW=all` and `SLOW=all MS=200`; every test that failed in 1.1 is among the passing ones; R5-S2, R5-S16 and R6-S4 now fail under their breaks of 1.2; R6-S4 "the ended state when the read of a sent answer answers 404" fails with the frame's 404 path removed and the re-read late.
- [ ] 2.3 Edit `LiveTeacherPage.test.tsx` R2-S12, R2-S5 and R3-S8. Proof: 37 of 37 with no delay, `SLOW=first` and `SLOW=all`; the test that failed in 1.1 under `SLOW=all` passes; with the error body late, R2-S5 fails when a failed second read shows the error, and R3-S8 when a failed "End" changes the ended page.
- [ ] 2.4 Edit `CoursesPageLive.test.tsx` R15-S12. Proof: with `BREAK=courses` R15-S12 now fails on the recorded mutations; with no break 23 of 23 with no delay, `SLOW=first` and `SLOW=all`.

## 3. Checks and publishing

- [ ] 3.1 Run `StudentLiveBanner.test.tsx` with no delay, `SLOW=first` and `SLOW=all`. Proof: 80 of 80, and `git status` does not show the file.
- [ ] 3.2 Run `scripts/frontend-files check` on the four changed files. Proof: it passes; beside added waits the diff has only the replacements of Clarifications 11 (requests sent to bodies read in `settled`, R6-S17, the R6-S4 404 row, the R6-S14 test and `offeringReload`, `getBy` to awaited `findBy`, the first `expect` of R5-S2, the R15-S12 record list); no assertion is weakened or removed, no test title changes, and `git status` shows no product file.
- [ ] 3.3 Run `scripts/full-build` once before the code gate. Proof: it passes.
- [ ] 3.4 Post one comment on #1144 with `scripts/flow/issue-comment 1144 <file>`: `items/voice-recording/Review.test.tsx` R3-S9, `pages/CoursesPage.test.tsx` R24-S4 and R24-S6, and tests of `PracticePage`, `VocabularyPage`, `frame`, `languageSwitch` and `App` that fail when answers are late (not analysed), and how to reproduce (the setup file of design.md). Proof: the comment URL.
- [ ] 3.5 Publish the results of groups 1-3 with `scripts/flow/pr-block proofs <file>`. Proof: the PR description shows the block.
- [ ] 3.6 Publish the run decisions of the proposal, with the changes to existing tests, the replacements of 3.2 among them, under "Decisions to check", with `scripts/flow/pr-block decisions <file>`. Proof: the PR description shows the block.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
- After the merge: the next `main` run is green (`Closes #1213`).
