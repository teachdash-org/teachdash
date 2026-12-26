# Tasks

One pass: tests and code together (`openspec/config.yaml`); no test review gate. Every test carries "[<scenario ID>]" at the start of its title. A slice runs only its own Vitest tests and `scripts/frontend-files <check|format|test> <file>...`. Every new or changed Vitest test is proven able to fail. Fixtures use our own invented texts and drawn pages, never a page of a book. `design.md` holds the functions, states, texts and failure table named below.

## 1. Geometry, overlay and the mode (frontend/)

- [ ] 1.1 `ui/regionGeometry.ts` with the functions of `design.md`, including the round trip through the server's formula. Vitest (`ui/regionGeometry.test.ts`, the cases of the table, titles with [web-import/R4-S2] or [web-import/R4-S4])
- [ ] 1.2 `ui/RegionSelect`: drag, two corners, keys, announcements, read-only form. Vitest (`ui/RegionSelect.test.tsx`): [web-import/R4-S2], [web-import/R4-S3], [web-import/R4-S4]
- [ ] 1.3 "Select exercise"/"Done" in `ImportPage`, `PageImage` children only when loaded, `PageViewer`'s setup column and tab stop, page keys off in the mode, too-small messages, the strings of the mode in `en.json` and `ru.json`. Vitest (`pages/ImportRegion.test.tsx`): [web-import/R4-S1], [web-import/R4-S5], [web-import/R4-S6]; (`pages/ImportPage.test.tsx`, changed, no assertion dropped): [web-import/R3-S13]; the other viewer tests pass unchanged

## 2. Type, course and the request (frontend/)

- [ ] 2.1 `api/imports.ts`: `listExtractors` and `extractDraft` with their parsers; proven by Vitest unit tests of the parsers in `api/imports.test.ts`, titled [web-import/R5-S6]
- [ ] 2.2 The setup column: lazy reads, offered types in picker order, course preselection, missing-value messages, strings in `en.json` and `ru.json`. Vitest: [web-import/R5-S1], [web-import/R5-S2], [web-import/R5-S3], [web-import/R5-S4], [web-import/R5-S5]
- [ ] 2.3 The request: fractions, one in flight, busy state, "Cancel", late answers; `imports.region.getting` added to `i18n/busyLabels.test.ts`. Vitest: [web-import/R5-S6], [web-import/R5-S7], [web-import/R5-S8], [web-import/R5-S9]

## 3. The draft and Save (frontend/)

- [ ] 3.1 The draft in `EditorPane` (`partTitle` optional), beside the page from 64rem and `phone` view below, the suggestion banner, arrows and controls hidden. Vitest (`pages/ImportRegionDraft.test.tsx`): [web-import/R6-S1], [web-import/R6-S2]; the `EditorPane` tests pass unchanged
- [ ] 3.2 Lesson and part pickers as their own component (design "What later changes may rely on"), `TextLink` `target`, no lesson and no part. Vitest: [web-import/R6-S3], [web-import/R6-S4]
- [ ] 3.3 Save and its failures, the unknown outcome, "Item saved.". Vitest: [web-import/R6-S5], [web-import/R6-S6], [web-import/R6-S7], [web-import/R6-S8]
- [ ] 3.4 Discard, the leave guard, the draft kept over a width change and a 404. Vitest: [web-import/R6-S9], [web-import/R6-S10]
- [ ] 3.5 Check the layout of D1 in the running app at 50rem and 64rem with a draft open: record what the footer does; if it fits at 50rem with no change of a shared file, report it to the orchestrator for a spec edit before going on

## 4. Failures and copy (frontend/)

- [ ] 4.1 The alert, its texts in `en` and `ru`, ways on and focus. Vitest (`pages/ImportRegionFailures.test.tsx`): [web-import/R7-S1], [web-import/R7-S2], [web-import/R7-S3], [web-import/R7-S7], [web-import/R7-S8]
- [ ] 4.2 400, 404 and 409 `IMPORT_NOT_READY` with the import, courses and types read again. Vitest: [web-import/R7-S4], [web-import/R7-S5], [web-import/R7-S6]

## 5. E2E specs and shots (frontend/)

- [ ] 5.1 `e2e/importRegion.spec.ts` with drawn pages and mocked import requests: [web-import/R4-S7] (desktop only, `page.mouse`), [web-import/R4-S8] (all projects, `tap`/`click` at positions), [web-import/R6-S11]; verified by `scripts/frontend-files check` and by reading that the titles start with these IDs
- [ ] 5.2 Shots of the working state for the shot list of `design.md`, the "before" toolbar from `main`; verified by reading each image

## 6. Checks of the whole change

- [ ] 6.1 `scripts/full-build` is green, with the scenario coverage check
- [ ] 6.2 Final shots and crops of the shot list, drawn pages only
- [ ] 6.3 PR blocks: "Live check" with the live-check items of `design.md`; "Engineer must look" with D1, D4/D5 (Enter does not send), D10 (wording), D13 (new tab) and 25 of the proposal; the changed existing test (R3-S13)

## Workflow follow-up

- Code review gate (reviews, with the visual review).
- Archive in the same PR. Before it, if `main` changed `web-import/R3`, copy it again and redo the one-line edit of R3-S13.
- Mark the PR ready for the final code owner review.
