# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title (all IDs below are `web-translate/`). Read design.md before the first group. A slice runs only its own Vitest files and `scripts/frontend-files <check|format|test> <file>...`; every new test is proven able to fail. No e2e run (openspec/workflow.md "Test runs").

## 1. Text functions (Vitest)

- [x] 1.1 Add `web-translate` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`; proven by the script listing no unknown capability (the script runs in 6.2).
- [x] 1.2 `frontend/src/ui/translateText.ts`: the word rule port (checked against the fixture of `translation/R1-S5` and the backend's cases: U+0301, apostrophes, hyphen, soft hyphen), completion to words, block text with offsets, window and limits (design decision 1). Vitest: R1-S10, R1-S11, R1-S12, R1-S13, R1-S15, and the counting half of R1-S16, each on DOM fragments built in the test.

## 2. Marks in the item types (Vitest)

- [x] 2.1 `ui/Translatable.tsx` (no provider: the element alone) and the marks of the design's table in `ui/LessonItem.tsx` and the item views, with the text-segment spans in gap fill, dropdown and word box. Vitest asserts which elements carry `data-translate` and their text: the marking halves of R1-S5, R1-S6, R1-S7, R1-S8, R1-S9 (one table-driven file over all types, `items/translateMarks.test.tsx`, not a file per type); run the touched item tests to show the spans break nothing. `ui/AnswerFrame.tsx` is not edited.

## 3. The control: selection and button (Vitest)

- [x] 3.1 `ui/TranslateProvider.tsx` and the button: selection tracking, capture, DOM position, the positioning helper widened for a range, the label guard, the pure `ui/translatePlacement.ts`, limits and hints, `selectionTranslate` keys `action`, `tooManyWords`, `tooLong` in `en.json` and `ru.json` (design decisions 3 to 7). Vitest over a test provider with fixture items: R1-S1, R1-S5, R1-S6, R1-S7, R1-S8, R1-S9 (the button shown or not, and the context given to `translate`), R1-S14, R1-S16, R1-S18, R1-S19, R1-S20, R1-S21, R1-S23, R1-S24, R1-S25; and placement cases of `ui/translatePlacement.ts` (flip from 64rem, never above below it, clamp to the tab bar) titled [web-translate/R1-S22].

## 4. The panel and the dictionary button (Vitest)

- [x] 4.1 The dialog panel: loading, success, errors by code, retry, abort and stale answers, focus, Escape, Tab out, outside press, announcement, sheet and popover CSS, the rest of the `selectionTranslate` keys (design "Copy"). Vitest: R2-S1, R2-S2, R2-S3, R2-S4, R2-S5, R2-S6, R2-S7, R2-S8, R2-S10, R4-S4, R4-S5, R4-S6, R4-S7, R4-S8, R4-S9, R4-S10, R4-S11; the last-position run of R4-S7 and the plain-text run of R2-S2 are part of them.
- [x] 4.2 Add to dictionary in the panel: adding, added, duplicate, full, retry, not cancelled by closing; R3-S3 asserts `document.activeElement` is the dialog, R3-S6 a new alert element on a repeated failure. Vitest: R3-S3, R3-S4, R3-S5, R3-S6, R3-S7, and the loading, error and no-add-function halves of R3-S1.

## 5. Pages, API and e2e specs

- [ ] 5.1 API functions for the two translate endpoints (`apiRequest`, signal) and `lessonId`, `itemId` on the vocabulary entry; the provider on the three pages with D14, the raw `targetLanguage` in `useLessonPreview`. Vitest with stubbed `fetch`: R1-S2, R1-S3, R1-S4, R1-S17, R2-S9, R2-S11, R2-S12, R3-S1 (teacher preview), R3-S2.
- [ ] 5.2 `frontend/e2e/translate.spec.ts` with `page.route` mocks, for all 3 projects: R1-S22 (one test), R4-S1, R4-S2, R4-S3 (a click on the text before the range; `SKIP_WEBKIT_PHONE`), and the real-selection run of R4-S4 (Vitest covers its states in 4.1). Proven by `scripts/frontend-files check` and `format`, and by reading each test once more: it waits for the state it reads and depends on no font or macOS focus. Not run.

## 6. After the last slice

- [ ] 6.1 Compare the scenarios with what was built; every spec correction goes in one commit before the code review.
- [ ] 6.2 `scripts/full-build` once before the code gate request (with `scripts/check-scenario-coverage.sh`), in the background.
- [ ] 6.3 The shots of design "Shot list" by `.agents/zshots.md`, after the stack build succeeded.
- [ ] 6.4 The "Live check" block from design "Live-check items", saying that a real translation was not tried (no provider, no key); the "Decisions to check" block with D12, D6, D18, S1, S2 and the proposed `design-code.md` text.

## Workflow follow-up

- Reviews: the slice reviews, the whole-PR review (`code-gate-reviewer`) and the visual review of the shots; code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
