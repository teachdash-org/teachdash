# Tasks

Frontend only: no "Failing tests" section, no test review and no slice review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title, in the files of design.md "Tests"; tests and code are reviewed together at the code gate. A slice runs only its own Vitest files and `scripts/frontend-files` on its changed files. E2e specs are written, never run by this change. `LP/` is `frontend/src/items/labelPictures/`. Read design.md first.

## 1. Projection, content type and the caption in the view

- [x] 1.1 `LP/project.ts`: the non-blank `caption` in the projection and `LabelPicturesContent`, never `otherAnswers`. Test: web-item-label-pictures/R8-S15 in `LP/Caption.test.tsx`; the existing R3-S1 test stays green.
- [x] 1.2 `LP/View.tsx` and `View.module.css`: `figure`/`figcaption` only with a caption, content `lang`, `PlainText`, `aria-describedby` from the input, select and drop button, error first; the state key unchanged. Tests: R8-S13 and R8-S14 in `LP/Caption.test.tsx`.

## 2. The editor keeps both properties and edits the caption

- [x] 2.1 `LP/Editor.tsx`: `caption` and `otherAnswers` in the rows, `fieldsFrom`, `emit` and the check snapshot (answers left out outside `type`); the caption field with its error; the `type` group hint; the `type` label repeat rule in `LP/messages.ts`; the remove dialog's second body; the new keys of design.md "Copy" that these use, in `en.json` and `ru.json`; `MAX_CAPTION_LENGTH` in `LP/limits.ts`. Tests: R8-S1 (caption part), R8-S2, R8-S6, R8-S7, R8-S11 (its blank-answer case in 3.2), and the caption cases of R8-S10.
- [ ] 2.2 In the R1-S2 test of `LP/Editor.test.tsx` change the assertion at line 326 from `copy().hint` to `copy().hintType` and add assertions for "Caption (optional)": its place in the row and its content `lang` (the "Add accepted answer" ones come with 3.2); never fewer assertions; a fresh `reviewer` checks the test diff.

## 3. Further answers in the editor

- [x] 3.1 Extract the "Extra labels" list of `LP/Editor.tsx` into one component in `LP/` and use it for both; the existing extra-label tests (R2-S2 to R2-S5) stay green unchanged.
- [x] 3.2 The further answers per picture in `type` (add, remove, focus targets, limit 4, counter), the mode warning and note (chosen by the mode, design.md "Both kinds of kept text"), the client checks, the server paths and messages in `LP/messages.ts`, the remaining keys of design.md "Copy". Tests: R8-S1 (answers part), R8-S3, R8-S4, R8-S5, R8-S8, R8-S9, R8-S10, R8-S12, R8-S18, R9-S1, and the blank-answer case of R8-S11. In the R1-S2 test add the assertions for "Add accepted answer" and its place in the row.

## 4. The result list, Russian, phones and keyboard

- [x] 4.1 Move `listOf` to `items/resultUnits.ts` (used by gap fill and `LP/AnswerResult.tsx`); the right answer of a wrong row lists all accepted answers. Tests: R8-S16 (its markup run shows the editor too) in `LP/AcceptedAnswers.test.tsx`; the gap fill result tests stay green unchanged.
- [x] 4.2 Layout fixes for 360 px and the keyboard path of the new controls (layout fixes not needed: the measure at 360 px in a real browser found no fault, and the Tab walk found none). Write (do not run) the Playwright tests R9-S2 and R9-S4 in `frontend/e2e/itemLabelPictures.spec.ts`, R8-S17 and R9-S3 in `frontend/e2e/itemLabelPicturesAnswer.spec.ts`.
- [x] 4.3 Search `frontend/e2e` and `frontend/src` for older tests and texts of the changed behaviour (the hint, the right-answer line, the repeated-label refusal) and update them (update not needed: none is made false by the change; only the `rows()` helper of `itemLabelPictures.spec.ts` changes); report any existing test changed with its reason.
- [x] 4.4 `scripts/frontend-files check` and `format` on the changed files, and `scripts/check-scenario-coverage.sh --strict`.

## 5. Shots and gates

- [x] 5.1 Capture the final shots of the agreed shot list (design.md "UI design"), with one capture method, and the "Before" crops.
- [x] 5.2 Write the live-check items block for the PR.
- [x] 5.3 `scripts/full-build` once before the code gate request. Result on f695c2f98: backend, checks, coverage and bridge ok; Vitest failed on one test of a file this change does not touch (`src/pages/LiveTeacherAnswers.test.tsx`, web-live-lesson/R9-S5), and that file passes when run alone. The proof is a green `ci-ok` on the head.

## Workflow follow-up

- Code review gate: the whole-PR review (`code-gate-reviewer`) and the visual review of the shots.
- Archive the change in the same PR, before the final code owner review; at the sync, bring the Purpose of `openspec/specs/web-item-label-pictures/spec.md` up to date if it has become incomplete.
- Mark the PR ready for the final code owner review.
