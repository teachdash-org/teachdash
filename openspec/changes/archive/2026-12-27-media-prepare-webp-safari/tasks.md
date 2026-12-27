# Tasks

never start Vitest directly, in any form (not `npx vitest`, `npm test`, `npm run test`, `scripts/frontend-files test` or `scripts/check-scenario-coverage.sh`). Every Vitest run, from the `frontend` folder: `python3 -c 'import fcntl,subprocess,sys; f=open("/tmp/teachdash-vitest.lock","a"); fcntl.flock(f,fcntl.LOCK_EX); sys.exit(subprocess.call(sys.argv[1:]))' npx --no-install vitest run <arguments>`. The wait can take many minutes: long timeout, not a hang. `scripts/full-build` is unchanged; `scripts/frontend-files check` and `format` are fine.

Frontend-only change: no "Failing tests" section and no test review task; the tests are written with the code. No e2e run.

## 1. Keep a large WebP within the limit (one slice, `frontend-implementer`; design.md "Decisions")

- [x] 1.1 `frontend/src/media/prepareImage.ts`: the constant 10485760, the second JPEG encode for a WebP whose PNG is over it, and the white fill in `browserImageEngine.encode` only for `image/jpeg`. A comment at the constant names `teachdash.media.image-max-bytes`, `teachdash.media.answer-max-bytes` and `backend/src/main/resources/application.properties`. Update the comment above `prepareImage`. Verify with 1.2 and `scripts/frontend-files check` and `format` on the changed files.
- [x] 1.2 `frontend/src/media/prepareImage.test.ts`: the tests below, each with its break. Apply each break, see the test fail for that reason, restore the code; the report names each break and failure.
  - V1 `[web-media/R4-S11]` WebP input, PNG of 10485761 bytes: the second call is `image/jpeg` at 0.85 with the same size, the result is that JPEG and not the file, the bitmap is closed once, after the second encode call. Breaks: remove the condition; close the bitmap before the second encode.
  - V2 `[web-media/R4-S11]` PNG of exactly 10485760 bytes: one encode, the PNG is returned. Break: `>` becomes `>=`.
  - V3 `[web-media/R4-S11]` PNG input with a result over the limit: one encode, stays PNG. Break: remove the input-type condition.
  - V4 `[web-media/R4-S11]` the second encode returns a JPEG with an APP1 `Exif` segment: the result has none. Break: return the second blob past `withoutExif`.
  - V5 `[web-media/R4-S7]` the second encode returns `null`: `UnsupportedImageError`, the bitmap closed once. Break: fall back to the first PNG when the second blob is `null`.
  - V6 `[web-media/R4-S11]` `browserImageEngine.encode` with a stubbed canvas: a white fill under the drawing for `image/jpeg`, none for `image/png` and `image/webp`. Breaks: fill unconditionally; paint after the drawing.
  - V7 `[web-media/R4-S3]` WebP input, the encoder returns a WebP over 10485760 bytes: one encode, the WebP is returned. Break: remove the blob-type condition.
- [x] 1.3 `frontend/e2e/mediaPrepare.spec.ts`: one test `[web-media/R4-S11]` for all three projects. Wrap `HTMLCanvasElement.prototype.toBlob` so that a WebP request asks for PNG, and `createImageBitmap` so that the WebP input decodes to a 2048x2048 noise bitmap with a transparent corner and an opaque area of a known non-white colour (the decode of the output stays real). Assert that the PNG was over 10485760 bytes, then: `image/jpeg`, 2048x2048, at most 10485760 bytes, no `Exif`, the corner white, the opaque area still of its colour (within JPEG loss). Break: remove the condition (the result is a PNG). Written, linted and type-checked, not run: e2e runs only on `main` after the merge. Verify with `scripts/frontend-files check` on the file and, from `frontend`, `npx --no-install tsc -p tsconfig.node.json --noEmit` (it includes `e2e`).
- [x] 1.4 Search `frontend/e2e` and `frontend/src` for older tests and texts that expect a PNG from a WebP (R4-S3, R4-S9 and their comments); update a stale comment, change no assertion. Verify that `prepareImage.test.ts` passes under the Vitest rule above.
- [x] 1.5 `frontend/src/api/imports.test.ts` and `frontend/src/pages/ImportsPage.test.tsx`: add `fillRect` to the `getContext` stub of each; change no assertion. Verify that both files pass, from the `frontend` folder: `python3 -c 'import fcntl,subprocess,sys; f=open("/tmp/teachdash-vitest.lock","a"); fcntl.flock(f,fcntl.LOCK_EX); sys.exit(subprocess.call(sys.argv[1:]))' npx --no-install vitest run src/api/imports.test.ts src/pages/ImportsPage.test.tsx`.

## Workflow follow-up

- Run `scripts/full-build` once, with the scenario coverage check. Run on 9664fb350: Vitest, checks, coverage and bridge ok; backend failed on one test, `HttpLlmClientRequestTest` `[llm/R1-S2]`, on a loaded machine. This change has no file under `backend/`, and the class passed when run alone afterwards. `ci-ok` on the head proves the backend.
- Write the PR "Live check" block from design.md "Live-check items" (LC1-LC4, real Safari only, not done by agents) with `scripts/flow/pr-block live-check`.
- Write the PR block "Decisions to check" (`scripts/flow/pr-block decisions`): proposal Clarifications 1, A1, A2 and A9 (engineer must look), A6 (the `eXIf` chunk, engineer must look), A5 (observation), and that the JPEG staying under 10 MiB is inferred, not proven.
- Run the code review gate (`code-gate-reviewer`; no final shots and no `visual-reviewer`: no pixel changes).
- Archive the change in the same PR (MODIFIED web-media R4) and verify that R4-S11 has tests.
- Mark the PR ready for the final code owner review.
