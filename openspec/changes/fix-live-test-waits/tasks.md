# Tasks

A tooling change with `skip_specs: true`: no "Failing tests" section, no tests gate. Test files are under `frontend/src/pages/`; the proof config, the modes and the breaks are in design.md "Proof config".

## 1. Runs on the unchanged files

- [ ] 1.1 Rebuild the proof config outside the repo and run the five files of the count table with no delay, `SLOW=first`, `SLOW=all`, and `translate.test.tsx` also with `BLOCK=1`. Proof: the record has the counts and the names of the failing tests, matching the "unchanged" rows (a difference is explained).
- [ ] 1.2 Run the two breaks on the unchanged files: `BREAK=courses` on `CoursesPageLive.test.tsx`, and `BREAK=hidden` with `SLOW=courses MS=600` on the R1-S17 rows. Proof: R15-S12 passes under its break (23 of 23); the 6 lesson and homework rows of R1-S17 pass under theirs.

## 2. Edits

- [ ] 2.1 Edit `translate.test.tsx` (design, Decisions). Proof: 28 of 28 with no delay, `SLOW=first`, `SLOW=all` and `BLOCK=1`; with `BREAK=hidden SLOW=courses MS=600` all 6 lesson and homework rows of R1-S17 now fail, and 9 of the 12 rows in all.
- [ ] 2.2 Edit `StudentLivePage.test.tsx`. Proof: 116 of 116 with no delay, `SLOW=first`, `SLOW=all` and `SLOW=all MS=200`; every test that failed in 1.1 is among the passing ones.
- [ ] 2.3 Edit `LiveTeacherPage.test.tsx` R2-S12. Proof: 37 of 37 with no delay, `SLOW=first` and `SLOW=all`; the test that failed in 1.1 under `SLOW=all` passes.
- [ ] 2.4 Edit `CoursesPageLive.test.tsx` R15-S12. Proof: with `BREAK=courses` R15-S12 now fails on the recorded mutations; with no break 23 of 23 with no delay, `SLOW=first` and `SLOW=all`.

## 3. Checks and publishing

- [ ] 3.1 Run `StudentLiveBanner.test.tsx` with no delay, `SLOW=first` and `SLOW=all`. Proof: 80 of 80, and `git status` does not show the file.
- [ ] 3.2 Run `scripts/frontend-files check` on the four changed files. Proof: it passes, and the diff adds only waits and the R15-S12 record list; no `expect` is removed or weakened, no test title changes, and `git status` shows no product file.
- [ ] 3.3 Run `scripts/full-build` once before the code gate. Proof: it passes.
- [ ] 3.4 Post one comment on #1144 with `scripts/flow/issue-comment 1144 <file>`: `items/voice-recording/Review.test.tsx` R3-S9, `pages/CoursesPage.test.tsx` R24-S4 and R24-S6, and tests of `PracticePage`, `VocabularyPage`, `frame`, `languageSwitch` and `App` that fail when answers are late (not analysed), and how to reproduce (the setup file of design.md). Proof: the comment URL.
- [ ] 3.5 Publish the results of groups 1-3 with `scripts/flow/pr-block proofs <file>`. Proof: the PR description shows the block.
- [ ] 3.6 Publish the run decisions of the proposal, with the changes to existing tests under "Decisions to check", with `scripts/flow/pr-block decisions <file>`. Proof: the PR description shows the block.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
- After the merge: the next `main` run is green (`Closes #1213`).
