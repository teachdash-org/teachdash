# Tasks

Frontend only: one pass, no test review stop. Each scenario gets one Vitest or Playwright test with its ID at the start of the title. Targeted Playwright runs are on `desktop-chromium` (with `--grep-invert zshots` while a zshots spec exists).

## 1. The type, the picker and the editor (frontend/)

- [x] 1.1 Add `web-item-wordlist` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`
- [x] 1.2 Catalogue row, registry entry (`needsTargetLanguage`), a first View for the preview and the i18n keys in `en` and `ru`: [web-item-wordlist/R1-S1]
- [x] 1.3 Picker filter and the course's target language in `LessonPage`: [web-item-wordlist/R1-S2]
- [x] 1.4 Editor with its draft, rows, language select, counters and messages: [web-item-wordlist/R1-S3] to [web-item-wordlist/R1-S9]
- [x] 1.5 Update the existing tests that `design.md` "Existing tests that change" lists, with no assertion removed; the modified scenarios stay proven by their tests (R2-S2, R2-S19 and R2-S20 need no test change): [web-content-items/R2-S2], [web-content-items/R2-S19], [web-content-items/R2-S20], [web-content-items/R7-S1], [web-content-items/R12-S1] to [web-content-items/R12-S6], [web-content-items/R12-S9], [web-content-items/R13-S1], [web-content-items/R13-S2], [web-content-items/R13-S4], [web-content-items/R13-S5], [web-item-photo-answer/R1-S1], [web-homework/R1-S5], [web-item-word-box/R4-S1], [web-item-sort/R4-S1], [web-item-reorder/R4-S1] (the course of these three browser tests has no target language)
- [x] 1.6 Playwright (new `e2e/itemWordlist.spec.ts`, real backend): [web-item-wordlist/R1-S10]; run it with `typeCatalogueFit`, `itemWordBox`, `itemSort` and `itemReorder`

## 2. The student and preview view (frontend/)

- [x] 2.1 The View: language line, list, `lang`, the preview without add actions and the empty line: [web-item-wordlist/R2-S1] to [web-item-wordlist/R2-S3], [web-item-wordlist/R2-S5]
- [x] 2.2 Playwright: [web-item-wordlist/R2-S4]

## 3. Adding to the dictionary (frontend/)

- [ ] 3.1 The call in `api/studentLessons.ts`, the context from `StudentLessonPage`, marks, busy state and result line: [web-item-wordlist/R3-S1] to [web-item-wordlist/R3-S3], [web-item-wordlist/R3-S10]
- [ ] 3.2 Full, not applicable, failure, changed list and the fresh state after a new load: [web-item-wordlist/R3-S4] to [web-item-wordlist/R3-S8]
- [ ] 3.3 Playwright (`e2e/itemWordlist.spec.ts`, real backend): [web-item-wordlist/R3-S9]

## 4. Checks of the whole change

- [ ] 4.1 Targeted Playwright on the 3 projects for `itemWordlist`, `itemWordBox`, `itemSort`, `itemReorder`, `typeCatalogueFit`, `items`; lint, build and `scripts/check-scenario-coverage.sh`
- [ ] 4.2 Shots of the shot list, the PR "Live check" block, and the `design-code.md` text of `design.md` in the PR block "Decisions to check"

## Workflow follow-up

- [ ] 5.1 Code review gate (the main agent runs the full suite with it)
- [ ] 5.2 Archive in the same PR; update the Purpose of `web-content-items` only if its scope grew
- [ ] 5.3 Mark the PR ready for the final code owner review
