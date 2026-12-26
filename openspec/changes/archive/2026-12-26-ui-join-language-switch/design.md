# Design

## Context

The preview effect of `JoinPage` lists `t` in its dependencies, because it stores the translated message of a failure. A language switch gives a new `t`, so the effect runs again. See proposal.md for the decisions.

## Goals / Non-Goals

**Goals:** a switch sends nothing, and the failed check reads in the new language.

**Non-Goals:** as "Out of scope" in proposal.md.

## Decisions

### 1. Keep the code, translate at render

The `failed` check holds `code: string | undefined` (`failure.code` of an `ApiError`, else undefined) instead of `message`. The view renders `messageForCode(check.code)`, so the text is the same as today and is built again on each render. `t` leaves the effect's dependencies, and `errorMessage` leaves the imports if nothing else uses it. `SetPasswordPage` and `VerifyEmailPage` already do this.

Keeping the error object and calling `errorMessage(failure, t)` at render would not work: `ApiError.message` is translated when the error is built, and `errorMessage` returns it as is.

Rejected:

- `t` in a ref, or the lint rule disabled: no second request, but the message never follows the language.
- A "token already asked" ref: more state, and it collides with the abort on cleanup and with strict mode.

### 2. Relation to other rules

`web-client` R20-S7 keeps a message on screen in its language until the next action. The failed check is a page-level exception, as `web-auth` R13-S5 and R12-S15 are; the submit banner and field errors follow R20-S7 as before.

### 3. What stays from `ui-join-return`

The `returnTo` storage, its allow-list and the router state of the "Sign in" links, and the focus on the heading (on arrival and on "Try again") are not touched.

No Flyway migration, no new dependency, no log or metric.

## Risks / Trade-offs

- [A form keeps a banner or field errors in the old language next to the new one] -> the rule of `web-client` R20-S7, as today.
- [A test counts requests before the switch has rendered and passes vacuously] -> it waits for the Russian text first.

## UI design

UI design: none, behaviour only: no markup, CSS, copy or token changes

## Live-check items

- `/join#token=abc` (a dev link), anonymous visitor, `en` then `ru`, 1280 and 360: type values, switch; the values stay and the network tab shows no second `join-links/preview`. Why: a real browser.
- Same route, the preview blocked in the browser, `en` then `ru`: the alert and "Try again" change language, with no new request. Why: a locale state.
- Same route, signed-in student, switch to `ru`: the button view stays, with no second preview. Why: a role run.
