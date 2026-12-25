# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one
per scenario, with "[<scenario ID>]" at the start of the test title (IDs below are of
`web-course-students`); tests and code are reviewed together at the code gate. Read design.md
before the first group. Each slice aims at an agent context under about 150k.

## Run rules

- **Merge rule.** After the last slice and before the test-runner's full run, the final shots and
  the PR-level reviews, fetch and, if `origin/main` moved, merge it into the change branch with a
  plain merge commit. A mechanical conflict keeps both sides; a real clash of behaviour is not
  guessed: the issue parks with the files named. After the reviews start, `main` is merged only
  when the engineer asks. Never rebase, never force-push.
- **Machine load.** Every Vitest run sets `VITEST_MAX_WORKERS=4`. A full Vitest run
  (`npm --prefix frontend run test`) goes through `lockf -k /tmp/teachdash-unit.lock`. The
  test-runner's full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in
  the background. Targeted Playwright runs take no lock and use `--workers=2`.
- **Commits** are one line in English, no body, no Co-Authored-By trailer, no "Generated with"
  line.
- No `.env` file and no `infra/dev.env` is read.

## 1. The loader and the "To check" list (R9, R5)

- [x] 1.1 `api/studentResults.ts`: the four entry fields with the fallbacks of design.md "Loader and
  writes" (edit `api/studentResults.test.ts` for them) and `listUncheckedAnswers`.
  `useStudentResults`: the three reads, the list's own error and retry, the quiet re-read with
  generations (the list's own also covers its retry, a list 404 is not-found; tests in
  `useStudentResults.test.tsx`); rows keyed by `itemId`.
- [x] 1.2 The list component in `src/ui`, the section on the page, the `toCheck.*` keys in
  `en.json` and `ru.json`, the count and capped lines. Tests (Vitest): R9-S2, R9-S3, R9-S4,
  R9-S5.
- [x] 1.3 The links: hrefs and state, the same-lesson click, the hash scroll and focus
  (`Section` id; an `h2` ref is not needed: the heading is found by that id). Tests: R9-S6 (Playwright and the Vitest run), R9-S7, R9-S8, without
  their draft clauses (3.3); R9-S1 (Playwright, `e2e/answerReview.spec.ts`).
- [x] 1.4 Edit the existing tests of design.md "Existing tests this change edits" that the list
  breaks (stub routes, `h2` lists, request lists) and the tests of R5-S2, S4 to S8 and S11 to
  the modified text. Run lint, format check, the full Vitest run through the lock, build,
  `scripts/check-scenario-coverage.sh` and `studentResults`, `errorBanner`, `answerReview` on
  `desktop-chromium` with `--workers=2`.

## 2. Verdicts (R7, R6)

- [x] 2.1 The API writes of the verdict; `Button` `ariaDisabled` for `primary` and `quiet`; the
  slot of `AnswerResultItem`; the row's verdict block with pending, status, alerts, retry and
  focus; the page alert of a gone or changed answer (D19); the list's error on a re-read; keeping
  the acted row in place (D21); `ErrorWithRetry` retry name; the verdict keys in both languages.
- [x] 2.2 Tests (Vitest): R7-S1 to R7-S11 and R7-S13 (R7-S5 in both answer orders), R9-S10. Left
  for 3.3: the comment block assertions of R7-S1 and R7-S2, B's editor in R7-S9, the comment half
  of R7-S11.
- [x] 2.3 Edit the existing "no control" assertions the tests of R6-S1 to S4 and S6 and the Tab
  order of R5-S14 to the modified text without their comment parts (3.3), and the voice-recording
  R4-S3 locator. Playwright: R9-S9's verdict steps and button positions, on all three projects. Run
  lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh` and
  `studentResults`, `itemVoiceRecordingDevice`, `answerReview` on `desktop-chromium`, and R9-S9 also
  on `phone-chrome` and `phone-safari`.
  (R6-S1, S3 and S4 needed no assertion edit: not needed: their items have no verdict button or
  their assertions do not count buttons; `expectCats` now matches "Not correct" exactly.)

## 3. Comments (R8)

- [x] 3.1 The API writes of the comment; `TeacherComment` label; the comment block and editor with
  the counter, field errors, pending, re-read behaviour and focus; `TextArea` accessible name and
  the row's names (D24).
- [x] 3.2 The remove dialog; the discard dialog (`DiscardChangesDialog` `body`); the leave guard,
  `BackLink` `onClick`, the title-bar back button and the list links; the comment keys in both
  languages.
- [x] 3.3 Tests (Vitest): R8-S1 to R8-S11 and R8-S13; the parts left from 2.2 (R7-S1, S2, S9,
  S11). Playwright: R8-S12; R9-S9 complete; the draft clauses of R9-S6 and R9-S8; the comment
  parts of R6-S1, S2, S6 and of the R5-S14 Tab order. Run lint,
  format check, unit tests, build, `scripts/check-scenario-coverage.sh` and `answerReview`,
  `studentResults` on `desktop-chromium`.

## 4. End to end, Russian, phones, keyboard (R7-S12, R10)

- [x] 4.1 Playwright against the real backend: R7-S12 (voice, photo, free text; reuse
  `voiceRecordingSetup.ts` and `photoAnswerSetup.ts`), R10-S1 (with `page.route` for failures).
- [x] 4.2 Playwright on the three projects: R10-S2, R10-S3, R10-S4; fix what they find.
- [x] 4.3 Working shots of design.md "Shot list" (all seven items; forced states through
  `page.route`) by `.agents/zshots.md`; fix what the look shows.
  Run lint, format check, unit tests, build, `scripts/check-scenario-coverage.sh --strict` and
  `answerReview` on `desktop-chromium`, then on `phone-chrome` and `phone-safari` once.

## 5. After the last slice

- [x] 5.1 Apply the merge rule of "Run rules". If `web-course-students` R5 or R6 changed on `main`
  meanwhile, return it with the requirement named (the spec writer copies it again).
- [x] 5.2 The `test-runner` role runs the full suite on all 3 projects under the lock; fix what
  fails.
- [ ] 5.3 A fresh `reviewer` checks the diff of the existing tests against their scenarios (D17).
- [ ] 5.4 Capture the final shots of design.md "Shot list", items 1 to 7 (1280x800), by
  `.agents/zshots.md`.
- [ ] 5.5 Write the live-check block for the PR from design.md "Live-check items" (1 to 8) and the
  "Engineer must look" items (D3, D7).

## Workflow follow-up

- PR-level reviews: `code-gate-reviewer` and `visual-reviewer`; code review gate.
- Archive the change in the same PR (ADDED `web-course-students` R7 to R10; MODIFIED R5, R6) and
  verify scenario coverage.
- Mark the PR ready for the final code owner review.
