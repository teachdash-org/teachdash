# Design

## Context

See proposal.md, "Why". Paths are under `frontend/src`.

- `apiRequest` (`api/client.ts:245-306`) returns as soon as the headers arrive; callers read the body themselves (`api/pages.ts`, `api/imports.ts` and others). Many callers never read it (`void` calls such as `api/liveSessions.ts:112`, `api/parts.ts:97`; `discardBody` in `api/passwordReset.ts:10`; `api/useLiveStream.ts:284`; `api/homework.ts:363`).
- `api/emailVerification.ts:11-16` catches a failed `json()` on purpose: any success of a single-use link is a new session.
- `toApiError` (`client.ts:199-224`) turns a cut problem body into an `ApiError` with the status, and `callSessionHandlers` (`:227-243`) then acts on 401/403.
- `isDeliberateCancel` (`client.ts:95-106`) reads only the caller's signal and excepts a reason named `TimeoutError`.
- Callers with their own limit, all below 30 s: startup check and reachability and set-password link check (10 s), live stream and live pages (10 s, 20 s).
- The awaited forbidden handler does its own `me` read with its own 10 s (`auth/AuthProvider.tsx`).
- Model calls: up to two sends of 60 s plus 5 s to connect, about 130 s, so 150 s is enough. Caddy sets no transport timeout (`infra/Caddyfile`). Import upload and media upload are XHR, not `apiRequest` (`api/imports.ts:294-299`, `api/media.ts`).

## Goals / Non-Goals

**Goals:** one limit in one module; every waiting `apiRequest` caller ends; callers' code unchanged except for the longer limit and the verify-email message.

**Non-Goals:** see proposal.md, "Out of scope".

## Decisions

### The timer lives in `apiRequest`

- A new option `timeoutMs`, default 30_000. `translate` in `api/translate.ts` and `extractDraft` in `api/imports.ts` pass 150_000.
- An own `AbortController` whose signal goes to `fetch`. The caller's `signal` is forwarded by listener: `if (signal?.aborted) forward(); else signal?.addEventListener('abort', forward, { once: true })`, with `forward = () => controller.abort(signal.reason)`. `AbortSignal.any` is too new for older phones.
- The timer sets an own boolean `timedOut` and aborts with `new DOMException('', 'TimeoutError')`. The boolean, not `error.name`, decides: an older WebKit may reject with `AbortError` instead of the reason (not verified), and a caller's own `TimeoutError` must keep today's generic text.
- Order in a catch: `isDeliberateCancel(options.signal)` rethrows (always the caller's signal, never the internal one); else `timedOut` gives `ApiError({ message: errors.timeout, cause })`; else as today.
- `ApiError` gets a boolean `isTimeout`, default false, set only on the errors of this limit (the three paths: no headers, cut problem body, failed read of a 2xx body).
- A non-ok answer: after `toApiError`, `timedOut` is checked before anything uses the error, so a cut problem body gives the no-status error and `callSessionHandlers` is not reached.
- One `finally` clears the timer and removes the listener, before the session handlers run.

### A successful body is read inside `apiRequest`

- A status of 204 or 205, or an answer without a body: the response is returned as it is. The status decides, not `response.body` alone: a 204 has a non-null `body` in Chromium and WebKit (null in node), and `new Response(bytes, {status: 204})` throws.
- Otherwise `arrayBuffer()`, then `new Response(bytes, { status, statusText, headers })`.
- When the read fails, the returned `Response` has the same status, status text and headers and no body, and its own `json`, `text`, `arrayBuffer` and `blob` reject with the error, so a reading caller gets that error object: `ApiError(errors.timeout)` for the limit, the raw error otherwise (a caller's cancel included). A caller that does not read succeeds. An already errored stream as the body does not do: Chromium rejects its readers with `TypeError: Failed to fetch`, whatever the stream holds; WebKit and node keep the error (probed at the code gate review). No timer is involved, so the reason against wrapped readers (below) does not apply.
- `response.url` and `type` are lost; no caller uses them.
- `discardBody` callers of a success now wait for the body.
- A cut 2xx body of the email confirmation still signs in, with no teacher's name (`web-auth` R12-S7).

### Verify-email shows the timeout text

`pages/VerifyEmailPage.tsx` builds its message from the problem code, which a timeout does not have. Its `failed` outcome also keeps `isTimeout`, and the render shows `t('errors.timeout')` when it is set, else `messageForCode(code)` as today. The text is built at render, so it follows a language switch (`web-auth` R12-S15) (D12).

### Rejected

- Throwing from `apiRequest` when the 2xx body fails: loses the sign-in of a single-use link and fails callers that never read.
- Wrapping `json`, `text` and `blob` of the real response: the timer runs on for every caller that never reads, and `body` and `clone` bypass the wrapper.
- Returning parsed data: about 90 call sites and most mocks change.
- Deciding by `error.name`, and `AbortSignal.any`: above.
- A separate `timeoutMs` to exempt verify-email and forgot-password (D7).
- For verify-email, a client-made `code` (callers read "no code" as "not known whether done") and storing the translated string (D12).

### Unchanged on purpose

- `errorMessage()` and `ui/useSubmit.ts` already show the new message in dialogs and forms.
- Four surfaces build their text from `code` and say `errors.generic` after a timeout: the `JoinPage` preview, `PracticeStart`, `PracticeQuestion` and `LessonPage` (line 1632) (D13). The `SetPasswordPage` link check has its own 10 s limit.
- Own texts stay: the translation panel, region extraction and region image, item Save (`errors.generic`), answer sending, list load failures.
- Callers that treat a failure without status as "not known whether done" already re-read (closing, homework edit and delete, adding students, page drafts, answers).
- `web-content-items` R25-S31 and its test (D8).
- No new dependency, no Flyway migration.

### Comments that become false

"`apiRequest` never times out" in `api/useLiveStream.ts:47`, `pages/StudentLivePage.tsx:42` and `pages/useLiveAnswers.ts:7`: reworded to say why the shorter limit stays.

## UI design

### Screens touched

One page changes by itself: `/verify-email` shows the new text in its failed state (D12). The same new error string appears on every surface that already shows a request error through `errorMessage()`; the example is the "End live lesson" confirmation. The four surfaces of D13 keep `errors.generic`.

### Layout (desktop and 360 px)

Desktop: as today, banner below the footer buttons, wraps inside `--dialog-width`. 360 px: the same; en 104 and ru 101 characters wrap to about four lines (estimate); the dialog scrolls inside itself if needed. `/verify-email`: today's banner with "Try again" under the title, the text wrapping in the form column at both widths.

### States per screen

Loading is today's busy button for up to 30 s; then error. `/verify-email`: "Loading…" for up to 30 s, then the error with "Try again". No empty, success or disabled change.

### Copy (i18n keys and text)

`errors.timeout`, next to `errors.generic`:

- en: "The server did not answer in time. Your change may or may not have been saved. Reload the page to check."
- ru: «Сервер не ответил вовремя. Изменение могло сохраниться, а могло и нет. Обновите страницу и проверьте.» (U+00A0 after «а», «и», «и»)

### A11y (focus order, keyboard, aria-*)

The existing `role="alert"` banner; focus returns as today (`useRefocusAfterError`, `ui/useSubmit.ts`); Escape works once the request has ended. `/verify-email` moves focus to its title, as for any failure. No new focus stop or attribute.

### Components and tokens

Reused: `ErrorWithRetry` on `/verify-email` and the existing banner (`--color-danger-background`/`-text`, `--space-group`, `--radius`, `--icon-size`). None new.

### Visual plan

One state only (request error after the limit), on every surface that already shows a request error.

- Hierarchy: unchanged. Primary: the dialog's buttons, enabled again; secondary: the danger banner with the new text. On `/verify-email`: the title, the banner, the secondary "Try again".
- Tokens: existing banner tokens; none new.
- Layout and density: as above; the error keeps the layout, no reserved space.

### Live-check items

A hang can be made on a local stack by pausing the backend after the page has loaded (suggestion, not tried).

- `/teacher/live/<id>`, teacher, en and ru, 360x740 and 1280x800, "End live lesson" confirmed with the backend paused: after 30 s the buttons unlock, the text wraps without horizontal scroll, Escape closes. Not a shot: needs a real 30 s wait and a phone width.
- `/teacher/live/<id>`, teacher, en: "End live lesson" confirmed with the backend answering: the lesson ends, with no error (a 204 in a real browser). Not a shot: behaviour.
- `/verify-email`, signed out, en and ru, 360x740 and 1280x800: open `#token=abc` (a dead link), pause the backend, change the fragment to `#token=def`: after 30 s the `errors.timeout` banner and "Try again", focus on the title, no horizontal scroll. Not a shot: needs a real 30 s wait.
- `/login`, signed out, ru, 360: submit with the backend paused: the text under the form wraps, the fields unlock. Not a shot: phone width and locale.
- `/teacher/courses`, teacher, en: rename a course with the backend paused, then resume it: the late answer changes nothing, the typed title stays. Not a shot: behaviour.
- A real phone, `/teacher/live/<id>`: lock the screen during a pending action and wake after 30 s: one error, polling resumes. Not a shot: device behaviour.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#States`: "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change".
- `design-code.md#States`: "A form-level error is a banner."
- `design-code.md#Components/Banner`: "A block with the tone's fill and text, padding `--space-group`, `--radius`, icon at `--icon-size` and text side by side, no shadow. Error banners are `role="alert"`".
- `design-code.md#Components/Dialog`: "[A confirmation's] request error is a banner under the footer buttons, `--space-block` below them, scrolled into view when the dialog scrolls; no space is reserved. Form dialogs stay centred, their errors above the footer."
- `design-code.md#Accessibility`: "Inside a dialog, Escape first hides a visible tooltip ... With the tooltip hidden, Escape closes an idle dialog and returns focus to its opener. A pending request keeps the dialog open."
- `design-code.md#Accessibility`: "After a form request ends, in every form, focus returns to the control that had it when the request started ..., else to the submit button".
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies". "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)." "messages are in the imperative («Обновите список»)".
- `project-rules.md#Resolved conflicts` C10: "A message says what happened and how to fix it."
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- `refactoring-ui-patterns.md#Text wrapping and truncation`: "Don't truncate: body text, important information, search results, error messages."
- `accessibility.md#Live regions (4.1.3)`: "`src/ui/StatusMessage` renders error banners with `role="alert"`".
- `critique-rubric.md#9. Help users recognise, diagnose and recover from errors`: "a suggestion for what to do next; ... the user's input kept."

### Shot list

no screenshots: the change adds one error string to existing banners, with no markup, CSS or token change; Vitest covers the text and the unlocking, and the live check covers wrapping at 360 px.

## Tests

- Fake timers and a `fetch` mock that rejects with the signal's reason on `abort` (`api/client.test.ts`, `auth/startupTimeout.test.tsx` show the shape). A mock that ignores the signal never settles, so the limit is not seen and an `await` on it hangs until the test timeout.
- A stalled body is a stream that the mock errors on `abort`.
- Node gives a 204 a null `body`, unlike a browser, and the `Response` constructor refuses a body with status 204. So the 204 mock of R51-S6 overrides `body` of `new Response(null, {status: 204})` with a non-null empty stream; the test fails when only `!response.body` is checked.
- Vitest runs under `vmForks` with jsdom, and building a `Response` from an `ArrayBuffer` was checked only in plain node: R51-S6 reads the body of the rebuilt response there.
- Existing assertions that a forwarded signal breaks (`expect(init.signal).toBe(signal)` and the `signal` in `lastCall()` of `api/deleteImpact.test.ts`) become: aborting the caller's signal while the request is in flight aborts the signal given to `fetch`, with the same reason. In flight, because the listener is removed once the request ends.
- A spy on `json`, `text` or `cancel` of the mock's own `Response` sees nothing, because the caller gets a new one: a dropped or hanging body is a real stream, and a read is seen on `Response.prototype` (D14).
- Node hands on the error of an errored stream and Chromium does not, so the tests of R51-S2 and R51-S5 let `Response.prototype.json` reject with a `TypeError` for a body whose stream errored, as Chromium does.
- The titles of `web-auth` R9-S10 and R12-S4 stay as they are, because `openspec validate --strict` refuses a renamed scenario in a MODIFIED block. "Loading has no time limit" now means: none of the page's own; the request limit of web-client R51 ends it.

## Risks / Trade-offs

- [A save, join, set-password or email confirmation that the server completed after the limit: a retry can create a double or say the link is used] → accepted by decision 1; the text says to reload and check (D2, D3).
- [A reload, as the text asks, drops the typed text that the dialog keeps] → D3, engineer to look.
- [After a failed read or sign-in the text speaks of "Your change"] → D2, engineer to look.
- [A caller that does not read the body succeeds although the body stalled] → the server accepted the write (D6).
- [A test whose mock ignores the signal stays green and never sees the timeout] → the test rules above.
- [More existing tests than the four named may break] → the full Vitest run of `scripts/full-build`; a change that would weaken a scenario's check is BLOCKED (D9).
