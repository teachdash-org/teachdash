# Design

## Context

`SetPasswordPage.tsx` reads the token once (`useState(readToken)`), removes the fragment and
shows the form after the session check. `JoinPage.tsx` already has the pattern this change
needs: an outer page that listens to `hashchange` and a view keyed by a link counter.
`POST /api/password-links/check` answers 204, 410 `LINK_INVALID` or 400
`VALIDATION_FAILED` (accounts R29), is public, needs the CSRF cookie that `/api/me` sets,
and ignores sessions.

## Goals / Non-Goals

Goals: web-auth R13, R14 and the modified R5. Non-goals: those of the proposal.

## Decisions

- **Two components in `SetPasswordPage.tsx`.** The page holds `latest` (token), `shown`
  (`{token, count}`) and `running` (a submit holds the view). The view is
  `key={shown.count}`, never the token, and takes `focusTitle={shown.count > 0}`. The
  `JoinPage` lines are repeated, not shared: two hold states instead of three, and
  `JoinPage` stays untouched.
- **The `hashchange` listener removes the fragment itself** (read the token first, then
  `replaceState`). A layout effect of a new view is not enough: during a submit no new view
  mounts. `replaceState` fires no `hashchange`, so there is no loop. The first opening
  keeps today's layout effect.
- **The hold is released only on a failed submit.** On success the view must not swap before
  it navigates. `setPasswordWithLink` reads the user from the submit answer, so the
  "answered, but the session load failed" state of `JoinPage` does not exist here.
- **The check effect depends on `token`, a boolean `checkable` (status `anonymous` or
  `user`) and the retry attempt.** Not on `state.status`: a successful submit turns
  `anonymous` into `user` before the cabinet opens, and a recheck of the used link would
  get 410. Not on `t`: a language switch would check again. The failure keeps the problem
  code and is translated at render (`messageForCode`).
- **Abort and time limit.** An `AbortController` per check, aborted in the effect cleanup
  (strict mode, a new link, unmount); answers of a cancelled request are dropped. A timer
  aborts it after 10 s with a `TimeoutError` reason, which `apiRequest` turns into an
  error, not a deliberate cancel; a `cancelled` flag set by the cleanup tells the two apart,
  as in `AuthProvider`.
- **The request** is `apiRequest('password-links/check', {method: 'POST', body: {token},
  signal})`, with the default session handling: the path is `permitAll`, so no 401 is
  expected, and `sessionCheck.test.tsx` counts the `sessionCheck: false` call sites.
- **Outcomes.** 204: form. 410, and 400 (decision 3): dead. Everything else: failed.
- **Dev stack.** One line in `infra/docker-compose.dev.yml`, next to its neighbours:
  `TEACHDASH_RATE_LIMIT_PASSWORD_LINK_CHECK_MAX: "1000000"` (the property is in
  `application.properties`; check the mapping when adding it). Production is untouched.

No new dependency, component, i18n key, token or Flyway migration.

## Test changes

Unit: a mock that matches `url.endsWith('/password-links')` does not match the check, so the
check needs its own 204 answer. No assertion is removed or weakened.

| File | Change |
|---|---|
| `pages/SetPasswordPage.test.tsx` | mock answer for the check in `backend()`, `holdMe()` (204) and the inline mocks of web-client R29-S3 and R29-S9; new tests of R13 and R14 |
| `pages/PasswordHints.test.tsx` | mock answer only |
| `pages/ProfilePage.test.tsx` (web-profile/R6-S4) | mock answer only |
| `languageSwitch.test.tsx` (web-client/R20-S3) | mock answer only |
| `ruPages.test.tsx` (web-client/R15-S3, two tests) | route `'POST password-links/check'` answering 204 |

E2E: a made-up token now gets a real 410, so `**/api/password-links/check` is mocked with 204.

| File | Change |
|---|---|
| `accounts.ts` | new shared helper `usableLink`, the mock of the check |
| `fieldStates.spec.ts` (three tests) | mock only |
| `passwordToggle.spec.ts` (web-client/R45-S2) | mock only |
| `russianFit.spec.ts` (web-client/R15-S6, R29-S6) | mock only; R15-S6 also gains the dead-link and failed-check states at 360 px in `ru` (new assertions) |
| `skeleton.spec.ts` | mock only |
| `publicFrame.spec.ts` (web-client/R43-S2, S3, S5) | mock only; in R43-S5 the submit stays unmocked and still gets the real 410 |

Unchanged: tests that open `/set-password` without a token, and those with real usable links
(`auth.spec.ts`, `focusAfterRequest.spec.ts`, `adminTeachers.spec.ts`). Their holds on
`**/api/password-links` do not catch `/check`.

## UI design

### Screens touched

`/set-password` only.

### Layout (desktop and 360 px)

All states: `PublicFrame` band, `Page layout="form"` (`--form-width`, title offset
`--login-top-offset`), h1 `Title` with `tabIndex={-1}` always first. Same at 1280 and 360
(the column is full width less `--space-group` gutters).

### States per screen

- **Checking** (session or link): "Loading…"; one continuous text across both checks.
- **Usable** (success): the form, as today.
- **Dead link** (410, 400): the danger message only, no form, no button, no link.
- **Check failed** (error): the translated error with a secondary "Try again".
- **Incomplete link** (empty): unchanged, no request.
- **Submit running** (disabled): unchanged.
- **Submit failed after a good check:** unchanged; fields and values kept.
- **New link:** the view is replaced whole.

### Copy

Existing keys only, no new string.

| Key | `en` | `ru` |
|---|---|---|
| `ui.loading` | Loading… | Загрузка… |
| `ui.tryAgain` | Try again | Повторить попытку |
| `errors.LINK_INVALID` | This link is not valid or has expired. Please ask for a new one. | Эта ссылка недействительна или устарела. Запросите новую. |
| `errors.LINK_CONFLICT` | This link cannot be used right now. Please try again or ask for a new link. | Эту ссылку сейчас нельзя использовать. Попробуйте ещё раз или запросите новую ссылку. |
| `errors.RATE_LIMITED` | Too many requests. Try again in a few minutes. | Слишком много запросов. Попробуйте через несколько минут. |
| `errors.INTERNAL_ERROR` | Something went wrong on our side. Please try again later. | Что-то пошло не так на нашей стороне. Попробуйте позже. |
| `errors.CSRF_INVALID` | Your session check failed. Please reload the page and try again. | Не удалось проверить ваш сеанс. Перезагрузите страницу и попробуйте ещё раз. |
| `errors.generic` | Something went wrong. Please try again. | Что-то пошло не так. Попробуйте ещё раз. |
| `setPassword.title` | Set your password | Задайте пароль |
| `setPassword.password` | New password | Новый пароль |
| `setPassword.confirm` | Repeat the password | Повторите пароль |
| `setPassword.submit` | Set password | Задать пароль |
| `setPassword.submitting` | Setting password… | Сохранение пароля… |
| `setPassword.incompleteLink` | This link is incomplete. Please use the full link you were given or ask for a new one. | Эта ссылка неполная. Воспользуйтесь полной ссылкой, которую вам дали, или запросите новую. |

### A11y

Focus is not moved on first load. "Try again" moves it to the h1, which keeps it through
"Loading…" and the result. A replaced view focuses its h1. Dead-link and failed states are
announced by `role="alert"`. Keyboard order in the failed state: band language select, then
"Try again".

### Components and tokens

Reused: `Page`, `Title`, `Text`, `StatusMessage`, `ErrorWithRetry`
(`retryVariant="secondary"`), `Form`, `PasswordInput`, `Button`. Tokens, all through these
components: `--color-danger-background`, `--color-danger-text`, `--color-accent`,
`--color-on-accent`, `--color-control-border`, `--space-block`, `--space-group`,
`--form-width`, `--login-top-offset`, `--radius`, `--color-focus-ring`. New: none.

### Visual plan

- **Checking:** primary h1; secondary `Text` `ui.loading`. No spinner, no banner. No flash
  between the two checks.
- **Usable:** unchanged. Primary h1 and the accent submit; fields; "Show" toggles
  secondary. Focus not moved on load.
- **Dead link:** primary h1; then `StatusMessage tone="danger"` with `errors.LINK_INVALID`
  (icon and text, `role="alert"`). No form, no button. Low density.
- **Check failed:** primary h1; `ErrorWithRetry` with the translated error,
  `retryVariant="secondary"`, the button at its own width below the banner.
- **Incomplete link:** unchanged (`setPassword.incompleteLink`, no request).
- **Submit failed after a good check:** unchanged; danger banner above the submit, fields
  and values kept.
- **New link:** the view is replaced whole; h1 focused (ring visible by keyboard), nothing
  of the old view remains.

### Live-check items

- `/set-password#token=<used link>`, visitor, `ru` and `en`, 360 px: the dead banner wraps,
  no horizontal scroll. Other width and locale.
- `/set-password#token=<usable>` with the check blocked in devtools, visitor, `ru`, 360 px:
  alert and "Try again". Other width and locale.
- Same tab, paste a second real link over a half-filled form, visitor, `en`: new empty form,
  fragment gone, h1 focused. An interaction, not a still.
- `/set-password#token=<usable>`, then two more real links pasted into the same tab, then
  Back and Forward, visitor, `en`: no old view returns, no request. Browser history
  behaviour.
- A real mailed or issued link opened in phone Safari, visitor: form after "Loading…". Real
  device.
- `/set-password` with a usable link while signed in as admin: form, then the teacher
  cabinet (web-auth/R5-S10). Already in e2e, one manual pass.
- `/set-password#token=<usable>` with the check blocked in devtools, visitor: switch `en`
  to `ru` on the check-failed state; the message retranslates, no new request.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "Loading (a request in flight): the button is disabled, its label becomes the progressive form (...), `aria-busy="true"`, and its width does not change (...). Page loading is the text "Loading…" in the page body, with no spinner or skeleton until lists are real." `design-code.md#States`
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border (...) A form-level error is a banner." `design-code.md#States`
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used." `design-code.md#States`
- "A block with the tone's fill and text, padding `--space-group`, `--radius`, icon at `--icon-size` and text side by side, no shadow. Error banners are `role="alert"` (...). A banner fills its column or container, also when it has a retry; the retry button sits below it at its own width." `design-code.md#Components/Banner`
- "A band at the top (...). The form is centred, `--form-width` wide, with its top at `--login-top-offset` (...) set-password and the join page (`/join`) use the same band and form layout." `design-code.md#Components/Login and set-password`
- "Primary: accent fill, on-accent text; one primary per group. Secondary: surface fill, control border." `design-code.md#Buttons, icons and tooltips/Button roles`
- "After a form request ends, in every form, focus returns to the control that had it when the request started (...). When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target" `design-code.md#Accessibility`
- "UI copy is neutral, sentence case, second person, no apologies" `design-code.md#Copy and languages`
- "Register: formal «вы» in lower case (...). No «пожалуйста», even where the English copy keeps "Please"." `design-code.md#Copy and languages`
- "Buttons never touch fields, cards or each other" `design-code.md#Space and shape`
- "At 360 every page fits without horizontal scroll" `design-code.md#Layout and screens`
- "C3 Tokens only. Reuse an existing token first" `project-rules.md#Resolved conflicts`; pages "import no CSS and set no `className`: they use `src/ui/` components." `project-rules.md#Base rules`
- "C10 Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." `project-rules.md#Resolved conflicts`
- "Treat failure and emptiness as moments for direction, not mood. Say what went wrong and how to fix it" `frontend-design-copy.md#Writing in the interface`
- "Do empty, loading and error states keep the layout steady, with no jumps?" `visual-criteria.md#6. Density`
- "Async updates (toasts, validation) need `aria-live="polite"`" `checklist.md#Accessibility`; this project announces errors by `role="alert"` (Banner above).
- "Don't force users to re-enter information they already provided in the same session." `accessibility.md#Redundant entry (3.3.7), new in 2.2` (typed passwords survive a language switch).
- "Check for: ... work kept when something fails (no wiped form)." `critique-rubric.md#5. Error prevention`

### Shot list

Desktop 1280x800, `.agents/zshots.md` method; a fresh teacher per state.

1. `before/set-password-dead-link.png`: a used link on the branch before the change (shows
   the form). The look changes.
2. `set-password-dead-link.png`: full screen, visitor, real used link. The main new state.
3. `set-password-check-failed.png`: full screen, check aborted by `page.route`. New state.
4. `set-password-form.png`: full screen, real usable link. Proves the unchanged form after
   the check.

No loading shot (the existing text line); submit-time errors are unchanged, no crop.

## Risks / Trade-offs

- [`errors.CSRF_INVALID` says to reload, and a reload loses the token] → "Try again" is
  offered next to it; the text is out of scope.
- [A signed-in deactivated person loses the session on the check] → same as the `/join`
  preview; their next request gets 401.
- [Back and Forward after pasted links return no old view, unlike `/join`] → the history
  entries hold no token once the fragment is removed; live-check item.
- [Many e2e openings could reach the check's rate limit] → mocks, and the dev override.
