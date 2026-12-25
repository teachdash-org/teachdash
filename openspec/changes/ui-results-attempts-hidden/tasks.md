# Tasks: ui-results-attempts-hidden

Frontend only: no "Failing tests" section. Each task group lands its own tests; test titles start with "[<scenario ID>]". Compare with PR #1097 before the code and before the merge; no code of the shared files is moved or renamed. Playwright in the slice: `npx playwright test <files> --project=desktop-chromium --grep-invert zshots`.

## 1. Fields, badge and line (frontend)

- [x] 1.1 `attempts`, `maxAttempts`, `teacherOnly` in `frontend/src/api/studentResults.ts` (design decision 1); add the three fields to the expected objects of the fallback test in `studentResults.test.ts`, with no other change. Verify: Vitest of the file passes.
- [x] 1.2 The three optional props, badge and line of `ui/AnswerResultItem.tsx` with its CSS, the page passing them, `lessonResults.attempts` in `en.json` and `ru.json` (design decisions 2 to 4). Verify: new Vitest `[web-course-students/R15-S5]` in `pages/StudentResultsPageAttempts.test.tsx` and `[web-course-students/R15-S6]` in `ui/AnswerResultItemAttempts.test.tsx` pass, failing before the change; the existing results, item-type and i18n tests pass unchanged.
- [x] 1.3 Move `widenText` from `e2e/itemTeacherOnly.spec.ts` to `e2e/studentSetup.ts` and import it, with no assertion change. Verify: the type check passes and the `[web-content-items/R23-S4]` tests of that file pass.
- [x] 1.4 New `e2e/studentResultsAttempts.spec.ts` on the real backend: `[web-course-students/R15-S1]` to `R15-S4`, `R16-S1` to `R16-S3`; no assertion depends on the font widths of one machine (no fixed pixel width, no line count). `R16-S2` proves wrapping by containment with 1em letter spacing at 320, which must fail without `wrapLabelOnNarrow`, and measures the badge's width only at a 1280 px window (words plus both inline paddings, 1 px). Verify: the file passes on the three projects, and `e2e/studentResults.spec.ts` and `e2e/answerResultLayout.spec.ts` pass with no edit (they show that other entries and the student's lines do not change).

## 2. Checks (frontend)

- [x] 2.1 Vitest, lint, format, type check, the design token check, `scripts/check-scenario-coverage.sh` and `openspec validate ui-results-attempts-hidden --strict` pass.
- [x] 2.2 The three shots of design.md "Shot list", the "before" crop from `main`. Verify: the files exist for the visual review.

## Workflow follow-up

- The full Playwright run on all 3 projects (on Linux, started by the main agent).
- Code review gate (code-gate-reviewer and visual-reviewer).
- Publish the live-check items and "Decisions to check" (with the #1097 overlap and the proposed `design-code.md` text) in the PR.
- Archive the change in the same PR and update the Purpose of `web-course-students`: its scope grew to the results page.
- Mark the PR ready for the final code owner review.
