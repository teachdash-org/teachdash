# Tasks

Frontend only: no "Failing tests" section and no test review. Tests and code are reviewed together at the code gate. Read design.md before the first group.

## Run rules

- **Merge rule.** After the last group and before the full run, the final shots and the PR-level reviews, fetch and, if `origin/main` moved, merge it into the change branch with a plain merge commit (never a rebase, never a force-push). A real clash of behaviour is not guessed: return it with the files named.
- **Machine load.** Every Vitest run sets `VITEST_MAX_WORKERS=4`. A full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`. The full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background. Targeted Playwright runs take no lock and use `--workers=2`.

## 1. The cap (R6)

- [ ] 1.1 In `frontend/src/ui/TeacherComment.module.css` add `max-inline-size: 50ch;` to `.text` (no other change; no token).

## 2. The test (R6-S10)

- [ ] 2.1 Add one new test `[web-student-content/R6-S10] A long comment keeps a readable line length` to `frontend/e2e/studentVerdict.spec.ts`, in `en` and `ru`, desktop 1280x800: seed as the existing tests do with a long multi-sentence comment; assert the computed `max-inline-size` of the text against `50ch` resolved in the page, no full line over 80 characters (line rects of a `Range` over the text node), and the box width equal to the column width with the R6-S2 fill and padding. Existing tests are untouched.

## 3. Checks

- [ ] 3.1 Run lint, format check, the design-token check and `VITEST_MAX_WORKERS=4` unit tests of `TeacherComment` and the student pages; `scripts/check-scenario-coverage.sh`.
- [ ] 3.2 Targeted Playwright `studentVerdict` with `--workers=2` on `desktop-chromium` and the phone-safari (WebKit) project.
- [ ] 3.3 Merge `origin/main` (merge rule), then the full Vitest run through `lockf -k /tmp/teachdash-unit.lock` and the full 3-project Playwright run through `lockf -k /tmp/teachdash-e2e.lock` in the background.

## 4. Shots and live check

- [ ] 4.1 Take the final shots of design.md "Shot list" into `frontend/screenshots/ui-teacher-comment-measure/`.
- [ ] 4.2 The engineer does the live-check items of design.md "UI design".
