# Tasks

## Rules for every group

Frontend only: no "Failing tests" section and no test review stop. Each group lands its own tests, one per scenario, the title starting with `[<scenario ID>]`, and updates the older tests its change makes false. Run only the written or changed Vitest files and `scripts/frontend-files <check|format|test|late> <file>...`. Every new or changed Vitest test is proven able to fail: break the code, see it fail for the right reason, restore, name the break and the failure in the report. `en.json` and `ru.json` keys go next to their section, nothing is reordered; `items.types.wordlist` keeps its three values. e2e specs are written and updated, never run. Keep each slice below about 150k context. `.agents/design/`, `.agents/roles/`, `scripts/flow/` and permission files are not edited.

## 1. The term entry and where the case is known

- [ ] 1.1 Before any production change: the `before/` shot `picker-before` by `.agents/zshots.md`; verify the file exists
- [ ] 1.2 The term entry, the one provider with the types and the flag, `items.types.termList`, the five pages (design.md decisions 1-3); verify web-item-wordlist R1-S2, R4-S1 picker and names, and web-content-items R2-S2, R2-S19, R2-S20 and R7-S1 (`pages/ItemEditor.test.tsx`, twenty entries through the lesson page)
- [ ] 1.3 Run `pages/LessonPage.test.tsx` and the other page tests that open a picker in a course with no target language (its default course has none) and update what counts entries; verify they pass. The `ItemTypesContext` tests of the bare picker (`*/registered.test.tsx`, `*/entry.test.tsx`) get no swap: verify `items/catalogue.test.ts` and `items/registry.test.tsx` still pass with the new keys

## 2. The term editor

- [ ] 2.1 `ui/TextArea` `autoGrow` (decision 7); verify in `ui/TextArea.test.tsx`
- [ ] 2.2 The Editor's term case, the payload rule without an added key, limits, messages and `items.wordlist.terms` keys (decisions 5, 6, 8); verify R4-S1 (draft and first Save: exactly one `POST`, no `translationLanguage` key), R4-S2 to R4-S5 and R4-S13 in Vitest, each half of S5 (with and without a language, exact `PATCH` bodies, nothing on mount) proven able to fail; the word list tests (R1-S3 to R1-S8) pass unchanged; verify R1-S9 (rewritten in `items/wordlist/Page.test.tsx`)
- [ ] 2.3 The known answer, flag and content language together, holds on the lesson page (decision 4); verify R4-S11, proven able to fail by resetting the flag on the failed answer and, separately, the content language

## 3. The view, the student and the teacher views

- [ ] 3.1 The View's term case (no translation line, `lang`, `data-lines` and its `pre-line` rule, columns, "failed" text); verify R2-S6, R4-S6 to R4-S9 in Vitest (S9 on the live page, the preview page and "How students see it"), proven able to fail by removing `data-lines`, by putting it on a word list and by cutting a definition's text
- [ ] 3.2 Unknown and late course, with the Editor's focus and caret move (design.md decision 2); verify R4-S10 and R4-S12 in Vitest, S10 for each page and each of failed, held and missing course, S12 proven able to fail by giving the two cases different component types and, for its lesson page runs, by emitting `translationLanguage: ''` again; each focus Then of S12 is also proven on its own: no focus move (the body), no selection restored, the row's term or another row's definition focused instead, the select case left out, and focus moved away from a term input

## 4. e2e specs, shots and live check

- [ ] 4.1 Search `frontend/e2e` and `frontend/src` for older tests and texts of the picker of a course with no target language and update them: `e2e/items.spec.ts` (web-content-items R2-S2: twenty entries, viewport raised from 1860 by about 70; R2-S19, R2-S20 and every other picker there of a null-target course), `itemSort`, `itemReorder`, `itemWordBox` and `russianFit` specs where they count entries or set a picker height; verify by reading each: it waits for the state it reads, needs no macOS fonts or focus, works on all 3 projects
- [ ] 4.2 Write R4-S14 in `e2e/itemWordlist.spec.ts`; verify by reading, not running
- [ ] 4.3 Final shots of the design.md shot list by `.agents/zshots.md`; verify the files match the list
- [ ] 4.4 Live check of the design.md items; record what was checked and what was not

## Workflow follow-up

- Before the code gate: `git fetch`, `git merge-tree --write-tree HEAD origin/main`, look at open PRs (#1280's editor, #1324's i18n), one `scripts/full-build` (with the scenario coverage check).
- Code review gate; design.md "Decisions to check" and "Text for design-code.md" go to the PR blocks.
- Archive in the same PR; the archive also updates the Purpose of `web-item-wordlist` (a list of terms with definitions in a course without a target language).
- Mark the PR ready for the final code owner review.
