# Tasks

Frontend only, one pass, no tests gate. Each new Vitest test is proven able to fail; the report names the break and the failure. A slice runs only its own Vitest files and `scripts/frontend-files` on its changed files. `scripts/full-build` runs once before the code gate. No agent runs e2e. Vitest and e2e mock the import and draft requests; no test calls a real provider. `design.md` holds the files, texts, focus and announcements.

Existing tests keep their assertions, except that [web-import/R3-S13] gets "Add pages to a lesson" after "Select exercise". [web-import/R5-S1] changes only its GIVEN: its tests run on an import with no page draft (the stub of 1.2) and keep their assertions.

## 1. Drafts read, existing mocks and the select mode (frontend/)

- [x] 1.1 `api/pageDrafts.ts` (list, get, start, cancel, shape checks, the 40 limit). Vitest (`api/pageDrafts.test.ts`, no ID): paths, bodies and refused shapes
- [x] 1.2 Stub `GET /api/teacher/imports/{id}/drafts` as `{drafts: [], draftedPages: []}` in every Vitest helper that opens a ready import: `pages/ImportPage.test.tsx` (`backend()`, and the second `mockImplementation` of the upload-to-delete flow), `pages/ImportRegion.test.tsx`, `ImportRegionDraft.test.tsx`, `ImportRegionFailures.test.tsx`, `ImportRegionImage.test.tsx`, `ImportRegionImageBoth.test.tsx`, `ImportRegionImageFailures.test.tsx`. Without it their default 404 adds an alert and a second "Try again". `ImportsPage.test.tsx` and `LessonPageImport.test.tsx` open no viewer. Check the assertions on tab stops ([web-import/R4-S1] in `ImportRegion.test.tsx` compares the stops before and after the mode: the new button must be enabled when the first list is taken) and on requests (`ImportRegion*`: `requests(...)`, `mock.calls.at(-1)`); verified by these files passing with no changed assertion
- [x] 1.3 The list part of `pages/usePageDrafts.ts`, the toolbar button with its disabled order and reasons, the load error and the focus after its retry, the marks, the announced error line and the select mode (Left and Right still work), keys of `imports.pages` for them in `en` and `ru`; `ImportPage.test.tsx` gets the new stop in [web-import/R3-S13]. Vitest (`pages/ImportPagesSelect.test.tsx`): [web-import/R8-S1], [web-import/R8-S2], [web-import/R8-S3] (the one-page dialog part lands in 2.2). The `busyPage` reason is not needed here: nothing reads a draft before 3.1, which adds it with that read; until then a cancelled shown draft keeps the button disabled with no reason

## 2. Dialog and start (frontend/)

- [x] 2.1 `pages/useLessonTarget.ts` and `pages/ImportPagesDialog.tsx` with the notice, full and room lines, empty and failed states, their focus targets; the one-page entry. Vitest (`pages/ImportPagesDialog.test.tsx`): [web-import/R8-S4] in `en` and `ru`, and the one-page run of [web-import/R8-S3]
- [x] 2.2 Start in `usePageDrafts` (guard, lookup by the new draft's own read, refusals, a 409's draft over a shown result), focus and the start announcement; `ui/PageDraftPanel.tsx` with its heading only; `submitting` in `BUSY_KEYS`. Vitest (same file): [web-import/R8-S5], [web-import/R8-S6], [web-import/R8-S7], [web-import/R8-S8], [web-import/R8-S9]

## 3. Panel, following, stop and reload (frontend/)

- [x] 3.1 The shown draft, `usePolling` with `now: true`, titles, progress, rows, thumbnail marks (`PageThumbnails.module.css` change not needed: the slot already centres and widens for its mark and the badge does not wrap), announcements, focus after a 404, the panel's place and disclosure. Vitest (`pages/ImportPagesProgress.test.tsx`, fake timers): [web-import/R9-S1], [web-import/R9-S2], [web-import/R9-S3], [web-import/R9-S9]. The links, image block and "Close" that R9 scenarios name come with 4.1 and are asserted there
- [x] 3.2 Stop with its read after the 204, failure texts, the stopped-early banner, the gone lesson; `stopping` in `BUSY_KEYS`. Vitest (same file): [web-import/R9-S4], [web-import/R9-S5], [web-import/R9-S6] in `en` and `ru`, [web-import/R9-S7], [web-import/R9-S8]

## 4. Result and "Convert by region" (frontend/)

- [x] 4.1 Summary with the total counts, links, image block and "Close". Vitest (`pages/ImportPagesResult.test.tsx`): [web-import/R10-S1], [web-import/R10-S2], [web-import/R10-S5]
- [x] 4.2 The link handled in place, `select=1` (one address write), `forget()` in `useDraftPlace`. Vitest (same file): [web-import/R10-S3], [web-import/R10-S4]

## 5. E2E spec, shots and checks (frontend/)

- [ ] 5.1 New `e2e/importDraft.spec.ts`, import and draft requests mocked, courses and lessons real: [web-import/R9-S10] (also the thumbnail marks on one line and unclipped at 360). `tap` on touch projects, wait for the visible state before measuring, no fixed sleep, no font-dependent sizes (compare boxes with the window), no assumption that Safari focuses a pressed button; verified by `scripts/frontend-files` on the file
- [ ] 5.2 Stub the drafts read in `e2e/importRegion.spec.ts` (`mockImport`) and `e2e/imports.spec.ts` ([web-import/R3-S14], import `i1`; `i2` is failed and reads none; the upload tests use the real backend and need none). `frontend/screenshots/` holds images only, no helper; verified by `scripts/frontend-files` on the two files
- [ ] 5.3 Shots of every entry of the shot list, as `.agents/zshots.md` says, the `before` shot from the branch before the first production change (take it before group 1); verified by reading each image
- [ ] 5.4 Read the new and changed e2e specs once more against the rules of 5.1; record the result in the report
- [ ] 5.5 `scripts/full-build` is green, with the scenario coverage check (once, before the code gate)
- [ ] 5.6 PR blocks: "Live check" with the live-check items of `design.md`; "Decisions to check" with the "Engineer must look" list of `proposal.md`; verified in the PR description

## Workflow follow-up

- Code review gate (reviews, with the visual review).
- Archive in the same PR.
- Mark the PR ready for the final code owner review.
