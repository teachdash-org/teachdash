# Tasks: ui-item-attempts-editor

Frontend only: no "Failing tests" section and no test review task. Each task group lands its own tests; test titles start with "[<scenario ID>]" (all IDs below are `web-content-items/...`). State, error and race scenarios are Vitest component tests with held responses in `pages/LessonPageSettings.test.tsx`; levels are in design.md "Test levels". Playwright in a slice: `npx playwright test <files> --project=desktop-chromium --grep-invert zshots` (phone runs in their project). The existing tests that the form of group 2 breaks (design.md "Existing tests that change") are changed in group 3, with no weaker assertion: they are red between the two groups, and the change is pushed for review only after both.

## 1. Client, flag and settings state (frontend)

- [x] 1.1 `Item.hint` and `Item.maxAttempts` in `api/items.ts` with `setItemHint` and `setItemAttempts`, two nulls on the draft item of `LessonPage.tsx`, in `valid` of `api/items.test.ts` and in the five `Item` factories (design decision 1). Verify: api tests of the paths, bodies, `DELETE` and malformed values; `tsc` passes.
- [x] 1.2 `autoChecked?: true` on its own line in `items/registry.ts` and in the ten entries (design decision 2). Verify: a Vitest test that the flagged codes are exactly the ten names.
- [x] 1.3 `useItemSettings` (design decisions 3 and 4). Verify: hook tests of clean and dirty following, typed blanks staying when the listed value does not differ from the base, blanks typed while a removal is being saved staying, the blank and CRLF comparison, `unknown`, `drop`, another item.

## 2. The form, saving and errors (frontend)

- [x] 2.1 `ui/ItemSettingsForm.tsx`, the left-column wrapper in `ui/EditorPane.tsx` (not `keepFieldClear`), copy in `en.json` and `ru.json` (design decisions 9 and 11; the two preview keys `attempt` and `showHint` come with 5.1). Verify: Vitest R25-S1 to S7.
- [x] 2.2 The save handler, note, announcement, busy state and focus (design decisions 5 to 7). Verify: Vitest R25-S9 to S16, S18 to S20, S32 (its success runs), S33.
- [x] 2.3 Errors, partial failure, the list read and the unknown outcome. Verify: Vitest R25-S17, S21 to S31, S32 (the failure runs, which need the field errors), S34.
## 3. Existing tests and the first e2e (frontend)

- [x] 3.1 The existing Vitest and e2e tests of design.md "Existing tests that change" (Tab and element lists, locators), `items.spec.ts` R8-S1 and `itemsPhone.spec.ts` R8-S33 extended. Verify: all of Vitest and the changed e2e files pass; R8-S1 in `en` and `ru`, R8-S33 on phone-chrome.
- [x] 3.2 The new `e2e/itemAttempts.spec.ts` with R25-S8 and S9 to S11. Verify: they pass.
- [x] 3.3 `ui/revealInPreview.ts` (design decision 12). Verify: `ui/revealInPreview.test.tsx` (nothing when the control is in view, on a pointer press or where the preview is not sticky), the Tab walk in `itemAttempts.spec.ts`, and `itemTrueFalse.spec.ts` R4-S5 green, unchanged.

## 4. Leaving, gone items and concurrency (frontend)

- [x] 4.1 Unsaved settings in every way out and their drop (design decision 8). Verify: Vitest R33-S1 to S6; R33-S4 also in e2e.
- [x] 4.2 The guard in both directions, the item Save and conflict beside the settings. Verify: Vitest R33-S7 to S11; S9 and S10 fail with the guard removed.
- [x] 4.3 Gone item, late answers, list reloads, layout and language. Verify: Vitest R33-S12 to S19; R33-S1 main path and the width switch of S18 in `itemAttempts.spec.ts`; the R3, R8 and R23 tests stay green, unchanged.

## 5. Preview box (frontend)

- [x] 5.1 `ui/HintPreview.tsx` in the preview box (design decision 10). Verify: Vitest R32-S1 to S7, and R32-S9 in `pages/LessonPreviewPage.test.tsx`; e2e R32-S4 and S8.

## 6. Russian, phones, keyboard and shots (frontend)

- [x] 6.1 Verify: Vitest R29-S1, S4, S5.
- [x] 6.2 e2e R29-S2 (360 px, `widenText`), R29-S3 (desktop-chromium and phone-chrome; Mobile WebKit moves no focus with Tab), R29-S6 (positions by bounding boxes) and R29-S7. Verify: they pass.
- [x] 6.3 Vitest, lint, format check, type check, the design token check and `scripts/check-scenario-coverage.sh` pass.
- [x] 6.4 The shots of design.md "Shot list" with the "before" crop from main.

## Workflow follow-up

- The test-runner role runs the full Playwright suite on all 3 projects after the last slice; then the final shots.
- Code review gate (code-gate-reviewer and visual-reviewer).
- Publish the live-check block and, in "Decisions to check", the items of the proposal's "Engineer must look", the changed existing tests, that nothing links `autoChecked` to the backend at build time, and the proposed `design-code.md` text.
- Archive the change in the same PR (update the Purpose of `web-content-items` if its scope grew).
- Mark the PR ready for the final code owner review.
