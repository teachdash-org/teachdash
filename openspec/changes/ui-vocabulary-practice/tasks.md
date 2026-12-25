# Tasks

Every test carries "[web-vocabulary/<ID>]" at the start of its title. One pass: tests and
code together. Vitest runs use `--maxWorkers=4` while another clone runs tests. Playwright
in a slice runs only the spec files of the changed pages, on desktop-chromium,
phone-chrome and phone-safari, against a freshly built stack (`design.md`, "Run load
rules"). The practice endpoints are answered with `page.route` mocks, except R9-S4. Every
string is added in `en` and `ru` (`design.md`, "Copy"). The full e2e suite is not run by a
slice: the main agent starts it on GitHub Actions.

## 1. Marker, "Practise" button and navigation (frontend/)

- [x] 1.1 `api/vocabulary.ts`: type and check `practice` (absent reads as null), with unit tests for absent, null, a value and a malformed one; the fixture `{ correct: 1 }` becomes a valid value and the other existing list, page and e2e fixtures stay as they are and green; `ui/LearnedMarker` in the rows. Vitest: [R9-S1], the edit part of [R9-S3]
- [x] 1.2 "Practise" in the dictionary header with its states and hint; the Tab order of the modified R3-S1 (change the existing test; an e2e Tab order change is not needed: no e2e test walks the dictionary page). Vitest: [R3-S1], [R6-S3], [R6-S4]
- [x] 1.3 `ui/Rail.tsx` `end: false`, the route with its role guard and the page shell (h1, back link, title bar). Vitest: [R6-S1], [R6-S2], [R6-S5]
- [x] 1.4 Playwright: [R9-S2] in `vocabulary.spec.ts`; the other tests of that file stay green

## 2. Start view (frontend/)

- [x] 2.1 The batch call with response checking and its unit tests; `ui/ChoiceGroup`, `Choice` `disabled`; the start view with loading, load error, no words, all learned and pair choice. Vitest: [R6-S6], [R6-S8], [R6-S9], [R6-S11]
- [x] 2.2 "Start": busy, failure, 409 and empty batch. Vitest: [R6-S7], [R6-S10], [R6-S12], [R6-S13]
- [x] 2.3 `e2e/practice.spec.ts`: [R6-S14]

## 3. Questions and feedback (frontend/)

- [x] 3.1 The answer call with response checking and its unit test for a 200 that is not a result; `ui/PracticeOptions`; both question kinds and the feedback. Vitest: [R7-S1], [R7-S2], [R7-S3], [R7-S4], [R7-S5], [R7-S7], [R7-S8], [R7-S9]
- [x] 3.2 Keys, held Enter and Space, failures and the skip line. Vitest: [R7-S10] (digits and where they are inert), [R7-S11], [R7-S12], [R7-S13], [R7-S15], [R7-S19]
- [x] 3.3 Playwright (`practice.spec.ts`): [R7-S20]; and what jsdom cannot prove: [R7-S6], [R7-S21], [R7-S22], Enter held on an option of [R7-S3], Enter and Space on the options of [R7-S10], Enter in the input of [R7-S5], and the digits of [R7-S1] shown on desktop-chromium and absent on the phone projects

## 4. Summary and the end of a session (frontend/)

- [x] 4.1 The summary and "Practise again". Vitest: [R8-S1], [R8-S2], [R8-S3], [R8-S4], [R8-S5], [R8-S6]
- [x] 4.2 "End session", the deleted last word and leaving. Vitest: [R7-S14] (also the failed reload), [R7-S16], [R7-S17], [R7-S18]
- [x] 4.3 Playwright (`practice.spec.ts`): [R8-S7]; real backend: [R9-S4], which also proves the reload part of [R9-S3]
- [x] 4.4 Correct the comments in `src/moreMenu.test.tsx`, `src/ui/Rail.test.tsx` and `e2e/fixtures/rail.tsx` that say the real role lists are too short for "More"; no assertion changes, and those tests stay green

## 5. Checks of the whole change

- [x] 5.1 `npm run lint`, `npm run build`, Vitest and `scripts/check-scenario-coverage.sh` pass with no pending `web-vocabulary` ID
- [ ] 5.2 Final shots of the shot list (`design.md`), by `.agents/zshots.md`
- [ ] 5.3 PR "Live check" block from the live-check items, with `scripts/flow/pr-block live-check`; the text of `design.md` "Decisions to check" goes into the PR block

## Workflow follow-up

- The main agent runs the full 3-project suite on GitHub Actions.
- Code review gate.
- Archive the change in the same PR, and widen the Purpose of `openspec/specs/web-vocabulary/spec.md` by hand to: "The student's dictionary in the web client: the words grouped by lesson with search and paging, adding, editing and deleting them, practising them by choosing the translation or typing the word, and what is learned, in English and Russian, on desktop and phones, and by keyboard."
- Mark the PR ready for the final code owner review.
