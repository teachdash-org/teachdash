# Tasks

Frontend only: no backend work, no "Failing tests" section and no tests gate. Read design.md and the spec delta first. Each task group lands its own tests, one per scenario, with "[web-item-matching/R<n>-S<m>]" at the start of the test title; tests and code are reviewed together at the code gate. A slice runs only `scripts/frontend-files <check|format|test|late> <file>...` on its files. Playwright specs are written, never run by agents.

## 1. Payload, limits, check, mapper and `project`

- [x] 1.1 `limits.ts` (the two length limits and the count of 10), the hint of R1-S2 and the new `items.matching.hint` and `errors.extra.*` keys in `en.json` and `ru.json`, the right message with 500. Update the existing tests of R1-S2 and R2-S5 in `Editor.test.tsx` (task 4.1). Verify: `Editor.test.tsx` passes.
- [x] 1.2 `messages.ts`: the check and the mapper for the extras (design.md), the Editor's state, snapshot, resync and payload rule for `extraRights` (the "loaded `[]`" flag follows each payload the editor did not emit, D13) with no block yet. Add unit cases for both in `messages.test.ts` without editing its existing ones; among them the repeat rule of web-item-matching/R2-S2 at the limit of each side. Verify: `messages.test.ts` and `Editor.test.tsx` pass.
- [x] 1.3 `entry.tsx` `project`: extras and the rotation. Tests: web-item-matching/R7-S10 in `entry.test.tsx`, R7-S11 (student page, editor preview, lesson preview) and R7-S12 in `StudentPage.test.tsx` or `Preview.test.tsx`. Verify: these files pass.

## 2. The editor block, CSS and i18n

- [x] 2.1 `Editor.tsx`, `Editor.module.css` and the `items.matching.extra.*` keys in `en.json` and `ru.json`: the block, Add, Remove, focus, counter and messages (design.md "UI design"); the extras' hint and the pairs hint get `max-inline-size: var(--hint-width)` (D14, no token change). Tests in `Editor.test.tsx`: web-item-matching/R7-S1 to R7-S8, R8-S1 and R8-S5. Verify: the file passes.
- [x] 2.2 `Preview.test.tsx`: add the "Add extra item" stop to the R3-S8 test (task 4.1) and add web-item-matching/R8-S4. Verify: the file passes.
- [x] 2.3 Search `frontend/e2e` and `frontend/src` for older tests and texts of the changed behaviour (payload `{pairs}` alone, the hint, the Tab order, the right limit of 100, controls of the matching editor) and update those the change makes false; name any edit beyond task 4.1. Verify: the search and its result are reported.

## 3. Playwright cases

- [x] 3.1 `frontend/e2e/itemMatching.spec.ts` (and `itemMatchingAnswer.spec.ts` for the student cases): web-item-matching/R7-S9 and R7-S13 against the real backend, R8-S2, R8-S3 (the editor's "How students see it" box included) and R8-S6. New cases scope pair rows to the "Pairs" group and extra rows to the extras' group; `rowsOf` stays unchanged. Written, not run. Verify: `scripts/frontend-files check` passes on the files.
- [x] 3.2 In `frontend/e2e/itemMatching.spec.ts` follow the two changes of task 4.1: R2-S6 (the right message with 500, the left with 100; today one `'100'` for both, near line 895) and the Tab order of R3-S8. Verify: `scripts/frontend-files check` passes on the file and every assertion is still there.

## 4. Existing tests that change (D11)

- [x] 4.1 Only these: `Editor.test.tsx` (hint of R1-S2, right limit of R2-S5), `Preview.test.tsx` (Tab stop of R3-S8), `frontend/e2e/itemMatching.spec.ts` (right limit of R2-S6, Tab stop of R3-S8). Every assertion is kept; dropping or weakening one is a stop. A fresh `reviewer` checks this test diff against the scenarios. Verify: the reviewer's report.

## 5. Before the code gate

- [x] 5.1 Capture the shots of design.md "UI design" at 1280x800, with the "before" crop, and go through the live-check items. Verify: the shots are delivered for the visual review and each live-check item has a result.
- [x] 5.2 The main agent runs `scripts/full-build` once, with the scenario coverage check, before the first code gate request. Verify: it succeeds. Result on `4efe3af54`: the first run was red on a loaded machine (`LiveStateApiTest` R7-S7, `HomeworkDialog.test.tsx` R2-S5, `LessonPageShowAllParts.test.tsx` R29-S4, none in this change); a second run on the same head, on a quieter machine, was green, and so was CI.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer`.
- Archive the change in the same PR (ADDED `web-item-matching` R7 and R8, MODIFIED R1, R2 and R3) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
