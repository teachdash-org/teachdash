# Tasks: ui-item-teacher-only

Frontend only: no "Failing tests" section. Each task group lands its own tests; test titles start with "[<scenario ID>]". States and races are Vitest component tests with held responses (`pages/LessonPage*.test.tsx` or a new `pages/LessonPageHidden.test.tsx`); the main path on the real backend, the preview, 360 px, Russian and keyboard are Playwright. Playwright in a slice: `npx playwright test <files> --project=desktop-chromium --grep-invert zshots` (phone runs in their project).

## 1. Field, marker, select mode and preview (frontend)

- [x] 1.1 `Item.teacherOnly` read as `=== true` in `frontend/src/api/items.ts`, `false` on the draft item of `LessonPage.tsx` (design decision 1). Add `teacherOnly: false` to `valid` in `src/api/items.test.ts` (its `toEqual` assertions on listed and saved items would otherwise fail) and to the typed `Item` literals of `ui/ItemRows.test.tsx`, `ui/EditorPane.test.tsx`, `items/gapFill/entry.test.tsx`, `pages/useItemDraft.test.tsx` and `pages/useItems.test.tsx` (they would not compile). No assertion changes. Verify: Vitest and the type check pass.
- [x] 1.2 The `icon` prop of `ui/StatusBadge.tsx` becomes optional, with no SVG when it is absent; no new icon (design decision 11). Verify: the type check and the existing badge tests pass; the badge without SVG is asserted by the tests of 1.3.
- [x] 1.3 The text-only badge (`wrapLabelOnNarrow`) in the item row (with the row's accessible name) and under the position line of the head, the preview line, none in the gone state; copy in `en.json` and `ru.json` beside their sections. Verify: component tests of the rows and the head in `ui/ItemRows.test.tsx` and `ui/EditorPane.test.tsx` (no scenario ID; R23-S6 and S29, which also check the box, are proven in 2.1).
- [x] 1.4 Select mode (design decision 9). Verify: Vitest `[web-content-items/R23-S30]` and `[web-content-items/R23-S31]`; the `web-homework` R1 tests stay green.
- [x] 1.5 Preview page (design decision 10). Verify: Vitest `[web-content-items/R22-S14]` in `pages/LessonPreviewPage.test.tsx` (hidden items, emptied part, part "Try again"), failing before the filter; Playwright `[web-content-items/R22-S14]` in `frontend/e2e/lessonPreview.spec.ts` (items hidden through the API, also listed on the lesson page); the other R22 tests stay green.

## 2. The checkbox and its requests on the lesson page (frontend)

- [x] 2.1 The client call and the checkbox as the last row of the head, shown for saved items that are not gone (design decisions 2 to 4): guard, pending state, success, announcement. Verify: Vitest `[web-content-items/R23-S1]`, `R23-S2`, `R23-S3`, `R23-S4`, `R23-S5`, `R23-S6`, `R23-S29`, `R23-S7`, `R23-S8`, `R23-S9`, `R23-S10`, `R23-S11`; R23-S8 to S10 use held responses. In the same task, because the head checkbox is new on the page: `[web-homework/R1-S3]` in `pages/LessonPage.test.tsx` and `[web-homework/R1-S11]` in `frontend/e2e/homeworkSelect.spec.ts` count all checkboxes of the page to say "no row checkboxes"; scope their locators to the item rows (`[data-item-id]`), the assertion (zero) stays. A fresh `reviewer` checks the diff of these two tests. The new head checkbox also met three other tests, changed the same way with no assertion dropped: `[web-content-items/R7-S3]` (the head's checkbox is the only input of the pane), `[web-homework/R3-S9]` (no checkbox in the item rows) and `[web-content-items/R11-S5]` in `items/gapFill/View.test.tsx` (the checkbox is not read as the Title field).
- [x] 2.2 Failures (design decisions 5 and 6): 409, the alert slot shared with a failed move, 5xx and network with the list read, 401, 403. Verify: Vitest `[web-content-items/R23-S12]` to `R23-S20`; `[web-content-items/R3-S11]` and the R8 tests stay green.
- [x] 2.3 404 and a list without the item: extract the gone path of `onMoveItem` and call it from all (design decision 7). Verify: Vitest `[web-content-items/R23-S21]`, `R23-S22`, `R23-S23`; the `R3-S13`, `R3-S28`, `R3-S29` and `R3-S30` tests stay green, unchanged.
- [x] 2.4 The item or page left while the call runs (design decisions 4 and 8). Verify: Vitest `[web-content-items/R23-S24]` to `R23-S28` and `R23-S32`; `[web-content-structure/R9-S44]` stays green.
- [x] 2.5 Add the checkbox step to the Tab walk of the `[web-content-items/R8-S1]` test in `frontend/e2e/items.spec.ts` (after "Move" comes the checkbox, then "Title"): the walk breaks by the new stop and gains one assertion. Besides it, only `[web-content-items/R1-S22]` changes: the checkbox is one more label of the pane in the UI language, so its expected list of such nodes has one `true` more (open PRs #1080 and #1047 edit the file too). Verify: the R8-S1 test passes in `en` and `ru`.

## 3. End to end, Russian, phones, keyboard and shots (frontend)

- [x] 3.1 New `frontend/e2e/itemTeacherOnly.spec.ts` on the real backend: `[web-content-items/R23-S4]` with S5 (hide, reload, show again, the requests sent; focus is asserted only after a keyboard press), `[web-content-items/R23-S13]` (an item in a homework), `[web-content-items/R23-S30]`. Verify: passes on desktop-chromium.
- [x] 3.2 In the same file `[web-content-items/R24-S1]` (`ru`), `[web-content-items/R24-S2]` (360 and 320 px, `en` and `ru`, no side scroll, badge shown in full, its words wrapped only when they do not fit, target at least 24 px), `[web-content-items/R24-S3]` (desktop keyboard) and `[web-content-items/R24-S4]` (phone keyboard, on phone-chrome; Mobile WebKit moves no focus with Tab). Verify: passes on the three projects for the phone and desktop runs.
- [x] 3.3 Check that these stay green with no edit: `frontend/e2e/items.spec.ts` R3-S1 to S5, R3-S11, R3-S27, R3-S31 and R14 (head geometry and tab order: the checkbox is inside the head block and after the buttons), `itemsPhone.spec.ts` R3-S3 (phone button order), `russianFit.spec.ts` R1-S27, `typeCatalogueFit.spec.ts` R13-S5, `homeworkSelect.spec.ts` (apart from the R1-S11 locator of 2.1) and `itemDraft.spec.ts`. Verify: targeted runs pass; a failure is fixed in the code, no assertion weakened.
- [x] 3.4 Vitest, lint, type check, the design token check and `scripts/check-scenario-coverage.sh` pass.
- [x] 3.5 The shots of design.md "Shot list", with the "before" crop from main.

## Workflow follow-up

- The test-runner role runs the full Playwright suite on all 3 projects after the last slice.
- Code review gate (code-gate-reviewer and visual-reviewer).
- Publish the live-check items and, in "Decisions to check", the lesson tree deviation, the text-only badge, the changed existing tests and the proposed `design-code.md` text.
- After #1080 is merged, check whether the lesson tree lists items (proposal decision 8).
- Archive the change in the same PR (update the Purpose of `web-content-items` if its scope grew).
- Mark the PR ready for the final code owner review.
