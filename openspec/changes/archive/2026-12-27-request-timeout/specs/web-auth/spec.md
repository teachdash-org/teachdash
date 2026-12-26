# Spec Delta

## MODIFIED Requirements

### Requirement: R12 Email verification page

`/verify-email`, open to all in the public frame (web-client R43), SHALL take the URL fragment's token, remove the fragment and, after the session check, send it once to `POST /api/email-verifications`, in the body only, also for a signed-in person. Any 201 SHALL replace the session and open `/student` (R7 status if named). Another outcome SHALL show a message with a sign-in or cabinet link, or a retry. A changed fragment starts anew; a sent request holds it until it fails.

#### Scenario: web-auth/R12-S1 A visitor confirms and lands in the student cabinet
- **GIVEN** a visitor, and the verification answering 201 `{id: 7, teacherName: "Мария"}`, in `en` and in a second run in `ru`
- **WHEN** `/verify-email#token=abc` is opened
- **THEN** the current user is loaded and `/student` is shown for the new student, with focus on its title
- **AND** the neutral status "You joined Мария." («Вы присоединились к учителю: Мария.») is shown once, and it is gone after a reload

#### Scenario: web-auth/R12-S2 The token is sent once and only in the body
- **GIVEN** the page is rendered in React strict mode and the verification request is held
- **WHEN** `/verify-email#token=abc` is opened
- **THEN** exactly one `POST /api/email-verifications` is sent, with `{token: "abc"}` as its body, and it is not cancelled
- **AND** the address bar shows `/verify-email` without the fragment, and no request URL and no console message holds "abc"
- **AND** when it answers 201, `/student` is shown

#### Scenario: web-auth/R12-S3 The request waits for the session check
- **GIVEN** the first `/api/me` request is held
- **WHEN** `/verify-email#token=abc` is opened
- **THEN** the title and "Loading…" are shown, the fragment is already removed and no verification request is sent
- **AND** when the session check answers 401, exactly one verification request is sent

#### Scenario: web-auth/R12-S4 Loading has no time limit
- **GIVEN** the verification request is held
- **WHEN** `/verify-email#token=abc` is opened and more than 10 seconds pass
- **THEN** only the title and "Loading…" are shown under the band, focus was not moved by the app and the request is not cancelled
- **AND** at 30 seconds (web-client R51) the request is cancelled and not repeated, focus is on the title, and a danger alert with the `errors.timeout` text and a secondary "Try again" are shown

#### Scenario: web-auth/R12-S5 A link without a token
- **GIVEN** a visitor, and in a second run a signed-in teacher
- **WHEN** `/verify-email`, `/verify-email#token=` or `/verify-email#x` is opened
- **THEN** a danger alert reads "This link is incomplete. Open the link from the email again." («Ссылка неполная. Откройте ссылку из письма ещё раз.») and no verification request is sent
- **AND** the visitor gets a "Sign in" link to `/login`, the teacher a "Go to your cabinet" link to `/teacher`

#### Scenario: web-auth/R12-S6 A signed-in person is switched to the new account
- **GIVEN** a signed-in teacher, and in a second run a signed-in student, and the verification answering 201 `{id, teacherName}`
- **WHEN** `/verify-email#token=abc` is opened
- **THEN** one request is sent without any press, and `/student` of the new account is shown with its "You joined" status
- **AND** the previous person's cabinet is not shown in between

#### Scenario: web-auth/R12-S7 A 201 without a usable teacherName
- **GIVEN** the verification answers 201 with `teacherName` absent, empty or not a string, and in further runs a 201 whose body is not JSON or whose connection drops before the body ends
- **WHEN** `/verify-email#token=abc` is opened
- **THEN** `/student` of the new account replaces `/verify-email` in history, with focus on its title
- **AND** no "You joined" status and no error are shown, and no second request is sent

#### Scenario: web-auth/R12-S8 The session load fails after a 201
- **GIVEN** the verification answers 201 and the following `/api/me` fails
- **WHEN** `/verify-email#token=abc` is opened
- **THEN** the title has focus and the startup error with "Try again" is shown
- **AND** while the retry runs the error stays and its button is busy
- **AND** after the backend recovers, "Try again" opens `/student` with the "You joined" status, and one verification request was sent in all
- **AND** in a run where the retry finds no session (401), `/login` is opened

#### Scenario: web-auth/R12-S9 A dead link
- **GIVEN** the verification answers 410 `LINK_INVALID`, and in a second run 400 `VALIDATION_FAILED`, in `en` and in `ru`
- **WHEN** the result is shown
- **THEN** focus is on the title and a danger alert reads "This link is not valid or has expired. Ask your teacher for a new join link. If you already used this link, sign in." («Эта ссылка недействительна или устарела. Попросите у учителя новую ссылку для присоединения. Если вы уже переходили по этой ссылке, войдите.», with a non-breaking space after «у»)
- **AND** a "Sign in" link to `/login` follows, with no "Try again"
- **AND** for a signed-in student the alert has no "If you already used this link, sign in." sentence (no «Если вы уже переходили по этой ссылке, войдите.»), the link is "Go to your cabinet" and they stay signed in

#### Scenario: web-auth/R12-S10 The email got an account meanwhile
- **GIVEN** the verification answers 409 `EMAIL_TAKEN`, for a visitor and for a signed-in teacher
- **WHEN** the result is shown
- **THEN** focus is on the title and a danger alert shows `errors.EMAIL_TAKEN` ("An account with this email already exists.")
- **AND** the visitor gets a "Sign in" link, the teacher a "Go to your cabinet" link, with no "Try again"

#### Scenario: web-auth/R12-S11 A failure can be retried
- **GIVEN** the verification answers 429 `RATE_LIMITED`, in other runs 500 `INTERNAL_ERROR`, and in another fails with a network error
- **WHEN** the result is shown
- **THEN** focus is on the title, and a danger alert with the translated message (`errors.RATE_LIMITED`, `errors.INTERNAL_ERROR`, `errors.generic`) and a secondary "Try again" are shown
- **AND** "Try again" moves focus to the title, shows "Loading…" and sends one new request with the same token, whose outcome is shown as a first one

#### Scenario: web-auth/R12-S12 A retry after a lost answer
- **GIVEN** the first verification request fails with a network error and the second answers 410
- **WHEN** the visitor presses "Try again"
- **THEN** the message of R12-S9, with its "sign in" sentence and "Sign in" link, is shown

#### Scenario: web-auth/R12-S13 A new link on the open page
- **GIVEN** `/verify-email` shows the 410 message of the token "abc", and in other runs the `EMAIL_TAKEN` message, the retryable error or the incomplete-link message
- **WHEN** the fragment changes to `#token=def`
- **THEN** the fragment leaves the address bar, nothing of the old result is left, exactly one request carries "def" and focus is on the title, also while it loads
- **AND** in a run where the fragment holds "abc" again, no request is sent and the page stays
- **AND** in a run where it changes to `#token=`, the incomplete-link message is shown with no request

#### Scenario: web-auth/R12-S14 A new link while a request runs
- **GIVEN** the request of "abc" is held
- **WHEN** the fragment changes to `#token=def`
- **THEN** the fragment leaves the address bar, "def" is not sent and the page stays loading
- **AND** when the request then fails with 410, 409 or 500, one request carries "def", its outcome is shown and the old failure is not
- **AND** when it answers 201, `/student` of the "abc" account is shown and "def" is never sent, also after a failed session load and its "Try again"

#### Scenario: web-auth/R12-S15 A language switch sends nothing
- **GIVEN** `/verify-email` shows the 429 error, in other runs the 410 message and "Loading…", in `en`
- **WHEN** the UI language is switched to `ru`
- **THEN** no verification request is sent and the title and the message read in Russian

#### Scenario: web-auth/R12-S16 The session check fails first
- **GIVEN** the first `/api/me` request fails with a network error or a 500
- **WHEN** `/verify-email#token=abc` is opened
- **THEN** the title and the startup error with "Try again" are shown and no verification request is sent
- **AND** while the retry runs the error stays and its button is busy
- **AND** after the backend recovers, "Try again" sends exactly one verification request with "abc", and focus is on the title

#### Scenario: web-auth/R12-S17 The page fits a phone
- **GIVEN** a 360 CSS pixel window, in `en` and in `ru`
- **WHEN** the page shows the incomplete-link message, the 410 message, the 409 message and the retryable error
- **THEN** the document has no horizontal scrolling and no text is cut

#### Scenario: web-auth/R12-S18 Leaving the page does not drop the session
- **GIVEN** the verification request of a visitor is held
- **WHEN** the visitor goes to `/login` in the same tab and the request then answers 201
- **THEN** the request was not cancelled and the new student is signed in
- **AND** a later visit to `/` opens `/student`

#### Scenario: web-auth/R12-S19 Late answers of the replaced session change nothing
- **GIVEN** a signed-in teacher whose request is held, and in a second run whose Log out request is held, and who then opens `/verify-email#token=abc` in the same tab, where the verification answers 201 and `/student` is shown
- **WHEN** the held request answers 401, in the second run the held Log out answers 204
- **THEN** the new student stays signed in on `/student`: no login page, no "your session has ended" message and no "Could not log out" banner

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
- **AND** at 30 seconds (web-client R51) the request is cancelled and not repeated, and an alert above the button shows the `errors.timeout` text
- **AND** the field keeps its value, both controls are enabled and focus is on the button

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
