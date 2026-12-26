# Design

## Context

`LoginPage` focuses its title only when Log out brought the person there. `App` already tracks whether the app has navigated since it loaded (`navigated`) and passes it to `ForgotPasswordPage` as `focusOnArrival` (web-auth R9). `/login` sits under `PublicFrame`, which moves no focus itself.

## Goals / Non-Goals

Goal: web-auth R17. Non-goal: focus after a sign-in (#1208), the join page, any visual change beyond the existing focus ring on an arrival.

## Decisions

### D1. The arrival signal is read in `LoginPage`

- `frontend/src/App.tsx`: pass `focusOnArrival={navigated}` to `LoginPage`.
- `frontend/src/pages/LoginPage.tsx`: capture at mount `focusOnArrival && navigationType !== 'REPLACE'` (`useNavigationType`), and focus the title in an effect of its own when it is true. The Log out effect stays as it is.

The action is `PUSH` for a link, `POP` for Back, Forward, a load and a reload, and `REPLACE` for `<Navigate replace>`, which makes every redirect and session end. A Log out that ends on a signed-in page reaches `/login` by a replacing redirect, so only the Log out effect fires. A Log out that ends while the person is on `/join` or `/set-password` leaves its flag for the first login page shown after it: a redirect there focuses the title by the Log out effect, and "Sign in" fires both effects on the same h1, which is harmless (web-client R36-S10). No page that links to `/login` changes, and no join page file changes.

Both conditions are needed:

- `navigated` alone is wrong: `/`, a guarded URL, a session end and a Log out all change the location key, also on a first load, so opening `/teacher` signed out would focus the title.
- `location.key` alone (for example `key !== 'default'`) is wrong: a reload of an entry that was reached in-app keeps its key, so the reload would focus. `navigated` compares with the key at load and is false there.

The value is captured at mount, so a later render does not focus again. Under StrictMode the second `focus()` on the focused heading does nothing.

### Rejected

- B. A shared hook in `PublicFrame`, like the one of `AppFrame`: it touches every public page and their own focus rules, and misses arrivals from a signed-in frame, because the public frame mounts anew.
- C. Router state on each link to `/login`: edits every linking page, the join files included (clarification 2), and cannot cover Back and Forward.

### Dependencies and migrations

None.

## Security

Nothing is stored, no URL changes, and no request is added.

## Risks / Trade-offs

- A future `replace` link to `/login` would not focus the title. Accepted: it is a redirect by this rule.
- A redirect, apart from a successful startup retry (web-auth R2-S7) and the Log out focus of D1, leaves focus on `<body>`, also after an in-app move or the not-found "start page" link, an exception to design-code.md (Accessibility), where a view change focuses the heading; this change records it there (clarifications 5, 6 and 16).
- A remount of an already open login page (a late join or email verification that ends in the status `error` after the person left to `/login`) would focus again. Very narrow, accepted.
- Startup error, then an in-app arrival, then "Try again" answered 401 after the person focused the language select: the arrival takes focus back. web-auth R17 says it wins over the clause of R2-S7 (clarifications 8 and 14).
- Back to `/login` that loads a new document (for example after an emailed `/set-password` link was opened in the same tab) is a first load and focuses nothing.
- The long MODIFIED block of web-client R36 would conflict with a concurrent delta on R36; none is open (#1198 modifies R29).

## UI design

### Screens touched

`/login` only, its focus on arrival.

### Layout (desktop and 360 px)

Unchanged (`Page layout="form"`, `--form-width`). The focus ring wraps the h1 text only and moves nothing. At 360 px no horizontal scroll.

### States per screen

- Arrived in-app (also with the session-ended or unreachable banner): the title is focused.
- First load, reload, redirect, session end: no change, no ring.
- Loading (startup check): after an in-app arrival, the title is focused once the page appears.
- Empty, error, disabled, success of the form: unchanged.

### Copy (i18n keys and text)

No new or changed key.

### A11y

The h1 (`tabindex="-1"`, already there) takes focus, so a screen reader reads it; the next Tab goes to the email field. No field is focused, so no mobile keyboard opens. `focus()` keeps the default scrolling, as `/forgot-password` does, so the title comes into view in a short or scrolled window. Keyboard, `aria-*` and DOM are otherwise unchanged.

### Components and tokens

Reused: `ui/Title`, the global `:focus-visible` rule with `--color-focus-ring`, `--border-width-strong` and `--focus-offset`. New tokens and components: none.

### Visual plan

`/login`, arrived in-app (the only changed state)

- Hierarchy: unchanged. Primary: the form and its submit button; secondary: h1; tertiary: "Forgot password?" and help text. The ring marks focus, not a new level.
- Tokens: `--color-focus-ring`, `--border-width-strong`, `--focus-offset` through the global `:focus-visible`. None new.
- Layout: unchanged (`Page layout="form"`, `--form-width`); the ring wraps the h1 text only and must not move anything.
- Density: unchanged.

`/login`, arrived with the session-ended or unreachable banner

- Same as above; the ring must not touch the banner below (`--space-block` under the title).

`/login`, first load, reload, redirect, session end

- No change: no ring.

### Live-check items

Route `/login`, anonymous, unless said otherwise.

- 360 px, `en` and `ru`, arrival by "Forgot password?" then "Sign in": ring hugs the title, not clipped, no horizontal scroll (phone width is not shot).
- `ru`, 1280: the same arrival, title «Вход» (other locale).
- Backend unreachable, so the banner is shown: "Forgot password?" then "Sign in" by keyboard: title focused, the ring does not touch the banner.
- Chrome, Firefox, Safari: arrival by a mouse click and by the keyboard, whether the ring shows (browser heuristic, no shot proves it).
- VoiceOver: arrival reads the title once (not visual).
- Reload after an in-app arrival, and Back after a reload on `/forgot-password`: no focus, then focus (history behaviour).
- `/join#token=<valid>`, visitor, "Already have an account? Sign in"; `/verify-email` incomplete link "Sign in": title focused (same visual as the shots).
- 1280x400 window, scrolled `/join` then "Sign in": the title is in view (overflow case).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target" (`design-code.md#Accessibility`)
- "Log out opens the login page and focus goes to the login page's heading (h1, `tabindex="-1"`)" (`design-code.md#Accessibility`)
- "Back and Forward within the same path follow the same rule." (query-only changes move no focus) (`design-code.md#Accessibility`)
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset` … `outline: none` is never used." (`design-code.md#States`)
- "The form is centred, `--form-width` wide, with its top at `--login-top-offset`" and the language select is "the first tab stop" (`design-code.md#Components/Login and set-password`)
- "At 360 every page fits without horizontal scroll" (`design-code.md#Layout and screens`)
- "Sticky headers/footers/overlays must not cover the focused element" (`checklist.md#Focus States`)
- "`autoFocus` sparingly—desktop only, single primary input; avoid on mobile" (`checklist.md#Touch & Interaction`): the change focuses a heading, never a field.
- "When an element receives keyboard focus, it must not be entirely hidden" (`accessibility.md#Focus not obscured (2.4.11), new in 2.2`)
- "Use live regions to announce dynamic content changes without moving focus." (`accessibility.md#Live regions (4.1.3)`)
- "New UI built in a change meets these rules and WCAG 2.2 AA." (`project-rules.md#Base rules`)

### Shot list

Desktop 1280x800, `en`. The change touches one screen and only its focus state, so there are two full screens instead of 3-5.

1. Full: `/login` after keyboard arrival from `/forgot-password`: the ring on the title.
2. Full: `/login` with the session-ended message after keyboard "Forgot password?" then "Sign in": ring and banner spacing.
3. Crop: the title block on a first load, no ring (proves nothing changed there; it is also the "before").
4. Crop: the title block with the ring after Back (the changed state).
