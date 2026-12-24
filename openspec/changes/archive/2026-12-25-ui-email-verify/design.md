## Context

Frontend only. The backend of #418 is not merged: its 202 answer and `POST /api/email-verifications` exist only as a contract, so both are tested with a mocked API. `ui/MailedLinkNotice.tsx` and `web-admin-teachers` R8 are on `main` (#1027). No new dependency and no Flyway migration.

## Decisions

Join page (`web-auth` R11, R7):

- `api/joinLink.joinWithToken` tells the answers apart by `response.status === 202`. For a 202 it returns `{mailedTo, verifyLink?}`, and throws when `mailedTo` is not a non-empty string (so the generic error shows, as `previewJoinLink` does for a body without `teacherName`); a `verifyLink` that is not a non-empty string is dropped. Otherwise it returns `undefined`.
- `AuthProvider.joinWithLink` returns that result before `/api/me`, `signedIn()` and `apply`, so the auth state stays anonymous. The existing hold in `JoinPage` needs no new code: `answered` with an anonymous state releases at once, so a fragment changed during the request is checked and the notice of the old link is dropped (R7-S27, R11-S14).
- The notice is state inside `JoinForm`, so the entered values and the password stay where they are, in memory only. It renders instead of the intro, the form and the "Already have an account?" line. The neutral `StatusMessage` is `JoinForm`'s first child in both branches, so the live region exists before its text.
- "Send again" is a `<Form>` with one `type="submit" variant="secondary" fullWidth` button and uses one send function with the form, with `useSubmit` and `useFieldErrors.rememberFocus`/`endRequest`. Outcomes are D8; a 200 opens the cabinet and a 403 shows the general failure banner (D18). The success status is cleared at each press. A resend 409 `ALREADY_ENROLLED` or `STUDENT_EXISTS` reaches the existing refusal view. Any other success (201, or a 200 when the person signed in as a student in another tab) takes the existing path to `/student`.
- A second full-width button in `JoinPage.tsx` keeps `web-client` R27-S9 true (it is a submit button of `JoinPage`, and the list of files is unchanged), but the test `[web-client/R27-S9]` in `frontend/src/styles/cssRules.test.ts` counts the uses in `JoinPage.tsx` (2 today) and its count becomes 3, with its comment. No assertion is removed.
- `verifyLink` is `Text wrap` under a label, never an anchor or `TextLink`; not `IssuedLink`, which adds a field, Copy and a note the issue does not ask for.

`MailedLinkNotice` is not reused (D11): it is a `Panel` with a required "Close", its text is the administrator's sentence, its success line sits below the buttons and its retryable errors add a "Try again" button, while this notice is a page view on a form page with one button, the result above it. Only the words are shared: the keys `mailedLink.sendAgain`, `mailedLink.sending` and `mailedLink.sentAgain`.

Verification page (`web-auth` R12):

- The shell follows `SetPasswordPage`: `useState(readToken)`, `useLayoutEffect(removeFragment)`, a `hashchange` listener, a `shown.count` view key and a `running` hold. `removeFragment` moves to `auth/linkToken`.
- It does not follow `useLinkCheck`: that effect aborts and sends again under strict mode, and this token works once. A ref holds the token already sent; no `AbortController`, no cleanup cancel and no client timeout; a `mounted` ref, as in `useSubmit`, ignores late answers. The request is never sent again for a session or language change.
- `AuthProvider.verifyEmail(token)`, like `joinWithLink` except the order: `POST email-verifications` (`sessionCheck: false`), read `teacherName`, then `signedIn()` (the cookie already belongs to the new account), `/api/me`, and apply the user or `error`. Any 201 is success: a body that cannot be read (not JSON, or cut off) is caught and gives no name, since the token is spent and the cookie already belongs to the new account. `signedIn()` makes late answers of a replaced session change nothing (`web-auth` R6, R12-S19). It runs even after the page is left.
- No guard change: `/login` opened by a visitor keeps `LoginPage` when the sign-in arrives later (`AnonymousOnly`), and a later `/` opens `/student`.
- The request waits for the session check, which sets the XSRF cookie.
- After a 201 the page navigates to `/student` with `replace: true` and `{joined}` once the auth state is `user` or `anonymous`; the guard sends an anonymous one (failed load, then no session) to `/login`. Without a non-empty string `teacherName`, `joined` is `''` (R12-S7): `CabinetPage` already focuses its title for any string `joined`, and its one change is to render the status only for a non-empty one. An error with a retry would only lead to 410, and no copy exists for a status without a name.
- A startup error, before the request or after a 201, uses `retryStartup` with `busy` (D9). When it gives way, focus goes to the heading, never `<body>`.
- A failure keeps the problem code, not the message, so a language switch translates it. 410 and 400 are the dead link, whose text for a signed-in person is `verifyEmail.linkInvalidSignedIn`; 409 is `errors.EMAIL_TAKEN`; anything else is `ErrorWithRetry`.
- `SignInLink` of `JoinPage` moves to a shared module in `pages/` and is used by both pages.
- The route `/verify-email` sits in the `PublicFrame` layout route with no guard. The public frame carries the language select (`web-client` R43).

Security (D7): the page posts on load also for a signed-in person, and a 201 replaces the session. The token is never written to the console or a URL.

## Run load rules

`VITEST_MAX_WORKERS=4`; the full Vitest run through `lockf -k /tmp/teachdash-unit.lock`; the full Playwright run through `lockf -k /tmp/teachdash-e2e.lock` in the background; targeted Playwright with `--workers=2` and no lock. `origin/main` is merged in with a plain merge after the last slice and before the full run. Never rebase or force-push.

## UI design

### Screens touched

- Changed: `/join`, new state "notice after 202" for a visitor. All other states keep their look.
- New: `/verify-email` (public, in the `PublicFrame`).
- Docs: `.agents/design/design-code.md` "Login and set-password": `/verify-email` joins the pages of the band, and the sentence on the band select of signed-in pages names it beside `/join` (D10, D13).

### Layout

Both pages: the `PublicFrame` band, `Page layout="form"` (`--form-width`, `--login-top-offset`), `Title`. Density as `/join` and `/set-password` today. At 360 one column of the screen width minus `--space-group` each side; long text wraps anywhere; the button fills the row; no horizontal scroll.

`/verify-email`, desktop and 360 px (the same order):

```
+--------------------------------------------------+
| teachdash                              [English] |  band
+--------------------------------------------------+
|            Email confirmation                    |  h1
|            [ (!) one message               ]     |  Loading… / alert
|            Sign in            or  [ Try again ]  |
+--------------------------------------------------+
```

`/join`, notice:

```
|            Join your teacher                     |  h1, focused
|            [ We sent a link to ... ]             |  neutral status
|            Link for testing:                     |  only with verifyLink
|            http://.../verify-email#token=...     |
|            [ The link was sent again. ]          |  resend result, if any
|            [           Send again           ]    |
```

### States per screen

| Screen | State | Content |
| --- | --- | --- |
| `/join` notice | success (arrival) | neutral status, optional dev link, "Send again" |
| | loading (resend) | button disabled, `aria-busy`, "Sending…", width kept |
| | success (resend) | success status above the button |
| | error (429, 500, network, 400 without fields) | danger alert above the button |
| | disabled | only the button while a resend runs |
| | empty | none; 410, 409 and already enrolled leave for existing views |
| `/verify-email` | loading | "Loading…" |
| | empty (no token) | danger "incomplete" alert and the sign-in or cabinet link |
| | error 410/400, 409 | danger alert and the link; a signed-in person's 410/400 text has no "sign in" sentence |
| | error 429, 500, network | `ErrorWithRetry`, secondary "Try again" |
| | error (session) | `startup.error`, the same component with `busy` |
| | disabled | the retry button while the session retry runs |
| | success | no view of its own: `/student` with the joined status |

### Copy (i18n keys and text)

`_` marks a non-breaking space (U+00A0).

| Key | en | ru |
| --- | --- | --- |
| `join.mailSent` | We sent a link to {{email}}. Open it to finish joining {{teacher}}. | Мы отправили ссылку на {{email}}. Откройте её, чтобы присоединиться к_учителю: {{teacher}}. |
| `join.devLink` | Link for testing: | Ссылка для проверки: |
| `mailedLink.sendAgain` (existing) | Send again | Отправить ещё раз |
| `mailedLink.sending` (existing) | Sending… | Отправка… |
| `mailedLink.sentAgain` (existing) | The link was sent again. | Ссылка отправлена ещё раз. |
| `verifyEmail.title` | Email confirmation | Подтверждение электронной почты |
| `verifyEmail.incompleteLink` | This link is incomplete. Open the link from the email again. | Ссылка неполная. Откройте ссылку из письма ещё раз. |
| `verifyEmail.linkInvalid` | This link is not valid or has expired. Ask your teacher for a new join link. If you already used this link, sign in. | Эта ссылка недействительна или устарела. Попросите у_учителя новую ссылку для присоединения. Если вы уже переходили по этой ссылке, войдите. |
| `verifyEmail.linkInvalidSignedIn` | This link is not valid or has expired. Ask your teacher for a new join link. | Эта ссылка недействительна или устарела. Попросите у_учителя новую ссылку для присоединения. |

Existing, reused: `errors.EMAIL_TAKEN`, `errors.RATE_LIMITED`, `errors.INTERNAL_ERROR`, `errors.generic`, `startup.error`, `ui.loading`, `ui.tryAgain`, `join.title`, `join.signIn`, `join.cabinet`, `join.emailTaken`, `join.alreadyEnrolled`, `join.studentExists`.

### A11y

- `/join`: focus to the h1 when the notice appears; Tab order band select, "Send again"; the status region is rendered before its text; alerts announce themselves; after a resend focus returns to the button.
- `/verify-email`: focus to the h1 on each outcome, on each new link's view, on "Try again" and when the startup error appears after a 201 or gives way; not on the first render. Tab order band select, then the link or retry button.
- Focus never goes to `<body>`.

### Components and tokens

Reused: `PublicFrame`, `Page`, `Title`, `Text`, `TextLink`, `StatusMessage`, `ErrorWithRetry`, `Form`, `Button`, `SignInLink` (moved). New component: none. New token: none.

### Visual plan

`/join`, notice after 202:

- Primary: the h1, then the neutral status (address and teacher). Secondary: "Send again" (secondary, full width below 64rem). Tertiary: the dev link as muted `Text wrap`.
- Order: h1; neutral status; dev label and link (only with `verifyLink`); resend result (success or danger) above the button; button.
- 360 px: one column, email, teacher name and link wrap anywhere; the button fills the row.

`/verify-email`:

- Primary: the h1. Secondary: one message. Tertiary: the link or retry button. No form.
- The link is a `TextLink` in a `Text`; `ErrorWithRetry retryVariant="secondary"`.
- 360 px: the h1 balances onto two lines in `ru`.

### Live-check items

Before #418 the real backend never answers 202 and has no verification endpoint, so each item needs a mocked API (Playwright `page.route`); the phone and `ru` ones are Playwright assertions, not shots.

- `/join#token=abc`, visitor, en and ru, 360 px: notice with a 100-character email, long teacher name and dev link; no horizontal scroll.
- The same, ru, 360 px: resend busy, sent again, 429.
- `/verify-email#token=abc`, visitor, en and ru, 360 px: 410, 409, retry error, incomplete.
- `/verify-email#token=abc`, signed-in teacher: 201 replaces the session and lands in `/student`; 410 shows "Go to your cabinet".
- Real stack, visitor, `/join#token=<real>`, 1280: the 201 join still lands in `/student` with the status (covered by e2e R7-S1).
- Screen reader: the notice is announced after focus moves to the h1 (cannot be shot).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "A band at the top ... The form is centred, `--form-width` wide, with its top at `--login-top-offset`; ... set-password and the join page (`/join`) use the same band and form layout." (design-code.md#Components/Login and set-password)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ("Saving…", "Sending…"), `aria-busy="true"`, and its width does not change... Page loading is the text "Loading…" in the page body, with no spinner or skeleton" (design-code.md#States)
- "Error banners are `role="alert"`; success and neutral banners are `role="status"`. The icon is aligned to the first text line." "A banner fills its column or container, also when it has a retry; the retry button sits below it at its own width." (design-code.md#Components/Banner)
- "one primary per group. Secondary: surface fill, control border." "A full-width variant exists for phones." (design-code.md#Buttons, icons and tooltips/Button roles)
- "Buttons never touch fields, cards or each other" (design-code.md#Space and shape)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target" and "After a form request ends, in every form, focus returns to the control that had it when the request started" (design-code.md#Accessibility)
- "UI copy is neutral, sentence case, second person, no apologies" (design-code.md#Copy and languages); ru: "a one-letter word is followed by a non-breaking space (U+00A0)", buttons are infinitives, busy labels nouns, «ё» always (design-code.md#Copy and languages)
- "All copy goes through i18n ... Error messages say what happened and how to fix it" (checklist.md#Content & Copy)
- "Text containers handle long content: ... `overflow-wrap: anywhere`" (checklist.md#Content Handling)
- "Disable spellcheck on emails" and keep `new-password` autocomplete on the form (checklist.md#Forms) (unchanged fields)
- "Use live regions to announce dynamic content changes without moving focus." (accessibility.md#Robust, "Live regions")
- "A button says exactly what happens when it is used... An action keeps the same name through the whole flow" (frontend-design-copy.md#Writing in the interface): "Send again" / "sent again".
- Error states need a next step, not the message alone (ui-ux-pro-max ux "Error Recovery"; critique-rubric.md#9. Help users recognise, diagnose and recover from errors).
- Tokens only; no new radius or shadow; pages set no `className` (project-rules.md#Base rules, C3, C5).

### Shot list

Desktop 1280x800, `en`, mocked API. No "before" shot: no existing view changes its look.

1. Full: `/join` notice with dev link (the main changed screen).
2. Full: `/verify-email` 410 (the longest message and its link).
3. Full: `/verify-email` 500 with "Try again" (the error-with-retry state).
4. Crop: resend busy (R29 width and label).
5. Crop: "sent again" success (new feedback).
6. Crop: resend 429 banner above the button (spacing of banner and button).
7. Crop: `/verify-email` 409 (second dead end).
8. Crop: `/verify-email` incomplete link (no-token state).
9. Crop: `/verify-email#token=abc`, visitor, verification request held ("Loading…").
10. Crop: `/verify-email#token=abc`, visitor, `/api/me` fails, then "Try again" pressed with the retry held (startup error, busy button).
11. Crop: `/join#token=abc`, visitor, notice after a 202 without `verifyLink` (the production look).
12. Crop: `/verify-email` 410 for a signed-in person (its own text and "Go to your cabinet").

## Risks

- A link requested by someone else signs the opener into that person's account (D7, flagged for the engineer). With #418, one click of the address's owner also confirms a registration made with their address and the requester's password; the mail text of #418 should say to ignore it if not requested.
- A mail scanner that runs page scripts can consume the token first; the person then gets 410, whose "sign in" sentence is the mitigation.
- Before #418, a hand-typed `/verify-email#token=x` shows a generic error with retry.
- A reload of `/verify-email` after the fragment is removed shows "incomplete"; its text says to open the link from the email again.
- A mistyped email: the person reloads and fills the form again (D2).
