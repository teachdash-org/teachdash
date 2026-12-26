# Proposal

## Why

After a successful login or set-password the target page replaces the history entry and focus is left on `<body>` (issue #1208): on the cabinet, on the page that sent a 401 (web-auth R6) and on the set-password target. `design-code.md` (Accessibility) says a view change focuses the new view's heading, while web-client R36-S20 and its test say that signing in moves no focus.

## Clarifications

### The engineer's answers

1. Option A: focus goes to the h1 of the target page after a sign-in: the cabinet, the page that sent a 401 (web-auth R6), the set-password target. web-client R36-S20 and its approved test change; the changed THEN is allowed.
2. No edit under `.agents/design/`. No new dependency, no new or changed token, radius or shadow.
3. Out of scope: the return to `/join` after a login (web-auth R15, #340), the arrival at `/login` (#1077).
4. Unattended: the orchestrator decides the other questions and logs them (options, reason, undo).

### Decisions after research

- D1, decided by the main agent on the engineer's delegation. Mechanism. Options: (a) a one-shot in-memory request in `AuthProvider`, consumed by the existing `StartupFocus`; (b) history state like `focusTitle`; (c) the frame's hook. Choice (a). Reason: smallest diff, StrictMode safe, and memory only, so a reload or Back never repeats it; (b) survives a reload and must be cleared, (c) cannot tell a sign-in from a redirect. Undo: remove the request function and its two calls.
- D2, decided by the main agent on the engineer's delegation. Who asks for focus. Choice: `LoginPage` (not when it returns to `/join`) and `SetPasswordPage`, right before their `navigate`; rejected: `login()` itself. Reason: the `/join` return has no consumer and would leave a stale request that a later redirect takes (breaks R36-S17). Undo: same as D1.
- D3, decided by the main agent on the engineer's delegation. The signed-in not-found page as the remembered page. Options: (a) wrap the `*` route in the same consumer; (b) leave it out. Choice (a). Reason: otherwise focus stays on `<body>` there and the request stays pending. Undo: unwrap the route.
- D4, decided by the main agent on the engineer's delegation. Specs. Options: (a) MODIFIED R36: its text and R36-S20 with several runs; (b) a new scenario R36-S35 or a new requirement. Choice (a), with S20 retitled. Reason: web-auth R5 and R6 say which page opens and stay as they are. Undo: revert the delta.
- D5, decided by the main agent on the engineer's delegation. Focus ring. Options: (a) plain `focus()`, the browser decides by `:focus-visible`; (b) force or hide the ring. Choice (a). Reason: as for every other view change (`design-code.md#States`). A ring after a mouse sign-in may differ by browser: live check. Undo: none needed.
- D6, decided by the main agent on the engineer's delegation. "The person moved focus meanwhile". Options: a rule for it, or none. Choice: no rule. Reason: the navigation removes the page with every control the person could be on, so focus would fall to `<body>`. Undo: add the `focusUnmoved` check.
- D7, decided by the main agent on the engineer's delegation. Names. Options: keep or rename `takeStartupFocus`, `startupFocus` and `StartupFocus`. Choice: keep them and correct their comments. Reason: smallest diff, test mocks name them. Undo: rename.
- D8, decided by the main agent on the engineer's delegation. Shots. Choice: one crop, the `/teacher` h1 after a sign-in with Enter at 1280x800; the rest by test or live check. Reason: the focus ring is the only visible effect. Undo: drop the crop.
- D9, decided by the main agent on the engineer's delegation. Tests. Choice: R36-S20 in `frontend/src/frame.test.tsx` is rewritten with the changed THEN, which the engineer allowed (answer 1). No other existing test is expected to change. Undo: restore the old test together with the delta.

- D10, decided by the main agent on the engineer's delegation. The reload check of task 1.1. Options: a remount through `initialEntries`, or a new `BrowserRouter` on the same history entry. Choice: the second, and the task line is reworded. Reason: the session-end path and the link token are read from `window.location`; it still fails when the request is kept in history state. Undo: none needed.
- D11, decided by the main agent on the engineer's delegation. `frame.test.tsx` mocks `api/liveSessions` itself: as the setup file does, but the not-found run of R36-S20 sends the real request, because it needs its 401. Undo: drop that run and the mock.

### Spec critique, round 1

Decided by the main agent on the engineer's delegation.

- F1: the `/join` return had no scenario. R36-S20 gets a `/join` run with a later redirect; task 1.2 is titled with it.
- F2: R36-S20 gets two runs: set-password while signed in (web-auth R5) and the remembered `/profile`.
- F3: the reload check could not fail. It remounts at the location and history state the sign-in left.
- F4: R36-S20 and task 1.1 cover failed data; the "same h1" sentences and "no shot" reasons are corrected.
- F5: every live-check item names route, account and state.

Not filed: `LoginPage` still navigates to the cabinet when the person opened "Forgot password?" during the request (existing behaviour, low).

## Research

One angle, a frontend research (frontend-researcher-1): the sign-in paths, the focus mechanism, the targets and the affected specs and tests. Only the two sign-in navigations (`LoginPage` without the `/join` return, `SetPasswordPage`) leave focus on `<body>` and need a one-shot request; every guarded target has its h1 on the first commit; only web-client R36 (text and S20) changes.

## What Changes

- After a login or a set-password, focus is on the h1 of the page that opens: the cabinet, the page that sent a 401 (also a signed-in not-found page) or the link account's cabinet.
- web-client R36: the text names the sign-in among view changes. To keep it under the length limit, two clauses that R36-S13 (the `main` size container) and R36-S30 (no second logout request) already state leave the text; no behaviour change.
- web-client/R36-S20 keeps its ID and gets the opposite outcome. `openspec validate --strict` refuses a new scenario title inside a MODIFIED block, so the delta keeps the old title "Signing in does not move focus"; the archive commit renames it in the main spec to "Signing in moves focus to the new page's h1".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: R36 (focus after a sign-in).

## Impact

Frontend only, one PR: `frontend/src/auth/AuthProvider.tsx`, `frontend/src/auth/guards.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/pages/SetPasswordPage.tsx`, `frontend/src/App.tsx`, the comment in `frontend/src/ui/AppFrame.tsx` and `frontend/src/frame.test.tsx`. No API, backend, migration or dependency.

## Out of scope

- The return to `/join` after a login (web-auth R15, #340) and the arrival at `/login` (web-auth R17, #1077).
- The arrivals after a join or an email verification: they already focus the h1.
- Any edit under `.agents/design/`, new copy, token, radius or shadow.
- The navigation of `LoginPage` after the person left the page during the request.
