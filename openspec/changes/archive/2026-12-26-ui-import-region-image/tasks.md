# Tasks

Frontend only, one pass. Each new Vitest test is proven able to fail; the report names the break and the failure. A slice runs only its own Vitest files and `scripts/frontend-files` on its changed files. Existing tests stay unchanged, except that [web-import/R4-S1] lists "Save as image" among the tab stops. No agent runs e2e.

## 1. The image form (frontend/)

- [x] 1.1 `cropRegion` in `api/imports.ts` and the `imports.region.image` keys of `design.md` in `en` and `ru`, next to `imports.region`; verified by the i18n parity and copy tests
- [x] 1.2 `pages/useRegionImage.ts`: the held picture (saved place for each course) and the chain (one in flight, `mounted` before every call, the held file looked for before places are counted, fractions passed in), dropped by a changed region or page; verified by the tests of 1.3
- [x] 1.3 `pages/ImportRegionImageForm.tsx`, the entry button, client checks, locks, success, the selects with no course or a gone one (`headingRef` of the pickers widened). Vitest (`pages/ImportRegionImage.test.tsx`): [web-import/R11-S1], [web-import/R11-S2], [web-import/R11-S3], [web-import/R11-S4], [web-import/R11-S5], [web-import/R11-S6], [web-import/R11-S7], [web-import/R11-S9], [web-import/R11-S10]
- [x] 1.4 The leave guard of the form in `useRegionLeave`. Vitest: [web-import/R11-S8]

## 2. The image with the exercise (frontend/)

- [x] 2.1 The checkbox with its printed-answers hint, `crop` and `answersPrinted` in `RegionDraft`, `bannerValues` in `ui/EditorPane`, the chain before the exercise create, the two-places check. Vitest (`pages/ImportRegionImageBoth.test.tsx`): [web-import/R12-S1], [web-import/R12-S2], [web-import/R12-S3], [web-import/R12-S16], [web-import/R12-S20]
- [x] 2.2 The status line (per course, dropped with a gone lesson or part; `reread()` reports its lists to a callback, also from `retry()`), unknown and refused steps, the caption-not-added message, the held picture across both flows, the dialog bodies. Vitest: [web-import/R12-S4], [web-import/R12-S5], [web-import/R12-S6], [web-import/R12-S7], [web-import/R12-S8], [web-import/R12-S9], [web-import/R12-S10], [web-import/R12-S11], [web-import/R12-S12], [web-import/R12-S13], [web-import/R12-S14], [web-import/R12-S15], [web-import/R12-S17], [web-import/R12-S18], [web-import/R12-S19], [web-import/R12-S21], [web-import/R12-S22]

## 3. Fallback and failures (frontend/)

- [x] 3.1 "Save the region as an image instead" in `ImportRegionFailure` and `ImportRegionSetup`, through the optional `secondAction` slot of `ui/ErrorWithRetry` (other callers unchanged, their tests stay as they are). Vitest (`pages/ImportRegionImageFailures.test.tsx`): [web-import/R13-S1], [web-import/R13-S2]
- [x] 3.2 The texts of crop, item read and image create in both flows, the reads of the import and of lessons and parts, focus. Vitest: [web-import/R13-S3], [web-import/R13-S4], [web-import/R13-S5], [web-import/R13-S6], [web-import/R13-S7], [web-import/R13-S8], [web-import/R13-S9], [web-import/R13-S10]

## 4. E2E spec, shots and checks (frontend/)

- [x] 4.1 [web-import/R11-S11] in `e2e/importRegion.spec.ts`, following the rules of `design.md` "Tests" (`tap` on touch projects, wait for the visible state before measuring, no sleep, no font-dependent sizes, no focus assumption for Safari); verified by `scripts/frontend-files` on the file
- [x] 4.2 Shots of every entry of the shot list, as `.agents/zshots.md` says, drawn pages and invented texts only; verified by reading each image
- [x] 4.3 `scripts/full-build` is green, with the scenario coverage check (once, before the code gate)
- [x] 4.4 Read the new e2e test once more against the rules of 4.1 before the code gate; record the result in the report
- [x] 4.5 PR blocks: "Live check" with the live-check items of `design.md`; "Decisions to check" with Clarifications 11, 12, 13, 26 and 40 first; verified in the PR description

## Workflow follow-up

- [x] Code review gate (reviews, with the visual review).
- [x] Archive in the same PR. `main` had not changed `web-import` since the branch; the Purpose of `web-import` now names saving a region as an image, alone or with its exercise.
- [ ] Mark the PR ready for the final code owner review: `scripts/flow/pr-ready` runs right after the push of the commit that holds this line, so it stays open here.
