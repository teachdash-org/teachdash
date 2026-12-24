# Tasks

A frontend change: no "Failing tests" section and no test review task. Every test title starts with `[<scenario ID>]`. Strings, focus rules and states are in `design.md`.

## 1. Frontend: the "Move" button in the editor head

- [x] 1.1 Before the first production-code change, take the "before" crops of the editor head and of a failed "Close all" confirmation into `frontend/screenshots/ui-item-move/before/` (`.agents/zshots.md`); verify the files exist
- [x] 1.2 Add `items.move.action` and `actionFor` (`en`, `ru`) and the "Move" button to `ui/EditorPane.tsx` (design D2), then measure first: the head's need against the column in `en` and `ru` at 1024, 1280 (tree shown and hidden) and 1440. Verify the numbers are recorded in the PR; a part of R3-S1, S2 or S27 that proves false is corrected in the delta (the one spec-correction commit before the code review)
- [x] 1.3 Update the existing tests of `design.md` "Existing tests the fourth button changes", dropping no assertion, and extend the listed ones with "Move"; verify with Vitest and targeted `desktop-chromium` runs of `items.spec.ts` and a `phone-safari` run of `itemsPhone.spec.ts`
- [x] 1.4 Add tests for web-content-items R3-S32; verify they pass

## 2. Frontend: the close confirmations follow R50

- [x] 2.1 `ConfirmCloseDialog` passes `body` and `error` to `Dialog` and drops its own `Text` and `StatusMessage` (design D13); add a Vitest test titled `[web-client/R50-S1] [web-client/R50-S4]` for "Close all" and "Close for all" (description, error after both buttons) and a Playwright test titled `[web-client/R50-S3]` for the anchored top and the body colour; verify they fail without the change and pass with it, and `StudentLessonsBulk.test.tsx`, `StudentLessonsForAll.test.tsx` and `studentLessonsBulk.spec.ts` pass unchanged

## 3. Frontend: the dialog and a move inside the lesson

- [x] 3.1 Add `moveItemToPart` to `api/items.ts` and the `en` and `ru` keys of `design.md` "Copy"; verify with a Vitest test of the request path and body and the i18n key tests
- [x] 3.2 Add `pages/useMoveTarget.ts` and `pages/MoveItemDialog.tsx` (choose step) and wire the press into `LessonPage.tsx` (design D3, D4); verify with tests in `pages/MoveItem.test.tsx` for web-content-structure R17-S1, S2, S3, S4, S5, S14 and web-content-items R3-S33, S34; the dialog is in `anyDialog` and `closeDialogs()` with its `fallbackFocus` (design D5)
- [x] 3.3 A move inside the lesson (design D9); with the target loaded and not loaded; verify with tests for R17-S6, S23, S24 (first run) and, from the first step, R17-S9 and S10

## 4. Frontend: the confirm step, a move to another lesson, failures

- [ ] 4.1 Add the confirm step (design D5); verify with tests for R17-S7, S8, S9, S10, the description and error place titled also `[web-client/R50-S1] [web-client/R50-S4]`
- [ ] 4.2 A move to another lesson: the page, the status and link (`ui/TextLink` gets `onClick`), the target lesson's count (design D9, D10); verify with tests for R17-S11, S12, S13, S24 (second run) and web-content-structure R21-S15
- [ ] 4.3 Failures (design D7, D8, D11, D12); verify with tests for R17-S15 to S21
- [ ] 4.4 Add the Vitest tests for R26-S1 and R26-S2; verify they pass

## 5. Frontend: browser checks

- [ ] 5.1 Add `e2e/moveItem.spec.ts` with tests for R26-S3, S4, S5, S6 and R17-S22 against the real backend; verify with a targeted `desktop-chromium` run and a `phone-safari` run of the phone tests
- [ ] 5.2 Take the shot list and do the live-check items of `design.md`; verify the files are in `frontend/screenshots/ui-item-move/` and the live checks are recorded
- [ ] 5.3 Run `scripts/check-scenario-coverage.sh`, `openspec validate ui-item-move --strict` and the frontend lint and build; verify all pass

## Workflow follow-up

- The `test-runner` role runs the full suite on all 3 projects after the last slice.
- Put the items marked "Engineer must look" and "Decisions to check" in `proposal.md`, and the `design-code.md` "Button roles" and "Builder" wording for the fourth head button, into the PR block "Decisions to check".
- Code review gate.
- Archive in the same PR; add moving of items to the Purpose of `openspec/specs/web-content-structure/spec.md`.
- Mark the PR ready for the final code owner review.
