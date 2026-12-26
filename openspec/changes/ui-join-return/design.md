# Design

## Context

`/join` is public and keeps the link token in its fragment; `LoginPage` decides where a login goes (the R6 sending page or the cabinet). `AnonymousOnly` leaves a login submitted on the page to the page. `sessionStorage` is per tab. See proposal.md for the decisions.

## Goals / Non-Goals

**Goals:** return to `/join` after a login started there, with nothing secret in a URL or log, and one line for #378 to add `/share`.

**Non-Goals:** as "Out of scope" in proposal.md.

## Decisions

### 1. One helper, `src/auth/returnTo.ts`

`saveReturnTo(path, token)`, `takeReturnTo()` (returns the target such as `/join#token=abc`, or undefined) and `clearReturnTo()`. The key is `returnTo`; the allow-list is one constant array `['/join']`, so `/share` is one more entry. Every storage access is inside `try`/`catch` with no logging, so no helper throws; a throw inside the link's click handler would stop the navigation. `save` removes before it sets, so a failed write leaves no older token. `take` reads and removes in one `try`, so a failing remove yields nothing. The target is the matched allow-list entry plus `#` plus `new URLSearchParams({token})`; nothing else from storage reaches the URL.

### 2. The marker

The two links in `JoinForm` pass `state={{ fromJoin: true }}` to `TextLink` and save in `onClick` when `button === 0` and no modifier key is held. `SignInLink` is unchanged. `LoginPage` reads `location.state.fromJoin === true`; an effect calls `clearReturnTo()` when it is false. This one rule covers every other way onto `/login`. The effect is idempotent, so strict mode does not matter. The router keeps the state in `history.state`, so reload and Back keep the marker.

Rejected: clearing at each other entry (many places, and a typed URL would keep the value); no marker (breaks E4).

### 3. Where the value is read

In the submit handler of `LoginPage`, after `await login()`: `const back = marked ? takeReturnTo() : undefined`, then `navigate(back ?? <today's target>, { replace: true, state: back ? { focusTitle: true } : undefined })`. It comes before the R6 target (D4).

Not in `signedIn()` or `apply()`: `login()` calls them before the page reads, so the value would be gone. Not in a `useState` initialiser: strict mode calls it twice, a guard may mount the page with no login, and reading is not the same as a login.

### 4. Removal on other sign-ins and Log out

`AuthProvider` calls `clearReturnTo()` in `sendLogout` after the stale check (success or 401; a failure has thrown already), in `setPasswordWithLink` and in `verifyEmail` after success. Not in `login`, nor in `joinWithLink` (a join is not a login from elsewhere, and a signed-in student's press keeps nothing to use).

### 5. Focus on arrival

`JoinPage` reads once, in a `useState` initialiser, `navigationType !== 'POP' && location.state?.focusTitle === true`, and passes `focusTitle={shown.count > 0 || arrived}` to the view. The existing effect of `JoinView` focuses the title when the view mounts, also while "Loading…" shows, and does not run again when the preview answers. A reload and Back are `POP`, so they move no focus. The preview effect and its `t` dependency are not touched (#1033 owns them). The frame's focus rule does not apply to `/join`, and the startup-focus flag is consumed only by guarded pages.

### 6. Tests

`JoinPage` reads `window.location.hash`, so a flow from `/login` to `/join` needs `BrowserRouter` (as in `App.test.tsx`); `MemoryRouter` does not set the hash. The R15 and R16 tests go to a new `pages/JoinReturn.test.tsx` and clear `sessionStorage` after each test. R16-S4 is the exception: it goes to `auth/AuthProvider.test.tsx` and runs on `AuthProvider` with no routes. On the full app Log out opens an unmarked `/login`, which removes the value by itself, so the test would pass without the removal in `sendLogout`.

Existing tests that change, none with a weaker check:

- `JoinPage.test.tsx`: the R7-S1, S16 and S24, R11-S12 and S14 runs mock the join as 200 instead of 201. R11-S12 had a 201 run and a 200 run of the same flow; they become one, and the failed-load run stays. R7-S9 also checks the new text in `ru`.
- `auth/AuthProvider.test.tsx`: the "a visitor join" entry of `signIns` (a 204 mock) becomes an email verification (201, then `me`); the R6-S5, S9 and S11 assertions stay. The new R16-S4 test is added there.
- `e2e/join.spec.ts`: the R7-S1 test drives 202 and the verification link, so its title is retagged to `web-auth/R12-S1`, which it proves. R7-S1 stays covered by Vitest, and R12-S1 also has a Vitest test; two runners holding one ID is fine for the coverage script. The comment in `e2e/verifyEmail.spec.ts` that names R7-S1 follows.

**Scenario title.** openspec 1.15.0 matches a scenario of a MODIFIED block by its full header and cannot rename one, so the delta keeps "R11-S12 A resend answered 201" over the text that says 200. At archive, after the sync, the header in `openspec/specs/web-auth/spec.md` becomes "A resend answered 200". The test is titled with the new wording.

No Flyway migration, no new dependency, no log or metric.

## Risks / Trade-offs

- [Open redirect from a planted storage value] -> the path must equal an allow-list entry and the target is built from that entry; only the token comes from storage, encoded in the fragment.
- [Token leak] -> it stays in the fragment (not sent to the server or in `Referer`) and in the preview and join bodies as today; `history.state` of `/login` holds only `true`; the `/join#token` history entry already exists (R7-S2); the helper logs nothing.
- [Shared computer: person A presses "Sign in" and leaves, person B logs in on that form and lands on A's teacher link] -> nothing joins without a press (R8); accepted.
- ["Forgot password?" then "Sign in" drops the return] -> accepted (D2); forwarding the marker through those links can be added later.
- [Blocked storage or a link opened in a new tab leads to the cabinet, and the banner no longer says to reopen the link] -> accepted as rare; today's behaviour otherwise.
- [Focus after other sign-ins stays on `<body>`, which departs from `design-code.md#Accessibility`] -> D9, comment on #1077.

## UI design

### Screens touched

`/join` (the visitor's email-taken banner text; arrival after a login). `/login` looks the same.

### Layout (desktop and 360 px)

No layout change. `/join` keeps `--form-width`; at 360 it is full width minus `--space-group` and the banner text wraps.

### States per screen

| Screen | State | Content |
|---|---|---|
| `/join`, visitor | error: email taken | the danger banner with the new text and "Sign in" |
| `/login` from `/join` | all | as today; a failed attempt shows the existing banner and keeps the return |
| `/join` after login, student | loading | focused title, "Loading…" |
| | success | R8 view: "You are signed in as {name}." and "Join {teacher}" |
| | disabled | the existing busy "Joining…" button |
| | error | the existing invalid-link banner or retry |
| `/join` after login, teacher or admin | neutral | the existing staff message and cabinet link |

No empty state is new.

### Copy (i18n keys and text)

Same key, `join.emailTaken`; no new key.

| Lang | Text |
|---|---|
| en | An account with this email already exists. Sign in to join {{teacher}}, or use another email. |
| ru | Учётная запись с этой электронной почтой уже существует. Войдите, чтобы присоединиться к учителю: {{teacher}}, или укажите другую почту. |

In `ru.json` a U+00A0 follows «с» and «к», as in the current text.

### A11y (focus order, keyboard, aria-*)

- The banner keeps `role="alert"`, the link stays a `TextLink` in it, and focus still goes to the email field (web-auth R7-S9).
- Enter on either link behaves as a click.
- On arrival focus is on the h1 (`tabindex="-1"`); the h1 is not a tab stop and the next Tab reaches the next control (the Join button once shown).
- A preview that answers later moves no focus. No new live region or `aria-*`.

### Components and tokens

Reused: `ui/TextLink`, `ui/StatusMessage`, `ui/Title`, `ui/Page`. No new component. New tokens: none.

### Visual plan

No new layout, component or token.

**`/join`, visitor, email taken.** Hierarchy: title, then the form with "Create account and join" primary; the danger banner above the submit; "Sign in" inside the banner and in the line under the form. Tokens: existing `--color-danger-*` banner, `--color-accent` link. Layout `--form-width`; at 360 full width minus `--space-group`, text wraps. Density unchanged (the text gets shorter).

**`/login` reached from `/join`.** No visual change: title, fields, primary "Sign in", "Forgot password?", help line. No notice (D10).

**`/join` after login, student.** The existing R8 view: h1 "Join your teacher" (focused), primary by size; "You are signed in as {name}." secondary; primary "Join {teacher}", full width below `64rem`. First "Loading…" under the focused h1, then the content; nothing else takes focus.

**Dead link or preview failure.** The existing banner or retry; focus stays on the h1.

**Teacher or admin.** The existing neutral banner and cabinet link; focus on the h1.

### Live-check items

| Route, account | State | Why not a shot |
|---|---|---|
| `/join#token=<test link>`, visitor, 360, en and ru | email-taken banner with a long teacher name: wraps, no horizontal scroll | phone and locale not shot |
| `/join` to `/login` to `/join`, student without a teacher, 360, ru | return, focus on the title, Join works | flow, phone |
| same, Enter only, VoiceOver | the title is announced once on arrival; the next Tab is the button | a11y behaviour |
| `/join` after login, student, slow network | "Loading…" under the focused title, then the content; focus stays on the title | transient |
| `/login` from `/join`, reload, wrong password, then the right one | still returns | behaviour |
| `/join` "Sign in" with Cmd-click and middle click, Safari, Firefox, Chrome | the new tab goes to the cabinet; the old tab is unchanged | per browser |
| `/join` "Sign in", then "Forgot password?" and "Sign in" | cabinet, not `/join` | behaviour |
| private window or blocked storage, visitor | links work, login goes to the cabinet, no error | environment |

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target".
- `design-code.md#Accessibility`: "Log out opens the login page and focus goes to the login page's heading (h1, `tabindex=\"-1\"`)".
- `design-code.md#Accessibility`: "Error banners `role=\"alert\"`, success and neutral `role=\"status\"`".
- `design-code.md#States`: "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used."
- `design-code.md#States`: "Page loading is the text \"Loading…\" in the page body, with no spinner or skeleton".
- `design-code.md#Components/Banner`: "A block with the tone's fill and text, padding `--space-group`, `--radius`, icon at `--icon-size` and text side by side, no shadow." "A banner fills its column or container".
- `design-code.md#Components/Login and set-password`: "The form is centred, `--form-width` wide"; the join page uses the same band and form layout.
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping … not by truncating."
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies". "Register: formal «вы» in lower case, neutral tone"; "Verb forms: … messages are in the imperative"; "Always write ё"; "No «пожалуйста»"; a one-letter word is followed by U+00A0.
- `project-rules.md#Base rules`: "pages in `frontend/src/pages/` import no CSS and set no `className`"; "UI copy goes through i18n".
- `project-rules.md#Resolved conflicts` C7: "Native elements first"; C10: "A message says what happened and how to fix it."
- `frontend-design-copy.md#Writing in the interface`: "Let each piece of text do exactly one job." "A button says exactly what happens when it is used".
- `visual-passes.md#Distill`: "No headers restating intros, no repeated explanations: say it once."
- `checklist.md#Navigation & State`: "Links use `<a>`/`<Link>` (Cmd/Ctrl+click, middle-click support)".
- `accessibility.md#Robust`: banners announce through `StatusMessage`; no new live region.

### Shot list

1280x800, en.

1. Full: `/join` after the return, signed-in student, focused title and Join button. The new flow's end state.
2. Full: `/join`, visitor with the email-taken banner. The copy change in context.
3. Full: `/join` after a teacher's return: the staff message and the focused title (R15-S6).
4. Crop: that banner, before and after. The text length changes.
