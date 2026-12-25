# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, at least one per new scenario, with "[<scenario ID>]" at the start of the title; tests and code are reviewed together at the code gate. A changed test keeps or raises what it checks.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; targeted Playwright runs use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push.

All four capabilities are in `FRONTEND_CAPABILITIES` already. Already done on `main`, so no task: the mount-effect race (#892) and the `textTooLongNoGap` wording (proposal D9).

## 1. The inline controls (design.md decisions D1, D3, D4, D5)

- [x] 1.1 `ui/InlineAnswerInput.module.css`: `vertical-align: baseline`; `field-sizing: content` with `min-inline-size` inside `@supports`, the fixed `--answer-width` kept as the base rule. Verify with a Vitest in `ui/InlineAnswerInput.props.test.tsx` that reads the CSS (web-content-items/R11-S13); the existing tests of that file and of `InlineAnswerInput.test.tsx` pass unchanged.
- [x] 1.2 `ui/InlineSelect.module.css`: `vertical-align: baseline`, `margin-block: var(--space-adjacent)`. `lineStart` prop on `InlineAnswerInput` and `InlineSelect` (no start margin, maximum width less one margin); the line-start rule by segment index and preceding text in `items/gapFill/entry.tsx` and `items/dropdown/entry.tsx`; `items/gapFill/entry.module.css`: `--space-inline` sides, `--space-adjacent` block, maximum width. Numeric's CSS gets no margin. Verify with `ui/InlineSelect.test.tsx` passing unchanged, lint, build (`scripts/check-design-tokens.mjs` accepts `@supports` and `min()`).
- [x] 1.3 Playwright `e2e/itemGapFill.spec.ts`: change R11-S4 to also assert the distance of inputs on consecutive lines; add R11-S8 to S12 and S14. Whether a text fits or scrolls is asserted by the measured text width, as the scenarios say, not by `scrollWidth` (WebKit reports 2 px more than `clientWidth` for a grown input, and a `scrollLeft` of 1 after typing, so the scenarios allow at most 2 CSS px); the same for task 1.5. Check that R11-S1 (width of short values) still passes unchanged in what it asserts.
- [x] 1.4 Playwright `e2e/itemDropdown.spec.ts`: add R3-S7 and R3-S8. R3-S4 and R3-S5 assert two side margins of a select that is not at a line start and keep passing.
- [x] 1.5 Playwright `e2e/itemNumericAnswer.spec.ts`: change R5-S12, whose "width equals `--answer-width`" assertion no longer holds for the 33 digits of question 4 (at least `--answer-width`, at most the row, exactly `--answer-width` for the short values); add R5-S13. `e2e/itemNumeric.spec.ts`: add R3-S8; R3-S5 and R3-S6 keep passing for empty and short values.
- [x] 1.6 Run lint, format check, the full unit tests under the unit lock, build and targeted Playwright of `itemGapFill.spec.ts`, `itemDropdown.spec.ts`, `itemDropdownAnswer.spec.ts`, `itemNumeric.spec.ts`, `itemNumericAnswer.spec.ts`, `studentLesson.spec.ts`, `lessonPreview.spec.ts` and `russianFit.spec.ts`.

## 2. The messages (design.md decisions D6, D7, D8)

- [x] 2.1 `en.json` and `ru.json`: add `items.gapFill.errors.strayAtLineStart` and `noAnswer` (design.md "Copy"); `items/gapFill/messages.ts`, `items/dropdown/messages.ts` and `items/wordBox/messages.ts` use them. Verify with the tests below and the i18n key checks.
- [x] 2.2 `items/gapFill/Editor.test.tsx`: add R10-S11 and R10-S12; in the R10-S4 test for a long text with no gap add `await waitFor(() => expect(document.activeElement).toBe(textArea()))` and an assert of the text area's value (D8). `items/dropdown/Editor.test.tsx`: add R2-S12. `items/wordBox/Editor.check.test.tsx`: add R2-S20. The other message assertions of these files (`[go/]`, `[b//c]`, `after “A”`) stay.
- [x] 2.3 `e2e/itemGapFill.spec.ts` R10-S9: the three texts "has an empty answer." of the 25 `[]` gaps become "has no answer.".
- [x] 2.4 Run lint, format check, the full unit tests under the unit lock, build, targeted Playwright of `itemGapFill.spec.ts` and `scripts/check-scenario-coverage.sh`.

## 3. After the last slice

- [x] 3.1 Merge `origin/main` into the branch only if `git merge-tree` shows a conflict (likely only `en.json` and `ru.json`, after #1047 or #1091), with a plain merge commit, before the full run and the final shots.
- [x] 3.2 The `test-runner` role runs the full Playwright suite on all 3 projects (desktop-chromium, phone-chrome, phone-safari) and the full Vitest suite. All green, or each failure explained as not from this change.
- [x] 3.3 Final shots of design.md "Shot list" from a temporary zshots spec (shot 7 with a stubbed 400 and a held send); verify the files exist and the spec is not committed.
- [x] 3.4 Put the "Live check" block in the PR from design.md "Live-check items" (`scripts/flow/pr-block live-check <file>`); verify the PR description holds it.
- [x] 3.5 Put the "Decisions to check" block in the PR (`scripts/flow/pr-block decisions <file>`): D1 with the fixed 10ch in browsers without `field-sizing`, D2 with the text of design.md "Text for design-code.md", D4 as replacing the issue's line height, D9 as done on `main`. Verify the PR description holds it.

## Workflow follow-up

- Run the PR-level reviews.
- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR after code approval (MODIFIED web-content-items R10 and R11, web-item-numeric R3 and R5, web-item-dropdown R2 and R3, web-item-word-box R2) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
