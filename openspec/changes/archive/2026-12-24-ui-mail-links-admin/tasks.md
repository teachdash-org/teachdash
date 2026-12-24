# Tasks

Frontend only: no "Failing tests" section and no test review. Tests and code are reviewed together at the code gate. Read design.md before the first group.

## Run rules

- **Merge rule.** After the last group and before the full run, the final shots and the PR-level reviews, fetch and, if `origin/main` moved, merge it into the change branch with a plain merge commit (never a rebase, never a force-push). This change has no tests gate. A real clash of behaviour is not guessed: return it with the files named.
- **Machine load.** Every Vitest run sets `VITEST_MAX_WORKERS=4`. A full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`. The full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background. Targeted Playwright runs take no lock and use `--workers=2`. The stack is compose project `teachdash-d` on web 38081 and backend 38080.
- Every new test starts its title with `[<scenario ID>]`. Mail answers in Playwright come from `page.route` mocks (the compose stack runs in response mode); the real smtp path is #586.

## 1. API and the notice component (R8)

- [x] 1.1 In `frontend/src/api/adminTeachers.ts` read `mailedTo` before a link is judged unshowable: `createTeacher` returns `{id?, link?, mailedTo?}`; `issueResetLink` and `reactivateTeacher` return a union of link, mailed or none. A usable link wins over `mailedTo`; neither keeps today's handling. Unit tests in `adminTeachers.test.ts` for R8-S12 (both, neither) and the mail answers of R2-S26, R4-S11, R5-S9; change the pins near :143 and :250 (R5-S8 control, D12).
- [x] 1.2 Add `frontend/src/ui/MailedLinkNotice.tsx` (+ `.test.tsx`): a `Panel` box with the text, "Send again" (absent without `onSendAgain`), an `actions` slot and "Close"; it owns busy, error and "sent again" state; its success line is its own; the announcement region is page-level (2.1). Add the `mailedLink.*` keys to `en.json` and `ru.json` (design.md "Copy") and `mailedLink.sending` to `BUSY_KEYS` in `i18n/busyLabels.test.ts`. Extending an existing test (D15), the key is added to `BUSY_KEYS`. Unit tests for R8-S1, R8-S4 to R8-S9, R8-S11 (CSS parts), R8-S14 and R8-S16 (R8-S10 and R8-S13 are page behaviour, see 2.1).

## 2. The admin page (R2, R4, R5, R8)

- [x] 2.1 In `AdminTeachersPage.tsx` make `ShownLink` a union, branch `linkBox` on `kind`, add the row action `resend`, handle `mailedTo` before the no-link banner of create and before the unshowable-link alert of link buttons and Reactivate; a resend answer for a notice no longer shown is dropped (R8-S9); the notice keeps its state when it moves (R8-S13); the page-level announcement region (R8-S10). Page tests in `AdminTeachersPage.test.tsx` for R2-S26, R4-S11, R5-S9, R8-S2, R8-S3, R8-S8, R8-S9, R8-S10, R8-S12, R8-S13, R8-S14, R8-S15, R8-S16; change R2-S24 and R5-S8 (near :819 and :5913, D12).
- [x] 2.2 Playwright in `frontend/e2e/adminTeachers.spec.ts` with `page.route` mail mocks for R2-S26, R4-S11, R5-S9, R8-S1 to R8-S16 (focus, busy, 429, error with Try again, 360 px in `en` and `ru`); change the R5-S8 control tests if they pin the mail answer (D12). Targeted run `adminTeachers` with `--workers=2` on `desktop-chromium`, and on the phone projects for R8-S11.

## 3. Checks

- [x] 3.1 Run lint, format check, the design-token check, `VITEST_MAX_WORKERS=4` unit tests of the changed files and `scripts/check-scenario-coverage.sh`.
- [x] 3.2 Merge `origin/main` (merge rule), then the full Vitest run through `lockf -k /tmp/teachdash-unit.lock` and the full 3-project Playwright run through the test-runner with `lockf -k /tmp/teachdash-e2e.lock`.

## 4. Shots and live check

- [x] 4.1 Take the final shots of design.md "Shot list" into `frontend/screenshots/ui-mail-links-admin/`.
- [ ] 4.2 The engineer does the live-check items of design.md "UI design".

## Workflow follow-up

- [x] 5.1 Code review gate (slice review and whole-PR review), then archive in the same PR and sync the specs.
- [ ] 5.2 Mark the PR ready for the final code owner review.
