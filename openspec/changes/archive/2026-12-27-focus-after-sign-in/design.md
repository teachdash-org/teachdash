# Design

## Context

`/login` and `/set-password` are under `PublicFrame`, their targets under `AppFrame`, so `AppFrame` mounts anew after a sign-in and `useFocusHeadingOnNavigation` never sees that navigation (and it ignores REPLACE). `StartupFocus` (in every guard, `auth/guards.tsx`) is a mount effect that takes a one-shot ref of `AuthProvider` once and focuses `main h1`; today only a successful startup retry sets it. Every guarded target has its h1 on the first commit after a sign-in, and keeps it through loading and error, except `/teacher/students/:studentId/vocabulary`: on a 404 `TeacherVocabularyPage` puts `NotFoundPage` in its place and focuses the new h1 itself.

## Goals / Non-Goals

**Goals:** focus on the target h1 after a login and a set-password.

**Non-Goals:** the `/join` return, the arrival at `/login`, a forced or hidden focus ring, any change of the startup retry.

## Decisions

### D1 A one-shot request in `AuthProvider`, consumed by `StartupFocus`

`AuthProvider` gets a stable `focusNextTitle()` that sets the existing `startupFocus` ref; `takeStartupFocus` stays the only reader. It is memory only, so a reload or Back never repeats it, and the second effect run of StrictMode takes `false`. Rejected: history state (survives a reload, has to be cleared by a replace); the frame's hook (cannot tell a sign-in from a redirect or a first load). The names `takeStartupFocus`, `startupFocus` and `StartupFocus` stay (proposal D7).

### D2 The pages ask, after a successful answer and right before `navigate`

`LoginPage.tsx` calls `focusNextTitle()` when it does not return to `/join` (`back` is undefined); `SetPasswordPage.tsx` calls it after `setPasswordWithLink` resolves.

- After a successful answer, so that a failed or refused request leaves no pending request.
- Right before `navigate`, so that the next guard that mounts is the one of the target page. The guard of the sign-in page (`AnonymousOnly` on `/login`) is already mounted and does not run its effect again.
- Not inside `login()`, and not for the `/join` return: `/join` has no guard, so nothing takes the request there and a later redirect would focus an h1 (R36-S17). `/join` focuses its own title (web-auth R15).

There is no check whether the person moved focus meanwhile: the navigation removes the sign-in page with every control on it (proposal D6). Focus is a plain `focus()`; the browser decides about the ring (D5).

### D3 The `*` route takes the request too

A student's remembered page can be a signed-in not-found page (the live bar polls on every framed student page). `*` has no guard, so `guards.tsx` exports `withStartupFocus` and `App.tsx` wraps `NotFoundPage` with it. Rejected: leave it out (focus stays on `<body>` and the request stays pending).

### Scenario title

`openspec validate --strict` matches a scenario of a MODIFIED requirement by its whole title, so the delta keeps "Signing in does not move focus" for web-client/R36-S20 although its steps say the opposite, and the steps are what counts. The archive commit renames it in `openspec/specs/web-client/spec.md` to "Signing in moves focus to the new page's h1" (ID and steps unchanged), as `reset-address-limit-scenario` did. The test title carries the ID and the new wording.

### Files and comments

- `auth/AuthProvider.tsx`: `focusNextTitle` in the context. The comment of `takeStartupFocus` ("True once after such a success") and the one of `retryStartup` that names it must say that a sign-in sets the request too.
- `auth/guards.tsx`: export of `withStartupFocus`. The comment of `StartupFocus` ("when a startup retry opened it") and its "gate that renders a page" wording become stale with the `*` route.
- `pages/LoginPage.tsx`, `pages/SetPasswordPage.tsx`: the calls of D2.
- `App.tsx`: the `*` route of D3.
- `ui/AppFrame.tsx`: comment only. The header of `useFocusHeadingOnNavigation` says that signing in is no view change; it must say that the hook ignores it and the sign-in pages ask for focus themselves.
- `frame.test.tsx`: R36-S20 rewritten (proposal D9), with its `/join` leftover test and failed-data run.

`pages/pages.test.tsx` mocks `useAuth` without `focusNextTitle` and is not affected: none of its tests submits the login form, and the function is called only after a successful login. If `LoginPage` called it on render, that file would fail.

No web-auth sentence becomes false: R5 and R6 say which page opens, R15 keeps the title focus of the `/join` arrival, and R17 speaks of arrivals at the login page only.

No Flyway migration and no new dependency.

## Risks / Trade-offs

- A request set on a path without a consumer would focus an h1 on a later redirect. Covered by D2 and D3 and by the `/join` run of R36-S20.
- After a sign-in, Tab goes from the h1 into the page content, past the skip link and the rail, as after any view change.
- A lesson or course reached after a 401 has no link state: the focused h1 reads the fallback title until the page has loaded.
- A browser may show the ring after a mouse sign-in (live check).

## Migration Plan

None: frontend only.

## UI design

### Screens touched

The pages that open after a login or a set-password: the cabinets `/admin`, `/teacher`, `/student`, the remembered page of web-auth R6 (`/profile` and the signed-in not-found page included) and the set-password target (also for a person who was signed in). `/login` and `/set-password` look as before.

### Layout (desktop and 360 px)

No layout change. The h1 is in the page header at 64rem and wider and in the title bar below it.

### States per screen

Loading, load error and not found: focus stays on the h1; the one h1 that is replaced, on a 404 of a student's vocabulary, gets focus from that page. Empty, success: as before. Disabled: the sign-in forms are busy as before.

### Copy (i18n keys and text)

None.

### A11y

Focus goes to the target h1 (`tabIndex={-1}`, not in the tab order) after a login or a set-password, never stays on `<body>`; the next Tab goes into the page content. No ARIA change and no new keyboard handling.

### Components and tokens

Reused: `ui/Title` through `TitleBar`, `PageHeader` and `BuilderHeader`; the global `:focus-visible` outline (`--border-width-strong`, `--color-focus-ring`, `--focus-offset`). No new or changed component or token.

### Visual plan

Both screens keep their look; only focus moves. No new or changed token, component, copy or layout.

**Target page after a sign-in (cabinet, remembered page, set-password target), 64rem and wider**
- Hierarchy: unchanged; the h1 is primary and holds focus.
- Tokens: existing `--border-width-strong`, `--color-focus-ring`, `--focus-offset` (global `:focus-visible`).
- Layout and density: unchanged; the ring hugs the h1 text.

**The same, below 64rem**
- The h1 in the title bar holds focus; the ring stays inside the bar; no scroll, nothing sticky covers it.

**States**
- Loading, load error, not found: focus stays on the h1; a 404 of a student's vocabulary replaces it and that page focuses the new one.
- After a mouse sign-in the ring may be absent; focus is still on the h1.
- A reload, Back or an already signed-in redirect: no change from today.
- `/login` and `/set-password` themselves: unchanged.

### Live-check items

- `/teacher`, teacher, en, 360 px, sign in with Enter: ring whole inside the title bar (width, not shot).
- `/student`, student, ru, 360 px, sign in by tap: h1 focused, no odd ring, no scroll jump (locale and touch).
- `/admin`, admin, en, 1280, sign in by mouse click in Chrome, Firefox and Safari: whether a ring shows (browser-dependent).
- `/set-password#token=…`, invited teacher, en, 1280, submit by Enter: lands on `/teacher` with the h1 focused.
- `/teacher`, teacher, en, 1280, sign in with Enter with VoiceOver or NVDA on: the h1 is announced; next Tab goes into the content.
- `/teacher/courses/<id>/lessons/<id>`, teacher, en, 1280, session ended on the page, sign in again: the lesson h1 is focused (fallback title, then the name).

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "`:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used." (`design-code.md#States`)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target" (`design-code.md#Accessibility`)
- "An in-app arrival at `/login` (a link, Back or Forward) focuses its heading; a redirect or a session end moves no focus, apart from a successful startup retry (web-auth R2-S7) and the Log out focus above (web-auth R17)." (`design-code.md#Accessibility`)
- "Profile opens the Profile page and focus goes to that page's heading (h1, `tabindex="-1"`)." (`design-code.md#Accessibility`)
- "A query-only change made by a page's own controls ... is not a view change: the app frame does not move focus to the heading" (`design-code.md#Accessibility`)
- "Page loading is the text "Loading…" in the page body, with no spinner or skeleton" (`design-code.md#States`)
- "The signed-in navigation follows the page content in keyboard order" and the title bar "scrolls with the page and is not sticky or fixed" (`design-code.md#Components/Rail and phone tab bar`)
- "Use `:focus-visible` over `:focus` (avoid focus ring on click)"; "Sticky headers/footers/overlays must not cover the focused element" (`checklist.md#Focus States`)
- "When an element receives keyboard focus, it must not be entirely hidden by other author-created content" (`accessibility.md#Focus not obscured (2.4.11), new in 2.2`)
- "Tab and Shift+Tab reach every control in a logical order, focus is always visible" (`accessibility.md#Evidence-led check workflow`)
- "**2.4.3** Focus Order: Focus order preserves meaning" (`accessibility-wcag22.md#Success criteria by level`)
- "Native elements first ... Never add key handlers to a `<button>`" (`project-rules.md#Resolved conflicts`, C7)
- "In this project only desktop is shot (1280x800 and state crops)." (`index.md#Visual sources`)

### Shot list

- Crop, `/teacher` h1 after a sign-in with Enter, 1280x800: the only visible effect (focus ring). No "before": it is the plain heading.
- Cabinet after a mouse sign-in: no shot: the frame test for R36-S20 and the live check.
- Remembered page and set-password target: no shot: the h1 style and ring of the crop; R36-S20 test.
- Below 64rem: no shot: phone width is not shot; live check.
- Loading, load error, not found: no shot: the ring of the crop; R36-S20 test (held, answered and failed data, signed-in not-found page).
- A reload, Back or an already signed-in redirect: no shot: no change from today; R36-S20 (reload), R36-S9 (Back).
- `/login` and `/set-password`: no shot: unchanged.
