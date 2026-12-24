Every task lands its tests with "[<scenario ID>]" at the start of the title. The 202 answer and `/api/email-verifications` are mocked (Vitest, `page.route`). Run load rules: `design.md`, "Run load rules".

## 1. Join page notice (frontend/)

- [x] 1.1 `api/joinLink.ts` returns `{mailedTo, verifyLink?}` for a 202 and throws without a usable `mailedTo`; `AuthProvider.joinWithLink` returns it with no `/api/me` and no sign-in
- [x] 1.2 `JoinPage`: the notice, the dev link as text, focus and the status region; i18n `join.mailSent`, `join.devLink` (en, ru); tests [web-auth/R7-S26], [web-auth/R7-S27], [web-auth/R11-S1] to [web-auth/R11-S4]
- [x] 1.3 "Send again" and its outcomes (design.md "Decisions", D8), with the `mailedLink.sendAgain`, `sending` and `sentAgain` keys; in `[web-client/R27-S9]` (`styles/cssRules.test.ts`) the `JoinPage.tsx` count becomes 3 and its comment names the button; no assertion removed
- [x] 1.4 Tests [web-auth/R11-S5] to [web-auth/R11-S15]; [web-auth/R11-S16] in Playwright at 360
- [x] 1.5 A fresh `reviewer` checks the diff of `frontend/src/styles/cssRules.test.ts` against [web-client/R27-S9] (D17)

Slice run: Vitest for `JoinPage`, `AuthProvider` and the CSS and copy tests, then targeted Playwright (desktop-chromium, `--grep-invert zshots`, `--workers=2`) for the join specs, and `scripts/check-scenario-coverage.sh`. The real-stack `[web-auth/R7-S1]` stays green unchanged.

## 2. Email verification page (frontend/)

- [x] 2.1 `auth/linkToken` gets `removeFragment` (used by `SetPasswordPage`); `SignInLink` moves to a shared module in `pages/`
- [x] 2.2 The verification call and `AuthProvider.verifyEmail`, any 201 being success; the page and the route `/verify-email` in the `PublicFrame`; `CabinetPage` shows no status for an empty `joined`; i18n `verifyEmail.*` (en, ru)
- [x] 2.3 Tests [web-auth/R12-S1] to [web-auth/R12-S16], [web-auth/R12-S18] and [web-auth/R12-S19], with [web-auth/R12-S2] under React strict mode; no guard change
- [x] 2.4 Tests [web-auth/R12-S17] and [web-client/R43-S9] in Playwright at 1280 and 360
- [x] 2.5 `.agents/design/design-code.md` "Components/Login and set-password": the email confirmation page (`/verify-email`) uses the same band and form layout, and "except on `/join`, which has no Profile menu and keeps the band select" names `/verify-email` too (D10, D13); run `scripts/check-design-index`
- [x] 2.6 New tests for the `/verify-email` runs of [web-client/R20-S1], [web-client/R20-S3] and [web-client/R36-S27]; the existing tests of these IDs stay unchanged

Slice run: Vitest for the new page, `SetPasswordPage` and `JoinPage`, then targeted Playwright (desktop-chromium, `--grep-invert zshots`, `--workers=2`) for the verify-email, join and set-password specs, and `scripts/check-scenario-coverage.sh`.

## 3. Checks of the whole change

- [x] 3.1 If `origin/main` moved, merge it in with a plain merge commit (no rebase, no force-push)
- [x] 3.2 The test-runner runs the full suite on desktop-chromium, phone-chrome and phone-safari (the one failure, [web-client/R43-S9] on phone-safari, was a test-only Tab issue; fixed, `verifyEmail` and `joinFrame` rerun on all three)
- [x] 3.3 Final shots of the shot list (`design.md`), by `.agents/zshots.md`
- [x] 3.4 PR "Live check" block from the live-check items, with `scripts/flow/pr-block live-check`
- [x] 3.5 PR-level reviews: visual review of the shots and live-check items

## Workflow follow-up

- [x] 4.1 Code review gate
- [x] 4.2 Archive the change in the same PR (R11 and R12 added; `web-auth` R7 and `web-client` R20, R36 and R43 modified)
- [x] 4.3 Mark the PR ready for the final code owner review
