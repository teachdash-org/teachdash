## ADDED Requirements

### Requirement: R9 Forgot-password page
`/forgot-password`, in the public frame (web-client R43), SHALL send the trimmed email to `POST /api/password-resets`. Every 202 SHALL show the same confirmation, with that address and nothing from the body. Any other outcome SHALL keep the form and value and say why. A signed-in person SHALL go to their cabinet. The address SHALL NOT appear in a URL or the console. In-app entry, Back and Forward included, SHALL focus the h1; first load or reload SHALL NOT.

#### Scenario: web-auth/R9-S1 The page shows the form
- **GIVEN** a visitor, with the UI in `en` and in `ru`
- **WHEN** `/forgot-password` is opened
- **THEN** the title "Reset your password" («Сброс пароля»), the line "Enter your account email to get a link for a new password." («Введите электронную почту учётной записи, чтобы получить ссылку для сброса пароля.»), an empty required field "Email" with `autocomplete="username"`, the button "Send link" («Отправить ссылку») and a "Sign in" link to `/login` are shown
- **AND** the Tab order is the language select, the field, the button, the link

#### Scenario: web-auth/R9-S2 An empty field sends nothing
- **GIVEN** the form with the field empty, and in a second run holding only spaces
- **WHEN** the form is submitted
- **THEN** the field is `aria-invalid="true"`, has focus and shows "Fill this in." («Заполните это поле.») as its description, and no request is sent
- **AND** typing in the field removes the message

#### Scenario: web-auth/R9-S3 A running request is not repeated
- **GIVEN** an email is entered and the request is held
- **WHEN** the form is submitted, then the button is pressed and Enter is pressed again
- **THEN** one request is sent, the field is disabled, and the button is disabled, has `aria-busy="true"` and reads "Sending…" («Отправка…»)

#### Scenario: web-auth/R9-S4 Spaces around the address are removed
- **GIVEN** "  Anna@Example.com  " is entered and the request answers 202
- **WHEN** the form is submitted
- **THEN** the body of the request holds the email "Anna@Example.com"
- **AND** the confirmation shows "Address: Anna@Example.com"

#### Scenario: web-auth/R9-S5 A 202 shows the confirmation
- **GIVEN** "anna@example.com" is entered and the request answers 202 with an empty body, in `en` and in `ru`
- **WHEN** the visitor submits
- **THEN** under the same title a neutral status reads "If this address has an account, a link is on its way." («Если для этого адреса есть учётная запись, ссылка уже отправляется.») and then "Address: anna@example.com" («Адрес: anna@example.com»), followed by the "Sign in" link to `/login`
- **AND** the form and the intro line are gone, and there is no button to send again or to change the address
- **AND** focus is on the title, and the status region was on the page before it got its text

#### Scenario: web-auth/R9-S6 Nothing from the response body is shown
- **GIVEN** in separate runs the request answers 202 with an empty body, with `{"link": "http://localhost:8081/set-password#token=xyz"}`, with `{"hint": "no account"}` and with a body that is not JSON
- **WHEN** the same address is submitted
- **THEN** the page's content is the same in every run: it holds nothing from the body and its only link is "Sign in"

#### Scenario: web-auth/R9-S7 A refused address is marked at the field
- **GIVEN** the request answers 400 `VALIDATION_FAILED` with the `email` error `INVALID_FORMAT`, and in other runs `TOO_LONG` and `REQUIRED`
- **WHEN** "anna" is submitted
- **THEN** one request is sent, the field keeps its value, is `aria-invalid="true"`, has focus and shows the translated message of the code under it, and no banner is shown
- **AND** typing in the field removes the message, and in another run a new submit removes it while the request runs
- **AND** in runs answered 400 `VALIDATION_FAILED` with no `errors` entry, and with an entry for another field only, a banner shows the translated message of `VALIDATION_FAILED` and the field is not marked

#### Scenario: web-auth/R9-S8 A failed request keeps the form
- **GIVEN** in separate runs the request answers 400 `MALFORMED_REQUEST`, 403 `CSRF_INVALID`, 429 `RATE_LIMITED` with `Retry-After: 120`, 500 `INTERNAL_ERROR`, a non-problem 502, a 200 with an HTML page and a network error, in `en` and in `ru`
- **WHEN** the form is submitted by its button, and in a further run by Enter in the field
- **THEN** an alert above the button shows the translated message of the code, or the generic message, and no confirmation is shown
- **AND** the 429 message reads "Too many requests. Try again in a few minutes." («Слишком много запросов. Попробуйте через несколько минут.»), with no time from the header
- **AND** the field keeps its value, both controls are enabled and focus is on the button, or on the field in the run submitted by Enter

#### Scenario: web-auth/R9-S9 A retry after an error
- **GIVEN** a submit failed with a 500 and its alert is shown
- **WHEN** the visitor submits again and the request answers 202
- **THEN** exactly one more request is sent, the alert is gone and the confirmation is shown

#### Scenario: web-auth/R9-S10 A request that does not answer stays busy
- **GIVEN** the request is held
- **WHEN** the form is submitted and more than 10 seconds pass
- **THEN** the button is still busy, no error is shown and the request is not cancelled or repeated

#### Scenario: web-auth/R9-S11 Focus on arrival
- **GIVEN** a visitor, in separate runs
- **WHEN** in the first run "Forgot password?" on `/login` is activated; in the second `/forgot-password` is opened by its URL, then "Sign in" is activated and the visitor goes Back; in the third the visitor comes by the link, goes Back and then Forward; in the fourth the visitor comes by the link and reloads
- **THEN** focus is on the title of `/forgot-password` after the link, after that Back and after that Forward
- **AND** on the first load by URL and after the reload the page moves focus nowhere

#### Scenario: web-auth/R9-S12 A signed-in person is sent to the cabinet
- **GIVEN** a signed-in admin, teacher or student
- **WHEN** `/forgot-password` is opened
- **THEN** `/admin`, `/teacher` or `/student` is shown, respectively, and no reset request is sent

#### Scenario: web-auth/R9-S13 The session check comes first
- **GIVEN** the current-user request is held, and in a second run it fails
- **WHEN** `/forgot-password` is opened
- **THEN** the loading text, and in the second run the startup error with "Try again" (R2-S7), is shown in the public frame with no form
- **AND** once it answers 401, after "Try again" in the second run, the form is shown, and no reset request was sent
- **AND** after that "Try again" focus is on the title

#### Scenario: web-auth/R9-S14 A reload or Back keeps nothing
- **GIVEN** a visitor came from `/login` to `/forgot-password` and sees the confirmation
- **WHEN** the page is reloaded, and in a second run the visitor goes Back
- **THEN** the reload shows the empty form, and Back shows `/login`: the confirmation added no history entry
- **AND** opening `/forgot-password` again shows the empty form

#### Scenario: web-auth/R9-S15 The address stays out of URLs and the console
- **GIVEN** "anna@example.com" is submitted, in one run answered 202 and in another 500
- **WHEN** the address bar, the request URLs and the console messages are read
- **THEN** none of them holds "anna" or "example.com", and the address is only in the request body

#### Scenario: web-auth/R9-S16 The page fits a phone
- **GIVEN** a 360 CSS pixel window, in `en` and in `ru`, and an address of 100 characters
- **WHEN** the page shows the form, the required message, the 429 alert and the confirmation
- **THEN** the document has no horizontal scrolling and no text is cut: the address wraps

### Requirement: R10 Login page points to the password reset
The login page SHALL show a "Forgot password?" link to `/forgot-password` after the submit button and before its help text, which SHALL name that link for getting a link by email, and the teacher or administrator for when the email does not arrive. The typed email SHALL NOT be carried to the new page.

#### Scenario: web-auth/R10-S1 The link and the help text
- **GIVEN** a visitor on `/login`, before any attempt, and in another run after a failed login, in `en` and in `ru`
- **WHEN** the page is read
- **THEN** after the submit button there is the link "Forgot password?" («Забыли пароль?») to `/forgot-password`, and after it the text "Use “Forgot password?” to get a link by email. If the email does not arrive, ask your teacher or administrator for a new link."
- **AND** in `ru` the text reads «Ссылку по почте можно получить через «Забыли пароль?». Если письмо не приходит, попросите у учителя или администратора новую ссылку.», with a non-breaking space after «у»

#### Scenario: web-auth/R10-S2 The link opens an empty form
- **GIVEN** a visitor typed "anna@example.com" on `/login`
- **WHEN** the visitor tabs from the submit button to "Forgot password?" and presses Enter
- **THEN** the link is the next tab stop after the button, and `/forgot-password` opens with an empty email field
- **AND** the address holds no query or fragment

#### Scenario: web-auth/R10-S3 The link and the text fit a phone
- **GIVEN** a 360 CSS pixel window, in `en` and in `ru`
- **WHEN** `/login` is shown
- **THEN** the link and the text are inside the window and the document has no horizontal scrolling

## MODIFIED Requirements

### Requirement: R1 Login page

The web client SHALL show a login page at `/login` with email and password fields. On
success it SHALL open the user's cabinet. On failure it SHALL show the translated
message for the problem code, or the generic message, and keep the entered email. The
page SHALL always show a short text telling users without a working password to use
"Forgot password?" (R10) and, if no email arrives, to ask their teacher or
administrator for a link.
A submit with an empty field SHALL mark it and send nothing.

#### Scenario: web-auth/R1-S1 Valid credentials open the cabinet
- **GIVEN** an active teacher with password "teacher-pass-1"
- **WHEN** the teacher logs in on `/login` with that email and password
- **THEN** the teacher's cabinet `/teacher` is shown

#### Scenario: web-auth/R1-S2 Wrong credentials show the translated message
- **GIVEN** the backend answers the login with code `INVALID_CREDENTIALS`
- **WHEN** the user submits the login form
- **THEN** the translated message for `INVALID_CREDENTIALS` is shown
- **AND** the email field keeps its value and the password field is empty

#### Scenario: web-auth/R1-S3 Deactivated account shows its own message
- **GIVEN** the backend answers the login with code `ACCOUNT_DEACTIVATED`
- **WHEN** the user submits the login form
- **THEN** the translated message for `ACCOUNT_DEACTIVATED` is shown

#### Scenario: web-auth/R1-S4 Form is not sent twice
- **GIVEN** a login request is in progress
- **WHEN** the user presses the same submit button again (found, while the request runs, by its busy label, `login.submitting`, web-client R29)
- **THEN** no second login request is sent
- **AND** that button is disabled and has `aria-busy="true"`

#### Scenario: web-auth/R1-S5 Page explains how to get a link
- **WHEN** the login page is rendered, before any login attempt
- **THEN** it shows the translated text that points to "Forgot password?" and tells the user to ask their teacher or administrator for a link if the email does not arrive

#### Scenario: web-auth/R1-S6 Network error or rejected CSRF check
- **GIVEN** the login request fails with a network error, the backend answers with code `CSRF_INVALID`, or it answers 200 with a body that is not a user (R2-S7)
- **WHEN** the user submits the login form
- **THEN** the generic message or the translated message for `CSRF_INVALID` is shown
- **AND** the form can be submitted again

#### Scenario: web-auth/R1-S7 An empty submit marks each empty field
- **GIVEN** `/login` in `en` and in `ru`, with both fields empty; in a second run only the password filled; in a third run only the email filled; in a fourth run both empty after a failed login whose banner is shown
- **WHEN** the user submits the form
- **THEN** each empty field is `aria-invalid="true"` and shows "Fill this in." (Russian «Заполните это поле.») under it as its description, the browser's own validation message is not shown, the required fields keep `required` and no login request is sent in these four runs
- **AND** in those four runs focus is on the topmost marked field, no summary or banner is added (the banner of the fourth run is gone) and the submit button stays enabled
- **AND** typing in a marked field removes that field's message only
- **AND** in a fifth run, with the email filled and a password of spaces only, the password counts as filled: no field is marked and one login request is sent with that password

#### Scenario: web-auth/R1-S8 A malformed email is sent as a failed login
- **GIVEN** the email "anna" (no "@") and a password are entered, and the backend answers the login with `INVALID_CREDENTIALS`
- **WHEN** the user submits the form
- **THEN** one login request is sent with the email "anna" and no field is marked by the client
- **AND** the translated message for `INVALID_CREDENTIALS` is shown, the email field keeps its value and the password field is empty

#### Scenario: web-auth/R1-S9 Too many login attempts
- **GIVEN** the backend answers the login with status 429, code `RATE_LIMITED` and a `Retry-After` header of 120 seconds, with the UI in `en` and in `ru`
- **WHEN** the user submits the login form
- **THEN** the banner reads "Too many requests. Try again in a few minutes." (Russian «Слишком много запросов. Попробуйте через несколько минут.») with no wait time from the header
- **AND** the email field keeps its value, the password field is empty and the form can be submitted again
