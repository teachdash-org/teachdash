# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, at least one per new scenario, with "[<scenario ID>]" at the start of the title; tests and code are reviewed together at the code gate. A changed test keeps or raises what it checks. `web-student-content` is in `FRONTEND_CAPABILITIES` already.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; targeted Playwright runs use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push.

## 1. The label (design.md decisions 1, 2, 9, 11, 12, 17)

- [x] 1.1 New `ui/sameAnswer.ts`: `sameAnswer(entry, a, b)` compares the JSON of `answerBody(value)`, default `{answer: value}`, `undefined` read as `null`, no trimming; a value with `pending: true` equals nothing (decisions 15, 16). Unit test `ui/sameAnswer.test.ts`: equal and different values, a trailing space, `answerBody`, `undefined` against `null`, a pending take.
- [x] 1.2 `items/registry.ts`: `teacherChecked?: true` on `EntryCommon`; set it in the free-text, voice-recording and photo-answer entries only.
- [x] 1.3 `en.json`, `ru.json`: `studentLesson.check`, `checking`, `previousResult` (design.md "Copy"); `ui/AnswerFrame.tsx` takes the label and busy label by the flag; `i18n/busyLabels.test.ts` lists `studentLesson.checking`. A test for web-student-content/R4-S1 covers both labels.
- [x] 1.4 Rename in the unit tests named in design.md "Existing tests that change", the negative asserts (`queryByRole('button', {name: 'Send'})` and `{name: /send/i}` `toBeNull`) included.
- [x] 1.5 Rename in the e2e tests named there, the preview absence checks included. Each absence check names the label that could appear; for a type with no button, both.
- [x] 1.6 Run lint, format check, the full unit tests under the unit lock, build and targeted Playwright of the changed e2e specs.

## 2. The right answer (design.md decisions 3 to 8, 10, 13, 14, 18, 19)

- [x] 2.1 `ui/AnswerFrame.tsx`: the checked pair (stored entry, or the sent value with the partial result, not `itemChanged`), the derived right state, no button and no actions wrapper when right and idle with no banner or unit errors, and the early return in `submit()`. Keep the edits small (#1103).
- [x] 2.2 `ui/AnswerFrame.tsx` and its CSS: the `previousResult` line first in the result block when the current answer differs from the checked one and `itemChanged` is not true; the focusable wrapper of the result line; one focus function for the send and retry effects.
- [x] 2.3 Playwright, new `e2e/answerButton.spec.ts`: web-student-content/R4-S21, R4-S22, R4-S23, R4-S24, R4-S25, R4-S26, R4-S27, R4-S28 and R5-S11; answer and upload responses may be stubbed.
- [x] 2.4 Extend the existing tests of the changed scenarios: R4-S9 (its three runs, and focus moved to an input during the retry), R4-S15 and R4-S19 (the right-answer run), R5-S1, R5-S6, R8-S1 and R8-S4 (an item answered right).
- [x] 2.5 Run lint, format check, the full unit tests under the unit lock, build, targeted Playwright of `answerButton.spec.ts`, `studentLesson.spec.ts`, `answerResultLayout.spec.ts`, `studentVerdict.spec.ts`, the `*Answer.spec.ts` files, `itemPhotoAnswer.spec.ts` and `itemVoiceRecording.spec.ts`, and `scripts/check-scenario-coverage.sh`.

## 3. After the last slice

- [x] 3.1 Merge `origin/main` into the branch only if `git merge-tree` shows a conflict, with a plain merge commit, before the full run and the final shots. If #1103 merged first, use `sameAnswer` for its `isUnsaved`; if #1098 merged first, rename its "Send" to "Check".
- [x] 3.2 The `test-runner` role runs the full Playwright suite on all 3 projects (desktop-chromium, phone-chrome, phone-safari) and the full Vitest suite. All green, or each failure explained as not from this change. Done as full Linux runs of `ci.yml` on the branch.
- [x] 3.3 Final shots of design.md "Shot list" from a temporary zshots spec (the "before" crop from `main`); verify the files exist and the spec is not committed.
- [x] 3.4 Put the "Live check" block in the PR from design.md "Live-check items" (`scripts/flow/pr-block live-check <file>`); verify the PR description holds it.
- [x] 3.5 Put the "Decisions to check" block in the PR (`scripts/flow/pr-block decisions <file>`): hiding after a right answer also applies to the homework page of #1103; the tests and spec of #1098 need "Check". Verify the PR description holds it.

## Workflow follow-up

- Run the PR-level reviews.
- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR after code approval (MODIFIED web-student-content R4, R5, R8) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
