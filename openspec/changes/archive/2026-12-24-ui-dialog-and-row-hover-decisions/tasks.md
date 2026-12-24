# Tasks

A frontend-only change: no "Failing tests" section and no test review task. Each group lands its own tests with the scenario ID in brackets at the start of the title; tests and code are reviewed together at the code gate. Each group is one slice for the `frontend-implementer`. `web-client` and `web-content-structure` are already in `FRONTEND_CAPABILITIES`. Targeted Playwright runs use `desktop-chromium` with `--grep-invert zshots`. Vitest runs set `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`.

## 1. Confirmation dialogs

- [x] 1.1 `ui/Text` `tone="body"`; `ui/Dialog` `body`, `describeBody`, `error`, the `confirmation` and `error` classes and the `scrollIntoView` effect (design.md decisions 1 to 4); `pages/DeleteImpactLine.tsx` uses the tone. Verified by 1.3.
- [x] 1.2 Every caller of the table in design.md decision 1 passes `body`, `describeBody` and `error` as listed and drops its own `Text` and `StatusMessage`. Verified by 1.3 and 1.4.
- [x] 1.3 `src/confirmationDialogs.test.tsx`: `[web-client/R50-S1]` and `[web-client/R50-S4]` pass for every dialog the scenarios name, the label pictures editor's picture removal included.
- [x] 1.4 The existing `[web-content-structure/R13-*]` tests pass unchanged in `pages/CoursePage.test.tsx`, `pages/PartDialogs.test.tsx`, `pages/ItemDialogs.test.tsx` and `e2e/deleteDialogs.spec.ts`: the changed words of R13-S1 and S6 (not muted) are proven by their class equality with the body text together with `[web-client/R50-S2]`. Any other test that fails because the body or the alert moved is updated without dropping or loosening an assertion and is logged under "Engineer must look".
- [x] 1.5 `e2e/confirmationDialogs.spec.ts`: `[web-client/R50-S2]`, `-S3`, `-S5` and `-S6` pass on `desktop-chromium`; `e2e/deleteDialogs.spec.ts`, `lessons.spec.ts`, `courseStudentsFit.spec.ts` and `studentLesson.spec.ts` pass.
- [x] 1.6 A Vitest test without a scenario ID: a `Dialog` without `body` has no `aria-describedby` and not the confirmation class (form dialogs stay as they are, D3).
- [x] 1.7 `design-code.md` edits 1 and 4 of design.md decision 6.
- [x] 1.8 Lint, format check, unit tests, `styles/cssRules.test.ts` included, and build pass.

## 2. Hover in a data row

- [x] 2.1 `data-hover-row` on the data `tr` in `ui/DataTable.tsx` and the rule in `ui/Button.module.css` (design.md decision 5). A Vitest test in `ui/DataTable.test.tsx` shows the data row has the attribute and the follow row does not.
- [x] 2.2 `e2e/dataTable.spec.ts`: `[web-client/R38-S7]` passes on `desktop-chromium`, and once on `phone-chrome` and `phone-safari`; the R38-S1 to S6 tests and `styles/cssRules.test.ts` (R27) pass unchanged.
- [x] 2.3 `design-code.md` edits 2, 3 and 5 of design.md decision 6.
- [x] 2.4 Lint, format check, unit tests, build and `scripts/check-scenario-coverage.sh --strict` pass.

## 3. Real browser

- [x] 3.1 The full 3-project Playwright run (`desktop-chromium`, `phone-chrome`, `phone-safari`) was done on the trial merge ac1f8a820 (4e8c8dac0 + origin/main 7ba5c26f5): 3827 passed, 13 failed (12 `[web-student-content/R9-S6]` cases and one `[web-client/R38-S7]`), 693 skipped; Vitest 5136 passed. The 13 pass after the test fixes: `studentLesson.spec.ts` and `dataTable.spec.ts` on all 3 projects on the branch, 243 passed, 36 skipped, and R38-S7 20/20 repeated on the two phone projects. The full run was not repeated after the fixes.
- [x] 3.2 Capture the shot list of design.md "UI design" in `frontend/screenshots/ui-dialog-and-row-hover-decisions/` by `.agents/zshots.md`, the two dialog crops (count loading, item delete) included.
- [x] 3.3 Do the live-check items of design.md and write the PR "Live check" block to `.agents/reports/ui-dialog-and-row-hover-decisions/live-check.md`; the main agent puts it into the PR description.

## Workflow follow-up

- Code review gate with `code-gate-reviewer` and `visual-reviewer`.
- If #999 is already merged, adapt `CloseAllLessonsDialog` (design.md decision 7); otherwise it stands in "Decisions to check".
- Archive the change in the same PR after code approval, after confirming every scenario ID has a matching test.
- Mark the PR ready for the final code owner review.
