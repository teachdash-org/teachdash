# Tasks

Frontend only: no "Failing tests" section and no test review, and one slice, so no slice review. The task group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title; tests and code are reviewed together at the code gate. No e2e spec is added or changed, and none is run (D8). Every new or changed Vitest test is proven able to fail: break the code, see it fail for the right reason, restore, and name the break and the failure per test. Read design.md first.

## 1. The title of a region's draft

- [x] 1.1 `frontend/src/api/imports.ts`: `ExtractedDraft.title` and its reading in `toDraft`; `frontend/src/pages/useRegionDraft.ts`: `open` fills the field (design.md "Decisions"). Verify: the tests of 1.2 and 1.3 pass.
- [x] 1.2 `frontend/src/pages/ImportRegionDraft.test.tsx`: web-import/R14-S1, R14-S2, R14-S3 and R14-S4 (the `draft` mock takes a `title`; the answer of the existing R6-S1 test gets `title: null`). Verify: the file passes.
- [x] 1.3 `frontend/src/api/imports.test.ts`: add `title` to the expected value of both draft assertions of web-import/R5-S6, dropping none (D9). Verify: the file passes.
- [x] 1.4 Search `frontend/e2e` and `frontend/src` for older tests and texts that expect an empty title or a draft without one (web-import/R6-S1 stays true) and update those the change makes false. Verify: the search and its result are reported.
- [x] 1.5 Verify the slice: its Vitest files and `scripts/frontend-files check` on its changed files pass, and `scripts/check-scenario-coverage.sh` reports no missing scenario of this change.

## 2. Before the code gate

- [x] 2.1 Take the shots of the shot list of design.md "UI design". Verify: the shots are delivered for the visual review.
- [x] 2.2 Run `scripts/full-build` once. Verify: it succeeds.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer`; the live-check items of design.md.
- Archive the change in the same PR (ADDED `web-import` R14, MODIFIED R6), verify scenario coverage; the Purpose of `web-import` says that a draft is titled with the task line read from the page.
- Mark the PR ready for the final code owner review.
