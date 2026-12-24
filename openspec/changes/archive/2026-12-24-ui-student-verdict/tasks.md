# Tasks: ui-student-verdict

A frontend-only change: no "Failing tests" section and no test review task. Design: design.md (decision numbers below). Each group is one slice for the `frontend-implementer`; it writes its tests first, sees them fail for the missing behaviour, then the code. Each new test title starts with `[<scenario ID>]`. Every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; targeted Playwright runs take no lock, use `--workers=2` and the stack of compose project `teachdash-d` (web 38081, backend 38080, never the default ports); the full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background. Existing tests change only as design.md "Existing tests that change" lists.

## 1. The API client

- [x] 1.1 Take the "before" crop (shot 5) by `.agents/zshots.md` before the first production-code change. Verify: the image exists under `frontend/screenshots/ui-student-verdict/before/`.
- [x] 1.2 Parse `checkedAt`, `comment` and `commentedAt` in `listAnswers` (decision 1) and update the `StoredAnswer` literals of existing tests (design.md table). Verify: a unit test in `studentLessons.test.ts` maps a string to itself and a missing, null or non-string value to null, and `tsc` and the existing tests pass with no assertion change.

## 2. The components and the copy

- [x] 2.1 The four keys in `en.json` and `ru.json` (decision 6) and the date helper (decision 5). Verify: `copyRules.test.ts` and `parity.test.ts` pass, and a unit test covers a valid date, an invalid string and the UTC zone for `en` and `ru`.
- [x] 2.2 `ResultLine` with the optional `checkedAt` (decision 2). Verify: Vitest passes for the text and presence of web-student-content/R6-S1, R6-S3 and the date half of R6-S5; the tests of R5-S1 and R5-S8 pass unchanged.
- [x] 2.3 `TeacherComment` and its CSS (decision 3). Verify: Vitest passes for the comment half of web-student-content/R6-S5 and the text and box of R6-S7 (as far as jsdom can).
- [x] 2.4 Verify: lint, format check, unit tests and build pass.

## 3. The lesson page

- [x] 3.1 Place `ResultLine` with `checkedAt` and `TeacherComment` in `AnswerFrame` (decision 4). Verify: Vitest passes for the text, order and presence of web-student-content/R6-S2, R6-S4 (changed item with the verdict line, unknown result with a comment), R6-S8 and R7-S1 and R7-S3 (tab order, no role, DOM order, live region text); the tests of R4-S5 and R5-S5 pass unchanged.
- [x] 3.2 Playwright for web-student-content/R6-S6 (time zones), R6-S7 and R7-S2 at 360 and 320 CSS px in both languages and at 200% zoom, on `desktop-chromium` and once on `phone-chrome` and `phone-safari`. Verify: they pass.
- [x] 3.3 Playwright for the computed styles of web-student-content/R6-S1 and R6-S2 (colour, weight, `--text-base`, horizontal offset of the verdict line equal to the word's, sunken fill, `--radius`, padding, no border, no shadow, no bar), in the same spec file as R5-S9's offset check, on `desktop-chromium`. Verify: it passes.
- [x] 3.4 Playwright against the real backend for web-student-content/R6-S9 (free-text answer, verdict and comment through the teacher endpoints, the date computed with the same `Intl.DateTimeFormat` options in the browser's time zone, a re-send). Verify: it passes on `desktop-chromium`.
- [x] 3.5 Verify: lint, format check, unit tests, build and `scripts/check-scenario-coverage.sh --strict` pass.

## 4. Checks, shots and live check

- [x] 4.1 Merge `origin/main` with a plain merge commit if it moved. Not needed: `origin/main` did not move (still 0092ec10) after the last slice. Verify: the merge is clean or conflicts were mechanical.
- [x] 4.2 The full Vitest run and the `test-runner` full 3-project Playwright run (locks above). Verify: no failure caused by this change. Result at b99e3a49: Vitest 4729 of 4730 passed, the one failure (`JoinPage.test.tsx` R7-S12, a 5 s timeout under load, a file this change does not touch) passed on a rerun; Playwright 3518 passed, 678 skipped, 1 failed (`items.spec.ts` R2-S22 on desktop-chromium, a timeout in the teacher item editor, which this change does not touch), which passed on a rerun.
- [x] 4.3 Take the shots of design.md "Shot list" in `frontend/screenshots/ui-student-verdict/` by `.agents/zshots.md`. Verify: the images exist and match design.md.
- [x] 4.4 Put design.md "Live-check items" into the PR's live-check block and "Engineer must look" under "Decisions to check". Verify: every item is there.

## Workflow follow-up

- Code review gate with `code-gate-reviewer` and `visual-reviewer`.
- Live check of the items of design.md.
- Archive in the same PR after confirming every scenario ID has a matching test.
- Mark the PR ready for the final code owner review.
