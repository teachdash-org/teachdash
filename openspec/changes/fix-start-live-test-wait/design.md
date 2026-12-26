# Design

## Context

See proposal.md - Why. The editor region is rendered while its part loads, and the "Start live lesson" button needs only the lesson and its parts. The title field appears only when the item has loaded.

## Goals / Non-Goals

**Goals:** the tests that open an item read the editor only after the item has loaded.

**Non-Goals:** any change to assertions, test titles or product code.

## Decisions

- Wait for the title field, in `openItem()` and in the phone run of R1-S1 (Clarifications 2 and 3).
- Rejected: waiting for `rowsShown()` in `openItem()` (a row is not the editor); `findBy` in each test (five places, and the next test forgets it); a longer global timeout (the failing reads do not wait at all).
- Proof with a Vitest config outside the repo, never committed, that delays the first items list of each test by 50 ms:
  - the config takes `frontend/vite.config.ts`, sets `root` to `frontend/`, sets `server.fs.strict: false` and appends one file to `test.setupFiles`;
  - that setup file resets a flag in `beforeEach` and wraps `Response.prototype.json`: after the original call, if the flag is unset and the body is an array whose first element has a `payload`, it sets the flag and waits 50 ms before returning the body.

  Run with `--fsModuleCache=false`, because the cache reuses transformed tests:

  ```
  npm --prefix <clone>/frontend exec -- vitest run --root <clone>/frontend -c <config> src/pages/StartLiveDialog.test.tsx --fsModuleCache=false
  ```

  Measured on 2026-12-26 with the waits added in memory: without them 5 of 81 tests fail (R1-S2 twice, R1-S3 three times), with both 81 of 81 pass. The implementation repeats both runs on the real file.

## Risks / Trade-offs

- [The same gap stays in `LessonPage.test.tsx`] → the comment on #1144 (Clarifications 5).
