# Tasks: ui-lesson-page-leftovers-2

Frontend only: no "Failing tests" section. In every slice the new tests are written first and run on the present code; they MUST fail at their THEN step before the fix (the proof of the bug), except the runs that guard behaviour that stays. Test titles start with "[<scenario ID>]". Playwright in a slice: `npx playwright test --project=desktop-chromium --grep-invert zshots -g "<ids>"` (phone runs in their project).

## 1. Gone rows and parts (#953, #964)

- [x] 1.1 #953: add failing tests `[web-content-items/R1-S43]` in `frontend/src/pages/ItemEditor.test.tsx` (beside the list-answer run near line 1513, which presses no "Close item" today): item runs (next, several gone, previous, none, the Save-404 variant), part runs (next, several gone, none, the Save-404 variant with no request and no part alert), the phone width run. Verify: they fail on "focus is on ...".
- [x] 1.2 Fix #953 with the next-surviving-neighbour helper of design decision 1. Verify: 1.1 green; `[web-content-items/R8-S20]`, `R1-S39`, `R1-S42`, `R3-S13` and `R3-S28` tests stay green in Vitest and `e2e/items.spec.ts`.
- [x] 1.3 #964: add failing tests `[web-content-items/R1-S38]` in `frontend/src/pages/LessonPage.test.tsx` beside the runs near lines 2269 and 2293: focus on the tree link of "Words"; both "Words" and "Dialogues" gone; nothing focused (guard); and in `frontend/e2e/items.spec.ts` the drawer run at 72rem (jsdom has no inertness). Verify: the tree and drawer runs fail on focus.
- [x] 1.4 Fix #964 with design decision 2. Verify: 1.3 green; the existing `R1-S38` tests and `[web-content-structure/R12-S11]`, `R11-S11` stay green.

## 2. Late answers and the notice (#954, #955, #962)

- [ ] 2.1 #954: change the 404 run of `[web-content-items/R8-S35]` in `frontend/e2e/items.spec.ts` (near line 7649; it asserts that the row stays): the row goes, count "2 items", no banner, no list request. Add the 404 run on a phone beside `frontend/e2e/itemsPhone.spec.ts` near line 1620, `[web-content-items/R8-S38]` (next, previous, only item, the desktop run, the select-mode runs with a disabled neighbour) and `[web-content-items/R8-S39]`. Verify: the removal runs fail because the row stays; R8-S39 guards present behaviour.
- [ ] 2.2 Fix #954 with design decision 3. Verify: 2.1 green.
- [ ] 2.3 #955: add a unit test `[web-content-items/R1-S44]` in `frontend/src/pages/useItems.test.tsx` beside the reload-alert case near line 244 (which stays unchanged) and page tests `[web-content-items/R1-S44]` and `[web-content-items/R1-S45]` in `frontend/src/pages/ItemEditor.test.tsx`. Verify: the create runs fail because the alert stays; R1-S45 guards present behaviour.
- [ ] 2.4 Fix #955 with design decision 4. Verify: 2.3 green; `R2-S28` and `R3-S13` tests stay green.
- [ ] 2.5 #962: add failing tests `[web-content-structure/R9-S44]` in `frontend/src/pages/LessonPageActions.test.tsx` beside R9-S43 (near line 2039): create (and below 64rem), first Save, Save 200 and 409, create 404, item move 200, 404 and held list, part delete 204 and 404, part rename 200 and 404, part move 200 and 404, part create; every run asserts no request and unmoved focus. Verify: each run fails on an announcement, the address, a request or focus, except the runs that guard present behaviour. Also a unit test without a scenario in `LessonPage.test.tsx`: an items "Try again" that answers 404 after the not-found state sends no parts request and leaves the focus where it is (the `reloadPartsFor` guard of design decision 5).
- [ ] 2.6 Fix #962 with design decision 5, the guard or part lock released before every early return. Verify: 2.5 green; R9-S43 stays green.

## 3. Focus across 64rem (#963)

- [ ] 3.1 Add failing tests `[web-content-items/R1-S46]`, `R1-S47`, `R1-S48` and `R1-S49` (each title starting with its full ID) in `frontend/src/pages/ItemEditor.test.tsx` with `setWide` in both directions (caret and selection, a repeated row field, Up, Delete, heading, "Close item", "Keep the current audio", the numeric "Remove question 2?" dialog, the skip link, the "Discard changes?" dialog), plus a unit test of the restore for the heading fallback (no Title field), and one desktop Playwright test `[web-content-items/R1-S46]` in `frontend/e2e/items.spec.ts` with `setViewportSize` 1100 <-> 1000 (title caret and "Close item"). Verify: the R1-S46 and R1-S47 runs fail with focus on `<body>`; R1-S48 and R1-S49 guard present behaviour.
- [ ] 3.2 Implement design decision 7 in `ui/EditorPane.tsx` and `LessonPage.tsx`. Verify: 3.1 green; `[web-content-items/R8-S11]`, `R1-S37`, `R8-S33` and `ui/EditorPane.test.tsx` stay green.

## 4. Preview title (#957)

- [ ] 4.1 Add a failing test `[web-content-items/R21-S11]` in `frontend/src/pages/LessonPreviewPage.test.tsx` (beside the runs near line 935): state title "Old", list answers "New"; phone width; failed course or parts request; failed lessons request. Verify: the "New" runs fail because the `h1` reads "Old".
- [ ] 4.2 Fix the `h1` (design decision 9). Verify: 4.1 green; `R21-S4` and the not-found tests of the preview stay green.

## 5. Final checks

- [ ] 5.1 Vitest, lint, type check, `check-design-tokens` and `scripts/check-scenario-coverage.sh` pass.
- [ ] 5.2 Full Playwright suite on desktop-chromium, phone-chrome and phone-safari (test-runner).
- [ ] 5.3 The shots of design.md "Shot list".
- [ ] 5.4 Publish the live-check items of design.md in the PR.

## Workflow follow-up

- Code review gate (code-gate-reviewer and visual-reviewer).
- Comment on #695 per design decision 8, if the main agent has not posted it yet.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
