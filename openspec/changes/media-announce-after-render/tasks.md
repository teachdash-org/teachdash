# Tasks

A Vitest run here is always the lock command, from the `frontend` folder, with a long timeout (it waits for other clones). Vitest is never started in another way (not `npx vitest`, `npm test`, `npm run test`, `scripts/frontend-files test` or `scripts/check-scenario-coverage.sh`):

```
python3 -c 'import fcntl,subprocess,sys; f=open("/tmp/teachdash-vitest.lock","a"); fcntl.flock(f,fcntl.LOCK_EX); sys.exit(subprocess.call(sys.argv[1:]))' npx --no-install vitest run <arguments>
```

No e2e run.

## 1. Announcements after the render (frontend)

- [ ] 1.1 Add the two held-render tests of design.md "Tests hold React's renders": "[web-item-photo-answer/R3-S10] ..." in `frontend/src/items/photo-answer/Upload.test.tsx` and "[web-item-voice-recording/R2-S7] ..." in `frontend/src/items/voice-recording/Recorder.test.tsx`. The existing R3-S10 test and the Playwright R2-S7 test stay. Verify before 1.2: both new tests are run on today's code and fail on the region log as design.md says; record both runs.
- [ ] 1.2 In `frontend/src/items/voice-recording/useRecorder.ts` replace the announcement as design.md says for the voice hook. Verify: the new R2-S7 test passes; record the run.
- [ ] 1.3 In `frontend/src/items/photo-answer/usePhotoList.ts` replace the announcement as design.md says for the photo hook. Verify: the new and the existing R3-S10 tests pass; record the run.
- [ ] 1.4 Correct the two comments, no logic: the stale part of the comment above `flush` in `Upload.test.tsx`, and the header of `Recorder.test.tsx` (lines 9 to 13), which says the announcements of R2-S7 are Playwright tests only. Verify: the diff of the two places touches comment lines only.
- [ ] 1.5 Search `frontend/e2e` and `frontend/src` for tests and texts that depend on the old timing of these announcements, and update them (none expected; no assertion gets weaker, and `flush` does not change). Verify: the report names what was searched and found.
- [ ] 1.6 Check the slice. Verify: the lock command is green on `src/items/photo-answer/Upload.test.tsx`, `List.test.tsx`, `Frame.test.tsx` of the same folder and on `src/items/voice-recording/Recorder.test.tsx`, `Review.test.tsx`, `entry.test.tsx`; `scripts/frontend-files check` is green on the four changed files.

## Workflow follow-up

- `scripts/full-build` once.
- The `code-gate-reviewer`, then the code gate (tests and code are reviewed together; no tests gate).
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
