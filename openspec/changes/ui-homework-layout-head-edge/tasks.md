# Tasks

Frontend only: no "Failing tests" section and no test review, and one slice, so no slice review. The task group lands its own tests; the Playwright cases start their titles with "[<scenario ID>]". Tests and code are reviewed together at the code gate. E2E specs are written, never run by the change. A slice runs only `scripts/frontend-files <check|format|test|late> <file>...`. Read design.md first.

## 1. One left edge in the homework layout

- [x] 1.1 `ui/HomeworkLayout.module.css` and `ui/LiveHead.module.css`: the two CSS edits of design.md "Decisions", with the comments near them brought in line. Verify: `scripts/frontend-files check` passes on both files.
- [x] 1.2 `ui/HomeworkLayout.test.tsx`: a CSS-text test that reads the two module files and checks the new rule (both selectors, `margin-inline-end: 0`, `padding-inline: var(--space-page)`), that it stands inside both `@container main (min-width: 59rem)` and `@media (max-width: 63.999rem)` and after the `.noPanel > .head, .noPanel > .text` rule, and the cap of `LiveHead`. jsdom computes no layout, so it proves the rule text, not the positions. Verify: the file passes, and it fails with each of the two CSS edits removed; report the break and the failure.
- [x] 1.3 `frontend/e2e/liveLesson.spec.ts`: new tests "[web-client/R52-S1] ..." and "[web-client/R52-S2] ...", the session (and for S1 the stream) stubbed as in the arrow-keys test, skipped on mobile projects; they compare left edges (S1 at 1023, 943, 944, 1024 and 1280 px; S2 at 1023, 943 and 1280 px), the right edges and, at 1023 px, the title bar with `main`. S2 measures the box of the notice's banner, left and right, not its text. Existing tests stay as they are. Written, not run. Verify: `scripts/frontend-files check` passes on the file.
- [x] 1.4 `frontend/e2e/studentHomeworkDo.spec.ts`: a new test "[web-client/R52-S3] ..." at 1023x800, with items and with none, skipped on mobile projects. Existing tests stay as they are. Written, not run. Verify: `scripts/frontend-files check` passes on the file.
- [x] 1.5 Search `frontend/e2e` and `frontend/src` for older tests and texts of the head's position in this layout. No existing test is expected to change; if one is made false, stop and report it. Verify: the search and its result are reported.
- [x] 1.6 Verify the slice: its Vitest file and `scripts/frontend-files check` on its changed files pass, and the scenario coverage of R52-S1 to S3 is by the test titles of 1.3 and 1.4.

## 2. Before the code gate

- [x] 2.1 Capture the final screenshots of the shot list of design.md "UI design", with the "before" shots of shots 1 and 2, and check the live-check items. Verify: the shots are delivered for the visual review and each live-check item has its result.
- [ ] 2.2 The main agent runs `scripts/full-build` once, before the first code gate request. Verify: it succeeds.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer`.
- Archive the change in the same PR (ADDED `web-client` R52) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
