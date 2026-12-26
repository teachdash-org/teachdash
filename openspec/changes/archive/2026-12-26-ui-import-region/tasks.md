# Tasks

One pass: tests and code together (`openspec/config.yaml`); no test review gate. Every test carries "[<scenario ID>]" at the start of its title. A slice runs only its own Vitest tests and `scripts/frontend-files <check|format|test> <file>...`. Every new or changed Vitest test is proven able to fail. The scenarios of a group are proven at the end of the group: a task names the ones it writes, and one that needs a control of a later task of the group passes with that task. Fixtures use our own invented texts and drawn pages, never a page of a book. `design.md` holds the functions, states, texts and failure table named below.

## 1. Geometry, overlay and the mode (frontend/)

- [x] 1.1 `ui/regionGeometry.ts` with the functions of `design.md`, including the round trip through the server's formula, and `resizeByStep` that stops at the page's edge and never shrinks a side under 32. Vitest (`ui/regionGeometry.test.ts`, the cases of the table, titles with [web-import/R4-S2] or [web-import/R4-S4])
- [x] 1.2 `ui/RegionSelect`: drag, two corners, keys, announcements, read-only form. Enter calls the page on keyup. Vitest (`ui/RegionSelect.test.tsx`): [web-import/R4-S2], [web-import/R4-S3], [web-import/R4-S4] (the Enter step proven on the callback)
- [x] 1.3 "Select exercise"/"Done" in `ImportPage`, `PageImage` children only when loaded, `PageViewer`'s setup column and tab stop, page keys off in the mode, too-small messages, the strings of the mode in `en.json` and `ru.json`. Vitest (`pages/ImportPage.test.tsx`, changed, no assertion dropped): [web-import/R3-S13]; the other viewer tests pass unchanged

## 2. Type, course and the request (frontend/)

- [x] 2.1 `api/imports.ts`: `listExtractors` and `extractDraft` with their parsers; proven by Vitest unit tests of the parsers in `api/imports.test.ts`, titled [web-import/R5-S6]
- [x] 2.2 The setup column: lazy reads, offered types in picker order, course preselection, missing-value messages, strings in `en.json` and `ru.json`. Vitest: [web-import/R5-S1], [web-import/R5-S2], [web-import/R5-S3], [web-import/R5-S4], [web-import/R5-S5]
- [x] 2.3 The request: fractions, one in flight, busy state, "Cancel", late answers; `imports.region.getting` added to `i18n/busyLabels.test.ts`. Vitest: [web-import/R5-S6], [web-import/R5-S7], [web-import/R5-S8], [web-import/R5-S9]
- [x] 2.4 The scenarios of the mode that need the selects, the choices and "Get draft", with Enter focusing that button. Vitest (`pages/ImportRegion.test.tsx`): [web-import/R4-S1], [web-import/R4-S5], [web-import/R4-S6]

## 3. The draft and Save (frontend/)

- [x] 3.1 The draft in `EditorPane` (`partTitle` optional), beside the page from 64rem as in design "Draft layout" (flex parent, no CSS change of the pane) and `phone` view below, at every width the editor's top brought to the window's top, the suggestion banner in `notice` and in the announcement, arrows and controls hidden. Vitest (`pages/ImportRegionDraft.test.tsx`): [web-import/R6-S1], [web-import/R6-S2]; the `EditorPane` tests pass unchanged
- [x] 3.2 Lesson and part pickers as their own component (design "What later changes may rely on"), in the `notice` slot, the choice kept for the next draft of the course, focus after "Try again" and "Check again", `TextLink` `target` with the hidden hint, no lesson and no part. Vitest: [web-import/R6-S3], [web-import/R6-S4]
- [x] 3.3 Save and its failures with their focus, fields inert while saving (`lockWhileSaving`), the reads after a 404, the unknown outcome with `bannerAction`, "Item saved." and when it goes. Vitest: [web-import/R6-S5], [web-import/R6-S6], [web-import/R6-S7], [web-import/R6-S8]
- [x] 3.4 Discard, the leave guard with its other text while saving (`leaveSavingBody`), the draft kept over a width change and a 404. Vitest: [web-import/R6-S9], [web-import/R6-S10]
- [x] 3.5 Check the layout in the running app with a draft open, from 64rem in a window 720 px high and at 50rem: record what the footer does and report it for the PR block "Decisions to check"; 64rem stays and no spec changes

## 4. Failures and copy (frontend/)

- [x] 4.1 The alert, its texts in `en` and `ru`, ways on and focus. Vitest (`pages/ImportRegionFailures.test.tsx`): [web-import/R7-S1], [web-import/R7-S2], [web-import/R7-S3], [web-import/R7-S7], [web-import/R7-S8]
- [x] 4.2 400, 404 and 409 `IMPORT_NOT_READY` with the import, courses and types read again, as part of the request (busy, "Cancel", late answers, a failed read). Vitest: [web-import/R7-S4], [web-import/R7-S5], [web-import/R7-S6]

## 5. E2E specs and shots (frontend/)

- [x] 5.1 `e2e/importRegion.spec.ts` with drawn pages and mocked import requests: [web-import/R4-S7] (desktop only, `page.mouse`), [web-import/R4-S8] (all projects, `tap`/`click` at positions), [web-import/R6-S11] (window at least 720 px high, after the draft has opened; it waits for the editor's heading to have focus before it reads positions); verified by `scripts/frontend-files check` and by reading that the titles start with these IDs
- [x] 5.2 Shots of the working state for every entry of the shot list of `design.md`, the "before" toolbar from `main`; verified by reading each image

## 6. Checks of the whole change

- [x] 6.1 `scripts/full-build` is green, with the scenario coverage check
- [x] 6.2 Final shots and crops of the shot list, drawn pages only
- [x] 6.3 PR blocks: "Live check" with the live-check items of `design.md`; "Engineer must look" with D1, D4/D5 (Enter does not send), D10 (wording), D13 (new tab) and 25 of the proposal; the changed existing test (R3-S13)

## Workflow follow-up

- [x] Code review gate (reviews, with the visual review).
- [x] Archive in the same PR. `main` had not changed `web-import/R3` since the branch; the Purpose of `web-import` now names the region, the draft and saving it.
- [ ] Mark the PR ready for the final code owner review: `scripts/flow/pr-ready` runs right after the push of the commit that holds this line, so it stays open here.
