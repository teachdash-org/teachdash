## Context

Frontend only. The backend of #522 is on `main`: `POST /api/password-resets` needs no session, needs CSRF, answers 202 with an empty body to every well-formed address in every mode, 400 for bad input and 429 over the limits of `accounts` R19 (10 per 10 minutes per IP, 3 per hour per address). No new dependency and no Flyway migration.

## Decisions

- A module under `api/` sends `{email}` to `password-resets` and resolves only on status 202, without reading the body, so nothing in a response can reach the page (`web-auth/R9-S6`, D16). Any other 2xx is a failure with the generic message (D19, `web-auth/R9-S8`); `apiRequest` alone resolves on every 2xx, so the module checks the status, as `api/joinLink.ts` does. It does not pass `sessionCheck: false`, as the join link calls do not, so `auth/sessionCheck.test.tsx` stays as it is.
- `pages/ForgotPasswordPage.tsx` follows `LoginPage`: an `inFlight` ref and a busy state, `missingFields`, `useFieldErrors` with `rememberFocus`, `endRequest` and `place`; no client format check (the backend answers 400) and no client timeout (D11). The address is trimmed before it is sent and shown.
- The confirmation is state of the page (the sent address); no navigation and no history entry. The neutral `StatusMessage` is in the same place in both views and empty before the answer, so the live region exists before its text.
- The route sits in the `PublicFrame` layout route behind `AnonymousOnly` (D10), which gives the loading state, the startup error and the redirect. No guard change.
- Focus on arrival (D5, D18): the h1 is focused on mount when the entry is in-app. `App`, which stays mounted above all routes, reads the location and latches "navigated" once `location.key` differs from the key of its first render; the page reads that flag. A first load and a reload start with it unset; after any navigation it stays set, so Back and Forward, to the first entry too, focus the h1. `useNavigationType()` cannot tell this (Back and a first load are both `POP`), and neither can the key alone (a reload keeps the entry's key). After a startup retry the existing guard focus applies. Focus on `/login` is not changed (follow-up).
- "Sign in" below both views is the existing `pages/SignInLink`.
- The comment in `ui/PublicFrame.tsx` names the pages of the band.
- `web-auth` R2 is not modified: `/forgot-password` behaves as `/login` there ("another guarded page"). `web-client` R36 is not modified (D17), and R17, R29 and R31 list their own forms and stay true.
- `web-client/R43-S7` is reworded: the help line shows the words of `web-auth` R10, and the wrapping rule changes none.
- `.agents/design/design-code.md`, "Login and set-password" (D15): the list reads "set-password, the join page (`/join`), the email confirmation page (`/verify-email`) and the forgot-password page (`/forgot-password`) use the same band and form layout".

## Tests

The reset POST is mocked in Vitest and in Playwright (`page.route`) for every state (D14): the dev compose does not lift the reset limits, the three Playwright projects share one IP, and the in-memory counter outlives a rerun. No `infra/` change.

Existing tests that change (D13), each checked by a fresh `reviewer`:

| Test | Change | Why it is not weakened |
| --- | --- | --- |
| `frontend/src/languageSwitch.test.tsx:244-263` (`[web-client/R43-S1]` Tab order) | the exact list gets one `'A'` after `'BUTTONsubmit'` | still an exact, ordered list, with one more stop |
| `frontend/e2e/publicFrame.spec.ts:492-497` (`[web-client/R43-S7]`) | the literal English help words become the D20 words, and the comments that say the words are "unchanged" are reworded | still an exact literal of the shipped text |
| `frontend/src/styles/cssRules.test.ts:395-433` (`[web-client/R27-S9]`) | `pages/ForgotPasswordPage.tsx` joins the file list with count 1; the comment names it | still exact equality of files and counts |
| `frontend/src/i18n/busyLabels.test.ts:6-21` (`[web-client/R29-S5]`) | `BUSY_KEYS` gets `forgotPassword.submitting` | one more key is checked |
| `frontend/src/App.test.tsx:681-693` (`[web-auth/R1-S5]`) | gains assertions that the text holds "Forgot password?" (D21) and the condition "if the email does not arrive" (`reviewer` F1) | two assertions more, none removed |

Tests that pass unchanged only if the wording and the placement keep their conditions, which D6 and D20 do:

- `frontend/src/App.test.tsx:681-693` (`[web-auth/R1-S5]`), its two existing assertions: the D20 text matches `/ask your teacher or administrator/i` and `/link/i`.
- `frontend/src/i18n/copyRules.test.ts:96-101`: the `ru` text holds a one-letter word followed by U+00A0.
- `frontend/e2e/publicFrame.spec.ts:442-492` (`[web-client/R43-S7]`, `ru`): the text wraps to two or more lines, no line ends on a one-letter word, the last line at 360 holds two or more words.
- `frontend/e2e/focusRing.spec.ts:6-45`: the link comes after the submit button.
- `frontend/src/auth/sessionCheck.test.tsx:119-139`: the new call does not pass the flag.

The runs of `[web-client/R20-S1]` and `[web-client/R20-S3]` for `/forgot-password` are new tests; the existing tests of these IDs stay unchanged.

## Run load rules

`VITEST_MAX_WORKERS=4` for every Vitest run; the full Vitest run through `lockf -k /tmp/teachdash-unit.lock`; the full 3-project Playwright run through `lockf -k /tmp/teachdash-e2e.lock` in the background; targeted Playwright with `--workers=2` and no lock. `origin/main` is merged in with a plain merge after the last slice and before the full runs, the final shots and the PR-level reviews. Never rebase or force-push.

## UI design

### Screens touched

- Changed: `/login`, a "Forgot password?" link and new help text.
- New: `/forgot-password` (public, in the `PublicFrame`): form and confirmation.
- Docs: `.agents/design/design-code.md` "Login and set-password" (D15).

### Layout

Both pages: the `PublicFrame` band, `Page layout="form"` (`--form-width`, `--login-top-offset` from 40rem, `--space-section` below), `Title`. At 360 one column of the screen width minus `--space-group` each side; long text wraps anywhere; the button fills the row; no horizontal scroll.

`/forgot-password`, form (idle, busy, error):

```
| teachdash                              [English] |  band
|          Reset your password                     |  h1
|          Enter your account email to ...         |  muted intro
|          Email                                   |
|          [                                   ]   |
|          [ (!) alert, only on a form error   ]   |
|          [             Send link             ]   |  primary
|          Sign in                                 |  accent link
```

Confirmation, desktop and 360 px (the same order):

```
|          Reset your password                     |  h1, focused
|          [ (i) If this address has an account,]  |  neutral status
|          [     a link is on its way.          ]  |
|          [     Address: anna@example.com      ]  |
|          Sign in                                 |
```

### States per screen

| Screen | State | Content |
| --- | --- | --- |
| `/forgot-password` form | idle / empty | title, intro, empty field, "Send link", "Sign in" |
| | loading (request) | field disabled; button disabled, `aria-busy`, "Sending…", width kept |
| | error, empty or 400 with a field error | danger border, icon and message under the field |
| | error 400 malformed or with no field error it can place, 403, 429, 500, network, a 2xx other than 202 | danger alert above the button; value kept |
| | disabled | field and button while the request runs only |
| | loading / error (session) | the `AnonymousOnly` states in the form column, as `/login` |
| `/forgot-password` confirmation | success (202 only) | neutral status with the sentence and the address, "Sign in" |
| `/login` | all | unchanged, plus the link and the new help text |

### Copy (i18n keys and text)

`_` marks a non-breaking space (U+00A0).

| Key | en | ru |
| --- | --- | --- |
| `login.forgotPassword` | Forgot password? | Забыли пароль? |
| `login.linkHint` | Use “Forgot password?” to get a link by email. If the email does not arrive, ask your teacher or administrator for a new link. | Ссылку по почте можно получить через «Забыли пароль?». Если письмо не приходит, попросите у_учителя или администратора новую ссылку. |
| `forgotPassword.title` | Reset your password | Сброс пароля |
| `forgotPassword.intro` | Enter your account email to get a link for a new password. | Введите электронную почту учётной записи, чтобы получить ссылку для сброса пароля. |
| `forgotPassword.submit` | Send link | Отправить ссылку |
| `forgotPassword.submitting` | Sending… | Отправка… |
| `forgotPassword.sent` | If this address has an account, a link is on its way. | Если для этого адреса есть учётная запись, ссылка уже отправляется. |
| `forgotPassword.sentTo` | Address: {{email}} | Адрес: {{email}} |

Reused: `login.email`, `join.signIn`, `fieldErrors.*`, `errors.RATE_LIMITED`, `errors.CSRF_INVALID`, `errors.INTERNAL_ERROR`, `errors.MALFORMED_REQUEST`, `errors.generic`, `startup.error`, `ui.loading`, `ui.tryAgain`.

### A11y

- h1 `tabIndex={-1}`; focused on every in-app entry, Back and Forward included, and after the 202; not on a first load or reload.
- Tab order of `/forgot-password`: band select, email, "Send link", "Sign in". Of `/login`: select, email, password, Show, Sign in, "Forgot password?".
- After a failed request focus returns to the control that had it; a field error takes the focus to the field.
- The status region is rendered empty before the answer, in the same position in both views; alerts are `role="alert"`; `aria-invalid` and `aria-describedby` come from `TextInput`.
- Input: `type="email"`, `autocomplete="username"`, `required`, `spellCheck={false}`; no `autoFocus`.

### Components and tokens

Reused: `PublicFrame`, `Page`, `Title`, `Text`, `Form`, `TextInput`, `Button` (`busy`, `fullWidth`), `StatusMessage` (`block`), `TextLink`, `SignInLink`. No `IssuedLink`, `Panel` or `MailedLinkNotice`. New component: none. New token: none.

### Visual plan

`/login` (desktop and 360):

- Primary: the h1, then the Sign in button (the only filled control). Secondary: the fields. Tertiary: the accent text link, then the muted help text.
- Order: h1; banners; form; link line (`Text` + `TextLink`); help text (`Text`). Gaps are the existing `--space-block` margins.
- At 360 the button fills the row; link and help text start-aligned and wrapping.

`/forgot-password`, form:

- Primary: the button. Secondary: h1 and field. Tertiary: intro (`--color-text-muted`), link (`--color-accent`).
- `--form-width`, `--login-top-offset`, `--space-*`. Check that the title-to-intro gap equals the title-to-field gap of `/login` (the empty status region sits between).

`/forgot-password`, confirmation:

- Primary: the status (`--color-neutral-*`, info icon; the address wraps anywhere). Secondary: h1. Tertiary: the link. No button. The banner fills the column.

### Live-check items

The shots are desktop `en`; 360 and `ru` are Playwright assertions plus these items.

| Route, account, locale | State | Why not a shot |
| --- | --- | --- |
| `/forgot-password`, visitor, en and ru, 360 | idle, field error, 429, confirmation with a 100-character address: no horizontal scroll | width and locale |
| `/login`, visitor, en and ru, 360 | link and help text wrap; no one-letter word at a line end | width and locale |
| `/forgot-password`, visitor, ru, 1280 | idle and confirmation | locale |
| `/forgot-password`, visitor, en, real stack, 1280 | one submit answers 202 and shows the confirmation | real backend; one request only (3 per hour, 10 per 10 minutes) |
| `/forgot-password`, signed-in teacher | redirects to `/teacher` | no own look |
| `/forgot-password`, visitor, en | screen reader announces the status after h1 focus; keyboard walk from login to reset and back | cannot be shot |
| `/forgot-password`, visitor, `smtp` stack with Mailpit | the mailed link opens `/set-password` | belongs to #586 |

Getting a reset link in dev: the dev stack runs `response` mode, where this endpoint sends and stores nothing (`accounts/R18-S10`). For a real mail, export `TEACHDASH_MAIL_DELIVERY=smtp MAIL_HOST=mailpit MAIL_PORT=1025 MAIL_FROM=dev@localhost` in the shell that runs `docker compose up` (`docs/deployment.md`, "Mail", "Local flow"), request the reset for an active account and open the mail in Mailpit, `http://localhost:8025` by default (`TEACHDASH_MAIL_UI_PORT`; service `mailpit` of `infra/docker-compose.dev.yml`). The link starts with `APP_BASE_URL`.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "A band at the top ... The form is centred, `--form-width` wide, with its top at `--login-top-offset` ... labelled fields, one primary button, the help line muted." (design-code.md#Components/Login and set-password)
- "A field is a label (600), the control, an optional hint ... and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." (design-code.md#Components/Fields)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change" (design-code.md#States)
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border ..., an alert icon ... and the message below it ...; `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner." (design-code.md#States)
- "Error banners are `role="alert"`; success and neutral banners are `role="status"`." "A banner fills its column or container" (design-code.md#Components/Banner)
- "Primary: accent fill, on-accent text; one primary per group." "A full-width variant exists for phones." (design-code.md#Buttons, icons and tooltips/Button roles)
- "Buttons never touch fields, cards or each other" (design-code.md#Space and shape)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target" (design-code.md#Accessibility)
- "After a form request ends, in every form, focus returns to the control that had it when the request started ...; a field error keeps the focus on that field" (design-code.md#Accessibility)
- "UI copy is neutral, sentence case, second person, no apologies"; ru: formal «вы», action buttons infinitives, busy labels nouns, U+00A0 after a one-letter word, «» quotes, ё always (design-code.md#Copy and languages)
- "Shadow only on overlays"; tokens only; pages import no CSS and set no `className` (design-code.md#Space and shape; project-rules.md#Base rules, C5)
- "Personal-data fields get their autocomplete tokens" (project-rules.md C8); "Disable spellcheck on emails"; "Submit button stays enabled until request starts" (checklist.md#Forms)
- "`autoFocus` sparingly ... avoid on mobile" (checklist.md#Touch & Interaction)
- "Text containers handle long content ... `overflow-wrap: anywhere`" (checklist.md#Content Handling)
- "Error messages say what happened and how to fix it" (checklist.md#Content & Copy)
- "A button says exactly what happens when it is used ... An action keeps the same name through the whole flow" (frontend-design-copy.md#Writing in the interface)
- "Interactive targets must be at least 24 × 24 CSS pixels (AA, C9). Exceptions: inline text links, ... and targets where a 24 CSS px circle ... does not overlap another target." (accessibility.md#Target size)
- "Use live regions to announce dynamic content changes without moving focus." (accessibility.md#Live regions (4.1.3))
- "Is there one clearly primary element per screen, and does it read first?" (visual-criteria.md#1. Hierarchy)
- "Left-align by default" (refactoring-ui.md#7. Layout and composition)
- "Do empty, loading and error states keep the layout steady, with no jumps?" (visual-criteria.md#6. Density)

### Shot list

Desktop 1280x800, `en`, mocked API.

1. Full: `/login` before (the baseline of the changed screen).
2. Full: `/login` after (the new link and help text, and their order).
3. Full: `/forgot-password` idle (the new screen: hierarchy and frame).
4. Full: `/forgot-password` confirmation (the second view of the new screen).
5. Crop: empty submit, field error (new field state).
6. Crop: busy button and disabled field.
7. Crop: 429 banner above the button (required by the issue).

## Risks

- A mistyped address gets the same confirmation and the person waits. The address is shown, and the login help names the teacher or administrator.
- The fourth request for an address within an hour gets "Try again in a few minutes" while the wait may be up to 60 minutes (`errors.RATE_LIMITED`, D9).
- In `smtp` mode with mail not configured (#520) the page says a link is on its way and nothing arrives.
- On the dev stack (`response` mode) nothing is ever sent; see "Getting a reset link in dev".
