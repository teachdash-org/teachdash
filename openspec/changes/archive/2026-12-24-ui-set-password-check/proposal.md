# The set-password page says right away that a link is dead

## Clarifications

Issue #158, with the code owner's comment of 2026-12-23 (in scope). Items 1-11 were
decided by the main agent on the engineer's delegation (unattended run, 2026-12-24).

1. **Is there a link under the dead-link message?** No. Reason: the issue asks for "one
   message", and adding a link later is easy. Options: (a) none, chosen; (b) as `/join`,
   "Sign in" for a visitor and "Go to your cabinet" when signed in (the researcher's
   recommendation).
2. **Which variant is "Try again" of a failed link check?** Secondary, as on `/join`.
   Reason: one rule for a failed check on both link pages; one prop to undo. Options:
   (a) secondary, chosen; (b) primary, as this page's session-check error.
3. **What does a 400 `VALIDATION_FAILED` at the check show (malformed token)?** The
   dead-link message. Reason: the person entered nothing and a retry cannot help. This
   goes beyond the issue's "410" (engineer must look). Options: (a) dead-link message,
   chosen; (b) the failed state with "Try again".
4. **A fragment without a token on an open page?** The incomplete-link message, as
   `/join`. Reason: one rule for both link pages; typed passwords are dropped. Options:
   (a) the message, chosen; (b) ignore the change.
5. **Which text does a dead link show?** The existing `errors.LINK_INVALID`; no new string.
   Reason: same text as the submit and `/join`, and it names no sender. Options: (a) reuse,
   chosen; (b) a new `setPassword` key naming the teacher or administrator.
6. **The link dies between the check and the submit?** The form stays, with the existing
   message. Reason: the issue, and web-auth/R5-S5 and R5-S9. It differs from `/join`
   (web-auth/R7-S10). Options: (a) keep the form, chosen; (b) replace it, as `/join`.
7. **Loading, the dead-link look and focus?** "Loading…"; the danger `StatusMessage`; focus
   goes to the title after "Try again" and after a new link, not on first load. Reason: the
   design sources decide all three. Options: none other in the sources (a spinner or
   skeleton is ruled out by `design-code.md`).
8. **Is a check that never answers given up?** Yes, after 10 s, as `/api/me`
   (web-auth/R2-S8), showing the failed state. Reason: a reload loses the token, so a hung
   check would strand the person; `/join` has no such limit. Options: (a) no limit, as
   `/join`; (b) 10 s, chosen.
9. **The dev stack's rate limit of the check?** One line in `infra/docker-compose.dev.yml`
   lifts it, like its neighbours, so repeated local e2e runs do not get 429. Dev only;
   production limits are untouched. Options: (a) add the line, chosen; (b) rely on mocks.
10. **A new link while a submit runs?** It waits: dropped when the submit succeeds, shown
    when it fails. The `JoinPage` lines are repeated, no shared hook. Reason: the copy is
    shorter than a hook and `JoinPage` stays untouched. Options: (a) repeat, chosen; (b)
    extract a shared hook.
11. **When is the check sent?** After the session check ends (CSRF cookie); its effect
    depends on a boolean, not on the status, and not on `t`; the token leaves the address
    bar inside the `hashchange` listener too. Reason: otherwise a used link is checked
    again after a submit, a language switch wipes typed passwords, or a token stays in the
    address bar. Options: none that keeps R5.
12. **A deactivated account's link (Engineer must look).** A consequence of the backend
    contract (accounts R29), not a choice of this change: the check answers 410, so the page
    shows the dead-link message on load. Before, it showed the form and then
    `ACCOUNT_DEACTIVATED` on submit; that message now appears only when the account is
    deactivated between the check and the submit (web-auth/R5-S7).
13. **Existing tests changed (run decision, Engineer must look).** The tests of
    `/set-password` get a mock answer for the link check (files in `design.md`, "Test
    changes"); R5-S6 and R5-S12 also assert that no check is sent, and web-client/R15-S6
    gains two states. Reason: the form now waits for the check, as the modified R5 says. No
    assertion is removed and no THEN is weakened; a fresh `reviewer` checks the diff.

Standing answers of the engineer: no token, radius or shadow change (C5); no new dependency
(C16). A part that would need one is left out and logged.

## Research

One angle, run by one `frontend-researcher`: the states and behaviour of the page, the
behaviour with a new link, and the copy. Conclusion: split `SetPasswordPage` into a keyed
view, as `JoinPage`; send the check once the session check ends; keep the form on a
submit-time 410 or 409; build every state from existing components with no new i18n key.
The traps are the effect dependencies, the fragment of a link pasted during a submit, and
unit and e2e mocks that do not know `/password-links/check`.

## Why

A mailed set-password link can be dead when it is opened. Today the person learns that only
after choosing and typing a password twice. A second link pasted into the same tab is also
ignored.

## What Changes

- `/set-password` checks the link on load with `POST /api/password-links/check`, after the
  session check. It shows "Loading…" until the answer, then the form, the dead-link message
  (410, or 400 for a malformed token), or an error with "Try again" (any other failure, or
  no answer in 10 seconds).
- The link of a deactivated account shows the dead-link message on load (accounts R29),
  no longer the form and then `ACCOUNT_DEACTIVATED` on submit.
- A link that dies between the check and the submit keeps the form and shows the existing
  `LINK_INVALID` or `LINK_CONFLICT` message.
- A second link in the same tab is read: the page starts anew for it and checks it; a
  running submit holds the change until it fails.
- The dev stack lifts the rate limit of the check.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-auth`: R13 and R14 added; R5 modified (the form also waits for the link check).

## Out of scope

- The backend endpoint (#556, done) and its production rate limit.
- `/join` and `JoinPage`, including that it asks again on a language switch (follow-up
  filed: #1033).
- The texts of `errors.*`, including "Please" and "reload" in existing strings.
- A link under the dead-link message.
- Restoring an earlier link with Back.

## Impact

- `frontend/src/pages/SetPasswordPage.tsx`, its unit tests, other tests and e2e files whose
  mocks must answer the check (listed in `design.md`).
- `infra/docker-compose.dev.yml`: one environment line, dev only.
- No API, database, dependency, i18n key or design token changes.
