# An API request that never answers must not lock a dialog (issue #1177)

## Clarifications

Unattended run. The engineer's decisions are those of issue #1177 ("Decisions" and "Edge cases"); they stand.

1. 30 s for every `apiRequest`; 150 s for the two translate calls and region extraction, passed by the caller as an option of `apiRequest`.
2. Exempt: file uploads (XHR and the import upload), media downloads by the browser, `EventSource`.
3. The limit covers the response headers and body.
4. `ApiError` without status, message `errors.timeout` (en and ru exactly as in the issue). Never say that nothing was saved.
5. `AbortController` + `setTimeout`, abort with a `DOMException` named `TimeoutError`; no `AbortSignal.any`. The caller's own `signal` still cancels silently.
6. No automatic retry; a timeout runs neither the 401 nor the 403 handler.
7. A page's own fixed text for a failed request stays.
8. Edge cases: a late answer is ignored; a caller cancel before the limit gives no error; a timed-out save keeps the typed text; a phone that slept shows the error once on wake; polling pages keep polling.

Questions from research, each decided by the main agent on the engineer's delegation (2026-12-26). [L] marks an item under "Engineer must look".

- D1 (decided by the main agent on the engineer's delegation): no screenshots: the change adds one error string to existing banners, with no markup, CSS or token change.
- D2 [L] (decided by the main agent on the engineer's delegation): the one text of the issue for every timed-out request, reads and sign-in included. Known mismatch: after a failed read or sign-in the text speaks of "Your change" (`CoursesPage`, `AdminTeachersPage`, login). Alternative: a second key for reads.
- D3 [L] (decided by the main agent on the engineer's delegation): "Reload the page to check" stays as the issue wrote it, although a reload drops the typed text that the dialog keeps.
- D4 (decided by the main agent on the engineer's delegation): the pages' own fixed texts stay (issue, "Decisions").
- D5 (decided by the main agent on the engineer's delegation): U+00A0 after the one-letter words «а», «и», «и» of the Russian text; the words do not change.
- D6 [L] (decided by the main agent on the engineer's delegation): `apiRequest` reads a 2xx body under the limit and returns a new `Response`; when the read failed the new one has no body and its own readers reject, so `json()` rejects with `ApiError(errors.timeout)` (any other cause: the raw error, as today). A call that does not read the body, whose 2xx headers arrived and whose body hangs, counts as success after the limit. Rejected: throwing from `apiRequest` (loses the sign-in of a single-use link, `api/emailVerification.ts`), wrapping the readers (timer left running), returning parsed data (about 90 call sites). Corrected at the code gate review (F1): an errored stream as the body loses the error in Chromium.
- D7 [L] (decided by the main agent on the engineer's delegation): MODIFY `web-auth` R9 (S10) and R12 (S4) to agree with R51, and change their tests to the modified scenarios; a fresh `reviewer` checks that test diff in the code phase. Rejected: exempting the two calls (departs from the 30 s decision). Checked 2026-12-26: no delta of an open PR (#1301, 1302, 1304, 1305, 1306, 1308, 1309) touches `web-auth`.
- D8 [L] (decided by the main agent on the engineer's delegation): `web-content-items` R25-S31 stays untouched (PR #1302 modifies R25); R51 says that "no time limit of its own" means no limit beyond R51's.
- D9 [L] (decided by the main agent on the engineer's delegation): existing tests that change: `api/liveSessions.test.ts` (signal identity), `api/deleteImpact.test.ts` (same), `pages/ForgotPasswordPage.test.tsx` (R9-S10), `pages/VerifyEmailPage.test.tsx` (R12-S4). A run decision with a fresh `reviewer` of the test diff. A change that would weaken what a scenario checks is BLOCKED.
- D10 (decided by the main agent on the engineer's delegation): a problem body cut by the limit gives the timeout error without status and runs no 401/403 handler; the limit ends before the forbidden handler starts, so its own `me` read (10 s) is not counted. A shorter limit that a caller sets itself (10 s, 20 s) keeps its present effect and text.
- D11 (decided by the change-orchestrator on the engineer's delegation): the titles of `web-auth` R9-S10 and R12-S4 stay, because `openspec validate --strict` refuses a renamed scenario in a MODIFIED block; the added lines say what happens at 30 seconds. Rejected: REMOVED plus ADDED requirements with new IDs.
- D12 (decided by the change-orchestrator on the engineer's delegation; critic F2): `ApiError` gets a boolean `isTimeout` (default false), true only for the limit of R51. `VerifyEmailPage` keeps that flag in its outcome and builds the text at render, so it follows a language switch (`web-auth` R12-S15). Rejected: a client-made `code` (callers read "no code" as "not known whether done"), storing the translated string.
- D13 [L] (decided by the change-orchestrator on the engineer's delegation; critic F7): four surfaces that build their text from `code` stay as they are and say `errors.generic` after a timeout: `JoinPage` preview, `PracticeStart`, `PracticeQuestion`, `LessonPage` (line 1632). `SetPasswordPage` has its own 10 s limit there. Alternative: use `isTimeout` in the four pages too.
- D14 [L] (decided by the change-orchestrator on the engineer's delegation, 2026-12-26; extends D9): five more existing tests change, because the caller gets a new `Response` (D6) and their spies watch the mock's own one. No scenario text changes.
  - `pages/LessonPage.test.tsx`, `web-content-items` R16-S14 and R8-S40: only the helper that sees that the answer was read. `pages/pages.test.tsx`, `web-client` R12-S2 (the dropped body) and "A JSON 200 whose body hangs is unreachable after 10 seconds": only the mock, whose body stream now really drops or hangs.
  - `pages/pages.test.tsx`, "A 2xx response that is not JSON has its body discarded": no scenario; R12 only says that such an answer means unreachable, which holds. Its never-ending HTML body is now released by the check's own 10 s limit instead of at once. The test checks the warning at 10 s, none before, and that the body is released then. Rejected: cancelling a non-JSON 2xx body unread in `apiRequest`: a second rule in the shared client for an endless page of a captive portal only, and an unread body would no longer be "read under the limit" (R51).
- D15 [L] (decided by the change-orchestrator on the engineer's delegation, 2026-12-26; extends D9 and D14): the `backend` helpers of `pages/StudentLivePage.test.tsx`, `pages/translate.test.tsx` and `pages/LiveTeacherPage.test.tsx`, which record that the page has read an answer, watch the caller's read of the new `Response` (a mark in a header, a spy on `Response.prototype`) instead of wrapping `json` and `text` of the mock's own one. Helper only: no assertion, no test body and no scenario changes. The same holds for any other test helper of this kind that the full build finds; a break that needs more than its helper is a new question. CI on the merge with `main` found one more (2026-12-27): `backend` in `pages/LessonPageUnchecked.test.tsx`, new on `main` with #1302, which counts the answers that the page has not read yet.
- D16 [L] (decided by the change-orchestrator on the engineer's delegation, 2026-12-26; extends D9): `pages/ItemDialogs.test.tsx`, `web-content-structure` R14-S1, checks in all three runs that the signal of the count request is aborted once the dialog has closed. In the run "404 while held" that request has already ended, and by R51-S6 a later cancel no longer reaches an ended request. That run now expects the signal not aborted; the two runs with the count still in flight keep the check. That run also waits until the 404 body has been read before the delete ends, so that the request has ended there also when answers come late (`vite.late.config.ts`). The scenario says nothing about the signal, and every other assertion stays.

### Research

One angle, `frontend-researcher` 1 (the shared client, its callers, specs and tests). Conclusion: one `AbortController` and timer in `apiRequest`, a 2xx body read there and handed back as a new `Response`; this unlocks every waiting `apiRequest` caller. Two `web-auth` scenarios and several existing test assertions conflict with the limit (D7, D9).

## Why

`apiRequest` sets no time limit. When the server or the network takes a request and never answers, a dialog that waits for it (for example "End live lesson") keeps its controls disabled until the browser gives up.

## What Changes

- The shared client gives a request 30 s, and the two translate calls and region extraction 150 s, for headers and body; then it cancels it and does not repeat it. A caller that waits for the headers or reads the body gets a request error without a status; one that does not read a 2xx body gets a success. A shorter limit of a caller and the check after a 403 are not changed.
- A new text `errors.timeout` in `en` and `ru`, shown where the request error's own message is shown, and on verify-email. Pages with their own failure text keep it; four surfaces that build their text from the error code say `errors.generic` (D13).
- Verify-email and forgot-password stop loading at the limit (`web-auth` R12-S4, R9-S10).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: ADDED R51 Request time limit.
- `web-auth`: MODIFIED R9 and R12 (one scenario each).

## Out of scope

- Server-side timeouts; a progress indicator.
- A limit on file uploads, media loaded by the browser and live streams.
- Automatic retries, and protection against a double save by a second press.
- A separate text for reads (D2), and new texts for pages that have their own (D4).

## Impact

`frontend/src/api/client.ts`, `api/translate.ts`, `api/imports.ts` (`extractDraft`), `pages/VerifyEmailPage.tsx`, `i18n/en.json` and `ru.json`, three stale comments, and Vitest tests. No new dependency, no backend change, no new file expected in `src`.
