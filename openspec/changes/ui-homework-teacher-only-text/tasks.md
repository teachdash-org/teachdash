# Tasks

## 1. The refusal text (frontend)

- [x] 1.1 Update `frontend/src/pages/HomeworkDialog.test.tsx`: in the `[web-homework/R3-S3]` test the `ITEM_TEACHER_ONLY` run expects the new `en` reason and a new `POST` run with 409 `UNKNOWN_CODE` for `itemIds[0]` expects "This item cannot be added (UNKNOWN_CODE)." after the same lead; in `[web-homework/R3-S10]` the first `POST` answers 409 `ITEM_TEACHER_ONLY`, the test expects the `ru` alert (with a plain space after «в»: the unit-test build reads `ru.json` that way, and the shipped U+00A0 is checked by `copyRules.test.ts`), presses again and keeps every existing assertion. No assertion is dropped. Proven by the run of that file, red at the new texts against the old code.
- [x] 1.2 Add `ITEM_TEACHER_ONLY: 'hidden'` to `REASONS` in `frontend/src/pages/homeworkRefusal.ts` and `homeworkDialog.error.hidden` to `frontend/src/i18n/en.json` and `ru.json` (design.md "Copy"). Proven by the run of task 1.1 and of `src/i18n/*.test.ts` green, by removing the `REASONS` entry once and seeing R3-S3 and R3-S10 fail, by breaking the fallback once and seeing the `UNKNOWN_CODE` run fail, and by `scripts/frontend-files check` on the changed files.
- [x] 1.3 Search `frontend/e2e` and `frontend/src` for older tests and texts of this refusal and update any found (research found only the test of task 1.1; no e2e spec asserts the text, so none changes and no e2e is run). Proven by the search and its result recorded in the PR.

## 2. Final checks

- [x] 2.1 Take the crop of design.md "Shot list". Proven by the shot file.
- [x] 2.2 Run `scripts/full-build` once, before the first code gate request. Proven by its result.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer` on the PR, and a fresh `reviewer` on the test diff (D1); the live-check items of design.md are part of it.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
