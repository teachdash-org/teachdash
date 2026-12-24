## ADDED Requirements

### Requirement: R13 Set-password link check

With a token, `/set-password` SHALL, after the current-user check, send it to `POST /api/password-links/check` in the body only, showing "Loading…". A 204 shows the form; 410 or 400 shows the `LINK_INVALID` message instead; another failure, or no answer in 10 seconds, shows a retryable error. A changed fragment SHALL be removed from the address bar and, with another or no token, start the page anew; a running submit holds that until it fails.

#### Scenario: web-auth/R13-S1 A usable link is checked and shows the form
- **GIVEN** the link check answers 204, for a visitor and, in a second run, for a signed-in admin
- **WHEN** `/set-password#token=abc` is opened
- **THEN** exactly one `POST /api/password-links/check` is sent, with the token "abc" in its request body, no request URL holds the token, and the address bar shows `/set-password` without the fragment
- **AND** the form is shown and focus is not moved by the app
- **AND** in a run with the page rendered in React strict mode, every check request carries "abc" in its body only, all but one of them are cancelled, and the form is shown

#### Scenario: web-auth/R13-S2 The page shows loading until both checks answer
- **GIVEN** the current-user request is held, and the link check is held too
- **WHEN** `/set-password#token=abc` is opened
- **THEN** the title and "Loading…" are shown and no link check is sent
- **AND** when the current-user request answers 401, exactly one link check is sent, and the title and "Loading…" stay, with no password field and no submit button, until it answers

#### Scenario: web-auth/R13-S3 A dead link shows one message instead of the form
- **GIVEN** the link check answers 410 `LINK_INVALID` (also its answer for the link of a deactivated account, accounts R29), and in a second run 400 `VALIDATION_FAILED` (a token of 65 characters), in `en` and in `ru`
- **WHEN** the page shows the result, for a visitor and for a signed-in person
- **THEN** the title and a danger alert reading "This link is not valid or has expired. Please ask for a new one." (Russian «Эта ссылка недействительна или устарела. Запросите новую.») are shown
- **AND** there is no password field, no submit button, no "Try again" and no link under the message, and focus is not moved by the app

#### Scenario: web-auth/R13-S4 A failed link check can be retried
- **GIVEN** the link check fails with a network error, in other runs with 429 `RATE_LIMITED`, with 500 `INTERNAL_ERROR`, and with no answer in 10 seconds
- **WHEN** the page shows the result
- **THEN** each run shows the title, a danger alert with the translated message (generic, `RATE_LIMITED`, `INTERNAL_ERROR`, generic) and a secondary "Try again", with no form
- **AND** pressing "Try again" moves focus to the title, shows "Loading…" and sends one new check with the same token; on a 204 the form is shown, on a new failure the error, with focus still on the title
- **AND** an answer of the given-up check that arrives later changes nothing
- **AND** in the run with no answer, "Loading…" stays until just before 10 seconds; at 10 seconds the check request is cancelled and the error is shown

#### Scenario: web-auth/R13-S5 A language switch does not check again
- **GIVEN** the link check answered 204 and both password fields are filled, in `en`
- **WHEN** the UI language is switched to `ru`
- **THEN** no new link check is sent, the fields keep their values and the form reads in Russian
- **AND** in a run where the check failed with 429, the message is shown in Russian and no new check is sent

#### Scenario: web-auth/R13-S6 A successful submit does not check again
- **GIVEN** a visitor on `/set-password#token=abc` with the form shown, where a second link check would answer 410
- **WHEN** a valid password is entered twice, submitted and accepted
- **THEN** the cabinet of the link's account opens, exactly one link check was sent in all, and the dead-link message is never shown

#### Scenario: web-auth/R13-S7 A new link in the same tab drops the old one
- **GIVEN** `/set-password` opened with `#token=abc` shows the dead-link message, and in other runs a partly filled form, a form with a password hint, a form with the `LINK_CONFLICT` message, the failed-check error, or "Loading…" of a held current-user check; in a further run the page was opened without a token
- **WHEN** the fragment changes to `#token=def`
- **THEN** the fragment leaves the address bar, nothing of the old link is left (no message, alert, "Try again" or typed value) and focus is on the title
- **AND** exactly one check carries "def", in its request body only, after the current-user check has ended, and the page shows what it answers, an empty form on 204

#### Scenario: web-auth/R13-S8 The same token again keeps the page
- **GIVEN** `/set-password#token=abc` shows a partly filled form, and in other runs the dead-link message or the failed-check error
- **WHEN** the fragment changes to `#token=abc` again
- **THEN** the fragment leaves the address bar, no request is sent and the page stays as it is, typed values kept

#### Scenario: web-auth/R13-S9 A new fragment without a token
- **GIVEN** `/set-password#token=abc` shows a partly filled form
- **WHEN** the fragment changes to `#token=`, and in a second run to `#x`
- **THEN** the incomplete-link message is shown with no form, no request is sent, the fragment leaves the address bar and focus is on the title

#### Scenario: web-auth/R13-S10 A pending check of the old link is dropped
- **GIVEN** the check of "abc" is held
- **WHEN** the fragment changes to `#token=def`, and the old check later answers 204, in a second run 410
- **THEN** the old request is cancelled, one check is sent with "def", and the late answer changes nothing

#### Scenario: web-auth/R13-S11 A new link is dropped when the running submit works
- **GIVEN** the form of `/set-password#token=abc` is filled, submitted and the submit is held
- **WHEN** the fragment changes to `#token=def`
- **THEN** the fragment leaves the address bar at once, no check of "def" is sent and the page stays as it is, with the busy button
- **AND** when the submit then succeeds, the cabinet of the "abc" account opens and "def" is never checked

#### Scenario: web-auth/R13-S12 A new link is checked when the running submit fails
- **GIVEN** the submit of `/set-password#token=abc` is held and the fragment changes to `#token=def`
- **WHEN** the submit answers 410 `LINK_INVALID`, in other runs 409 `LINK_CONFLICT` or 500
- **THEN** one check is sent with "def", the page shows what it answers, with an empty form on 204, focus is on the title and the failure of the old submit is not shown
- **AND** in a run where the fragment changes to "def" and then to "ghi" before the answer, only "ghi" is checked
- **AND** in a run where the last change returns to "abc", no new check is sent and the failure is shown on the kept form as without a change

### Requirement: R14 A link that dies before the submit

When a link passed the check (R13) and the submit is then refused with 410 `LINK_INVALID` or 409 `LINK_CONFLICT`, the set-password page SHALL keep the form with its entered values, show the translated message of the code and let the form be submitted again.

#### Scenario: web-auth/R14-S1 A dead link at submit keeps the form
- **GIVEN** the link check answered 204 and the submit answers 410 `LINK_INVALID`, in `en` and in `ru`
- **WHEN** a valid password is entered twice and submitted
- **THEN** the translated message of `LINK_INVALID` is shown in an alert on the form, both fields keep their values, and the fields and the submit button are enabled
- **AND** no new link check is sent, and a second submit sends a new request

#### Scenario: web-auth/R14-S2 A conflict at submit keeps the form
- **GIVEN** the link check answered 204 and the submit answers 409 `LINK_CONFLICT`
- **WHEN** a valid password is entered twice and submitted
- **THEN** the translated message of `LINK_CONFLICT` is shown in an alert on the form, both fields keep their values and no new link check is sent
- **AND** a second submit sends a new request

## MODIFIED Requirements

### Requirement: R5 Set-password page

The web client SHALL show a set-password page at `/set-password` that reads the URL
fragment's `token` and removes the fragment from the address bar. With a token, the form
SHALL wait for the current-user check (R2), with a retry on failure, and the link check
(R13). It SHALL ask for the password twice and check that both are filled and match, have
at least 8 characters and at most 72 bytes before sending. On success it SHALL open the
link account's cabinet, replacing any session.

#### Scenario: web-auth/R5-S1 Valid link sets the password and opens the cabinet
- **GIVEN** an admin created a teacher and got a set-password link
- **WHEN** the link is opened and the password "teacher-pass-1" is entered twice and submitted
- **THEN** `/teacher` is shown
- **AND** the teacher can later log in with "teacher-pass-1"

#### Scenario: web-auth/R5-S2 Token is removed from the address bar
- **GIVEN** the link check (R13) answers 204
- **WHEN** `/set-password#token=abc` is opened, with the page rendered in React strict mode
- **THEN** the address bar shows `/set-password` without the fragment
- **AND** the form is shown, and submitting it sends the token "abc"

#### Scenario: web-auth/R5-S3 Passwords that differ are not sent
- **WHEN** the two password fields differ and the form is submitted
- **THEN** a translated "passwords do not match" message is shown and no request is sent

#### Scenario: web-auth/R5-S4 A short password is not sent
- **WHEN** a 7-character password is entered twice and submitted
- **THEN** a translated "at least 8 characters" message is shown and no request is sent

#### Scenario: web-auth/R5-S5 A used, expired or replaced link shows a clear message
- **GIVEN** the link check answered 204 and the backend answers the submit with status 410 and code `LINK_INVALID`
- **WHEN** the form is submitted
- **THEN** the translated message for `LINK_INVALID` is shown, saying to ask for a new link

#### Scenario: web-auth/R5-S6 A link without a token
- **WHEN** `/set-password` is opened without a token in the fragment
- **THEN** a translated message says the link is incomplete, and no form is shown
- **AND** no link check is sent

#### Scenario: web-auth/R5-S7 Link for a deactivated account
- **GIVEN** the link check answered 204 and the backend answers the submit with code `ACCOUNT_DEACTIVATED`
- **WHEN** the form is submitted
- **THEN** the translated message for `ACCOUNT_DEACTIVATED` is shown

#### Scenario: web-auth/R5-S8 A password over 72 bytes is not sent
- **WHEN** a password of 40 Cyrillic letters (80 bytes) is entered twice and submitted
- **THEN** a translated "password is too long" message is shown and no request is sent

#### Scenario: web-auth/R5-S9 A link used at the same moment elsewhere
- **GIVEN** the link check answered 204 and the backend answers the submit with status 409 and code `LINK_CONFLICT`
- **WHEN** the form is submitted
- **THEN** the translated message for `LINK_CONFLICT` is shown and the form can be submitted again

#### Scenario: web-auth/R5-S10 A logged-in admin uses a teacher's link
- **GIVEN** an admin is logged in and holds a new teacher's set-password link
- **WHEN** the admin opens the link and sets a valid password
- **THEN** `/teacher` is shown with the teacher's name in the header
- **AND** the admin's session has ended

#### Scenario: web-auth/R5-S11 The form waits for the current-user check
- **GIVEN** the current-user request is held
- **WHEN** `/set-password#token=abc` is opened, and in a second run `/set-password` without a token
- **THEN** in the first run the page title and "Loading…" are shown, with no password field and no submit button, and the address bar has no fragment
- **AND** when the request answers 401, or with a signed-in admin, and the link check answers 204, the form is shown, focus is not moved by the app, and submitting it sends the token "abc"
- **AND** in the second run the incomplete-link message is shown at once

#### Scenario: web-auth/R5-S12 The current-user check fails on the set-password page
- **GIVEN** the current-user request fails with a network error, with a 500, or gets no answer in 10 seconds
- **WHEN** `/set-password#token=abc` is opened
- **THEN** the page title and the startup error with a "Try again" button (R2-S7) are shown, with no form, and no link check is sent
- **AND** after the backend recovers, the link check answering 204, pressing "Try again" moves focus to the page title and then shows the form, which still sends the token "abc"

#### Scenario: web-auth/R5-S13 An empty submit marks both fields
- **GIVEN** `/set-password#token=abc` with the form shown and both fields empty, in `en` and in `ru`
- **WHEN** the form is submitted
- **THEN** each field is `aria-invalid="true"` and shows "Fill this in." (Russian «Заполните это поле.») under it as its description, the browser's own validation message is not shown and no request is sent
- **AND** focus is on the "New password" field, no length or mismatch hint and no banner is shown, and the submit button stays enabled
- **AND** typing in a marked field removes that field's message

#### Scenario: web-auth/R5-S14 The empty check comes before the password rules
- **GIVEN** the form is shown, and in separate runs: a valid new password with an empty repeat field; the new password "abc" with an empty repeat field; an empty new password with a filled repeat field
- **WHEN** the form is submitted
- **THEN** no request is sent and focus is on the first field from the top that has a message
- **AND** in the first run only the repeat field is marked, with the required message and not the mismatch hint
- **AND** in the second run the new password field shows the "at least 8 characters" hint and has focus, and the repeat field shows the required message
- **AND** in the third run the new password field shows the required message and has focus, and the repeat field keeps its mismatch hint (web-client R14); a field never shows the required message together with a hint
