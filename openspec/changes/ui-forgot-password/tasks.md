Every task lands its tests with "[<scenario ID>]" at the start of the title. `POST /api/password-resets` is mocked (Vitest, `page.route`; D14). Run load rules: `design.md`, "Run load rules".

## 1. Forgot-password page (frontend/)

- [ ] 1.1 The reset request under `api/` (success on status 202 only, no body read), `pages/ForgotPasswordPage.tsx` and the route `/forgot-password` in the `PublicFrame` behind `AnonymousOnly`; the `PublicFrame` comment; i18n `forgotPassword.*` (en, ru)
- [ ] 1.2 Tests [web-auth/R9-S1] to [web-auth/R9-S10], [web-auth/R9-S12] to [web-auth/R9-S15], and the run of [web-auth/R9-S11] that opens the page by its URL (with its Back)
- [ ] 1.3 Tests [web-auth/R9-S16] and [web-client/R43-S10] in Playwright at 1280 and 360; new tests for the `/forgot-password` runs of [web-client/R20-S1] and [web-client/R20-S3], the existing tests of these IDs unchanged
- [ ] 1.4 Existing tests (D13): `styles/cssRules.test.ts` `[web-client/R27-S9]` gets `pages/ForgotPasswordPage.tsx`, count 1, and the comment names it; `i18n/busyLabels.test.ts` gets `forgotPassword.submitting`; no assertion removed
- [ ] 1.5 `.agents/design/design-code.md` "Components/Login and set-password" names `/forgot-password` (D15); run `scripts/check-design-index`

Slice run: Vitest for the new page and the CSS, copy and language tests, then targeted Playwright (desktop-chromium, `--grep-invert zshots`, `--workers=2`, no lock) for the new spec.

## 2. Login page link and help text (frontend/)

- [ ] 2.1 `LoginPage`: the "Forgot password?" `TextLink` after the form, before the help text; i18n `login.forgotPassword` and the new `login.linkHint` (en, ru)
- [ ] 2.2 Tests [web-auth/R10-S1], [web-auth/R10-S2] and the runs of [web-auth/R9-S11] that come by the link (arrival, Back and Forward, reload); [web-auth/R10-S3] in Playwright at 360
- [ ] 2.3 Existing tests (D13): in `languageSwitch.test.tsx` `[web-client/R43-S1]` the Tab list gets `'A'` last; in `e2e/publicFrame.spec.ts` `[web-client/R43-S7]` the English words become the new ones and the "unchanged" comments are reworded; in `App.test.tsx` `[web-auth/R1-S5]` gains an assertion on "Forgot password?"; the tests listed in `design.md` "Tests" as passing unchanged stay unchanged and green
- [ ] 2.4 A fresh `reviewer` checks the diff of the five existing test files of D13 (from 1.4 and 2.3) against their scenarios

Slice run: Vitest for `App`, `languageSwitch` and the copy tests, then targeted Playwright (desktop-chromium, `--grep-invert zshots`, `--workers=2`, no lock) for the public frame, auth, focus ring and forgot-password specs, and `scripts/check-scenario-coverage.sh`.

## 3. Checks of the whole change

- [ ] 3.1 Merge `origin/main` with a plain merge commit (no rebase, no force-push), before the full runs, the final shots and the PR-level reviews
- [ ] 3.2 Full Vitest through `lockf -k /tmp/teachdash-unit.lock` (`VITEST_MAX_WORKERS=4`); the test-runner runs the full suite on desktop-chromium, phone-chrome and phone-safari through `lockf -k /tmp/teachdash-e2e.lock` in the background
- [ ] 3.3 Final shots of the shot list (`design.md`), by `.agents/zshots.md`
- [ ] 3.4 PR "Live check" block from the live-check items, with the dev reset-link note, with `scripts/flow/pr-block live-check`
- [ ] 3.5 PR-level reviews, in parallel: the `code-gate-reviewer` (the whole diff) and the `visual-reviewer` (the shots and live-check items)

## Workflow follow-up

- [ ] 4.1 Code review gate
- [ ] 4.2 Archive the change in the same PR (`web-auth` R9 and R10 added; `web-auth` R1 and `web-client` R20, R27 and R43 modified)
- [ ] 4.3 Leave the note for #586 as an issue comment (D14): the reset limits are not lifted in the dev compose
- [ ] 4.4 Mark the PR ready for the final code owner review
