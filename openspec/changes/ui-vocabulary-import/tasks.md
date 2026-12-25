# Tasks

One pass: tests and code together (`openspec/config.yaml`); no test review gate. Every test carries "[<scenario ID>]" at the start of its title. Playwright mocks the import and courses endpoints with `page.route`; a slice runs only the spec files of the changed pages, on desktop-chromium, against a freshly built stack. The full suite is the main agent's (GitHub Actions). Vitest runs use `--maxWorkers=4` while another clone runs tests.

## 1. The dialog and the student's page (frontend/)

- [x] 1.1 The counting function and `importWords` in `api/vocabulary.ts`, proven by their Vitest unit tests and by 1.3
- [x] 1.2 `ui/`: the full-screen variant of `Dialog`, `TextArea` (`hint` as a node, `spellCheck`), the sample-word map; the existing `ui/` tests pass unchanged
- [x] 1.3 The "Import" button, `VocabularyImportDialog.tsx`, its counter and limits, send and busy state, strings in `en` and `ru`. Vitest: [web-vocabulary/R10-S1], [web-vocabulary/R10-S2], [web-vocabulary/R10-S3], [web-vocabulary/R10-S4], [web-vocabulary/R10-S5], [web-vocabulary/R10-S18]. Add the busy label to `i18n/busyLabels.test.ts` if that test lists labels
- [ ] 1.4 Results: the first-page method of `useVocabularyList`, counts, the partial result, the page message. Vitest: [web-vocabulary/R10-S6], [web-vocabulary/R10-S7], [web-vocabulary/R10-S8], [web-vocabulary/R10-S9], [web-vocabulary/R10-S11], [web-vocabulary/R10-S17]. Playwright (`e2e/vocabulary.spec.ts`): [web-vocabulary/R10-S10]
- [ ] 1.5 Errors, with the refusal recovery shared with the add dialog (the add dialog's tests pass unchanged). Vitest: [web-vocabulary/R10-S12], [web-vocabulary/R10-S13], [web-vocabulary/R10-S14], [web-vocabulary/R10-S15], [web-vocabulary/R10-S16], [web-vocabulary/R10-S19]
- [x] 1.6 Change the existing tests of `design.md` "Changed existing tests", dropping no assertion: `VocabularyPage.test.tsx` [web-vocabulary/R3-S1], `TeacherVocabularyPage.test.tsx` [web-vocabulary/R4-S2] and [web-vocabulary/R5-S1]; all three pass

## 2. The teacher's page, phone and keyboard (frontend/)

- [ ] 2.1 The teacher's texts and states in the dialog. Vitest: [web-vocabulary/R11-S1], [web-vocabulary/R11-S2], [web-vocabulary/R11-S3], [web-vocabulary/R11-S4], [web-vocabulary/R11-S5]
- [ ] 2.2 Phone layout, accessibility and keyboard. Playwright (`e2e/teacherVocabulary.spec.ts`): [web-vocabulary/R11-S6], [web-vocabulary/R11-S7]
- [ ] 2.3 Correct the `holdLead` comment in `VocabularyScreen.tsx` as in `design.md`; verified by reading the diff

## 3. Checks of the whole change

- [ ] 3.1 Targeted Playwright on desktop-chromium, phone-chrome and phone-safari: `vocabulary`, `teacherVocabulary`, `practice`; lint, build, Vitest and `scripts/check-scenario-coverage.sh` pass
- [ ] 3.2 Final shots of the shot list in `design.md`, the "before" header from `main`
- [ ] 3.3 PR blocks: "Live check" with the live-check items of `design.md`; "Decisions to check" with the exact `design-code.md` text of `design.md` (the file is not edited), the departures from the issue under "Engineer must look" (the 404 text, "English – Russian", the hint's spaces, no `lang` on the textarea and the quoted lines) and the changed existing tests

## Workflow follow-up

- Code review gate (the main agent runs the full suite with it).
- Archive in the same PR; update the Purpose of `web-vocabulary` in `openspec/specs/` (also importing a pasted list of words).
- Mark the PR ready for the final code owner review.
