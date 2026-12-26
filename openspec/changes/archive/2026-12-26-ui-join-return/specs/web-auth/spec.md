## ADDED Requirements

### Requirement: R15 Return to the join page after a login

A click or keyboard activation, with no modifier key, of the "Sign in" link in the `EMAIL_TAKEN` banner (R7-S9) or in "Already have an account?" (R7-S14) SHALL make a successful login on the login page it opens go to `/join` with that link's token, for every role, instead of any R6 page. No other link SHALL. That arrival SHALL focus the page title. The token SHALL NOT be in the `/login` URL or any request URL.

#### Scenario: web-auth/R15-S1 A student returns from the email-taken banner
- **GIVEN** a visitor on `/join#token=abc` for the teacher "Мария" sees the banner of R7-S9
- **WHEN** they follow its "Sign in" link and log in as the student "Anna"
- **THEN** the login page's address is `/login` with no query and no fragment, and after the login the address is `/join#token=abc` with the view of R8-S1 ("You are signed in as Anna." and "Join Мария")
- **AND** no join request follows the login until "Join Мария" is pressed; the press sends one with only the token and opens `/student` with the status "You joined Мария."
- **AND** no request URL holds "abc", and `sessionStorage` has no `returnTo` after the return

#### Scenario: web-auth/R15-S2 The "Already have an account?" link by keyboard
- **GIVEN** a visitor on `/join#token=abc` with the form shown
- **WHEN** they activate the "Sign in" link of "Already have an account?" from the keyboard and log in as a student
- **THEN** `/join#token=abc` is shown with the view of R8-S1
- **AND** the `/login` entry is replaced: one Back stays on `/join#token=abc`

#### Scenario: web-auth/R15-S3 A failed login keeps the return
- **GIVEN** `/login` opened from a link of R15
- **WHEN** a login is answered `INVALID_CREDENTIALS` and the next one succeeds
- **THEN** `/join#token=abc` is shown

#### Scenario: web-auth/R15-S4 A reload or Back to the login page keeps the return
- **GIVEN** `/login` opened from a link of R15
- **WHEN** the page is reloaded and the person logs in, and in a second run they go Back to `/join`, Forward to `/login` and log in
- **THEN** `/join#token=abc` is shown in both runs

#### Scenario: web-auth/R15-S5 The return wins over the page that sent a 401
- **GIVEN** a student's session ended on `/profile`, so `/login` shows the "your session has ended" message, and the person then reaches `/join#token=abc` without a reload
- **WHEN** they follow a link of R15 and log in
- **THEN** `/join#token=abc` is shown, not `/profile`

#### Scenario: web-auth/R15-S6 A teacher or admin returns too
- **GIVEN** `/login` opened from a link of R15
- **WHEN** a teacher logs in, and in a second run an admin
- **THEN** `/join#token=abc` shows the teacher or admin message with the "Go to your cabinet" link (R8-S6), with focus on the page title, and no join request and no further preview request are sent

#### Scenario: web-auth/R15-S7 Arriving focuses the page title once
- **GIVEN** `/login` opened from a link of R15, with the preview request held from the login on
- **WHEN** a student logs in
- **THEN** focus is on the h1 of `/join` while "Loading…" is shown
- **AND** when the person moves focus to another control and the preview then answers 200, focus stays on that control

#### Scenario: web-auth/R15-S8 A later reload of the join page does not move focus
- **GIVEN** a student has returned to `/join#token=abc`
- **WHEN** the page is reloaded
- **THEN** the preview is asked again and the app does not move focus to the page title

#### Scenario: web-auth/R15-S9 A modified click stores nothing
- **GIVEN** a visitor on `/join#token=abc` with the form shown
- **WHEN** the "Sign in" link of "Already have an account?" is clicked with Ctrl, Cmd, Shift or Alt held, or with the middle button, one run each
- **THEN** `sessionStorage` has no `returnTo`, and the link's default action is not replaced by the app

#### Scenario: web-auth/R15-S10 Other sign-in links do not return
- **GIVEN** the "Sign in" link of the incomplete-link message (R7-S3), of the invalid-link banner (R7-S10) and of the refusal of R11-S11, one run each
- **WHEN** it is followed and a student logs in
- **THEN** `/student` is shown, and nothing was stored under `returnTo`

### Requirement: R16 Allowed return target and clean-up

The R15 return SHALL be kept only in `sessionStorage`, as `returnTo`: `{path: "/join", token}`. It SHALL be followed only for the allowed path `/join` and a non-empty string token. It SHALL be removed when a login reads it, on a Log out that ends the session, on a set-password or email-verification sign-in, and on a `/login` history entry that no R15 link made. A bad value or a storage failure SHALL leave the login as without it. The token SHALL NOT be logged.

#### Scenario: web-auth/R16-S1 What a link stores
- **GIVEN** a visitor on `/join#token=abc`
- **WHEN** they follow a link of R15
- **THEN** `sessionStorage` holds under `returnTo` exactly `{"path":"/join","token":"abc"}`, and `localStorage` holds no token

#### Scenario: web-auth/R16-S2 A value that is not allowed is dropped
- **GIVEN** `/login` opened from a link of R15, and the stored value then replaced, one run each, by the path `/profile`, `//evil.example` or `https://evil.example` with the token "abc", by text that is not JSON, by `null`, and by the path `/join` with no token, an empty token or a number as the token
- **WHEN** a student logs in
- **THEN** `/student` is shown as without a stored value, with no error, and `returnTo` is removed

#### Scenario: web-auth/R16-S3 A login page opened another way drops the value
- **GIVEN** `returnTo` holds an allowed value
- **WHEN** `/login` is reached by a typed URL, by "Forgot password?" and its "Sign in" link, by a session end and by a guard redirect, one run each, and a student logs in
- **THEN** `returnTo` is removed as soon as the login page shows, and the login opens `/student`, or the sending page of R6

#### Scenario: web-auth/R16-S4 Log out removes the value
- **GIVEN** a signed-in student, no page rendered that could open `/login`, and `returnTo` holding an allowed value
- **WHEN** "Log out" is chosen and answered 204, and in a second run 401
- **THEN** `returnTo` is removed
- **AND** in runs answered 500 or failing with a network error it is kept

#### Scenario: web-auth/R16-S5 Other sign-ins remove the value and keep their destination
- **GIVEN** `returnTo` holds an allowed value
- **WHEN** a set-password link signs a teacher in, and in a second run an email verification signs a student in
- **THEN** `/teacher` and `/student` are shown, respectively, and `returnTo` is removed

#### Scenario: web-auth/R16-S6 Storage that throws changes nothing else
- **GIVEN** `sessionStorage` that throws on read, in a second run on write and in a third on remove from the moment the link has stored the value
- **WHEN** a visitor follows a link of R15 and logs in as a student
- **THEN** the link opens `/login`, the login opens `/student` and no error is shown
- **AND** Log out in such a run opens the login page as usual

#### Scenario: web-auth/R16-S7 The token is not written to the console
- **GIVEN** a full return flow, and a run where storage throws
- **WHEN** the console output of each is read
- **THEN** no message holds "abc"

## MODIFIED Requirements

### Requirement: R1 Login page

The web client SHALL show a login page at `/login` with email and password fields. On
success it SHALL open the user's cabinet, except as R6 and R15 say. On failure it
SHALL show the translated message for the problem code, or the generic message, and keep the entered email. The
page SHALL always tell users with no working password to use "Forgot password?" (R10),
and, if no email arrives, to ask for a link (S5).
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

### Requirement: R6 Session ended during use

When any API request made by a logged-in page gets 401, the web client SHALL show the
login page with a translated "your session has ended" message. A late 401, profile or
role-check answer of a replaced session SHALL NOT change who is logged in; nor a Log out
answer after a newer sign-in (no banner). After a new login without a reload, R15 aside,
it SHALL return to the sending page if the role has it or it is the profile page
(web-profile R4); else, and after a reload, to their own cabinet.

#### Scenario: web-auth/R6-S1 Session end sends the user to login
- **GIVEN** a teacher on `/teacher`
- **WHEN** an API request made through the web client's API client gets 401 (in this change, a test request; the cabinets send none yet)
- **THEN** the login page is shown with the translated "your session has ended" message

#### Scenario: web-auth/R6-S2 After logging in again the user returns to the page
- **GIVEN** the session of a teacher on `/teacher` ended and the login page is shown
- **WHEN** the teacher logs in again
- **THEN** `/teacher` is shown

#### Scenario: web-auth/R6-S3 A page of another role is not restored
- **GIVEN** the session ended on `/teacher` and the login page is shown
- **WHEN** a student logs in on that page
- **THEN** `/student` is shown

#### Scenario: web-auth/R6-S4 After a reload the return is not kept
- **GIVEN** the session ended on `/teacher` and the login page is shown
- **WHEN** the page is reloaded and the teacher logs in
- **THEN** `/teacher` is shown and no "your session has ended" message is left on the login page after the reload

#### Scenario: web-auth/R6-S5 A late 401 of an old session is ignored
- **GIVEN** a request of a signed-in teacher is held, the teacher logs out, and another person signs in
- **WHEN** the held request answers 401, with the new session started by a login, by a set-password link or by an email verification (R12), one run each, and also when it answers after the logout and before the next login
- **THEN** the new person stays on their page, or the login page stays as the logout left it, with no "your session has ended" message

#### Scenario: web-auth/R6-S6 The remembered page is the one that sent the request
- **GIVEN** a teacher's request sent on `/teacher/students` is held and the teacher moves to `/profile`
- **WHEN** the request answers 401 and the teacher logs in again
- **THEN** `/teacher/students` is shown
- **AND** when only the query string of the sending page changed while the request ran (another `?item` or `?page`), the teacher returns to that page with the latest query string

#### Scenario: web-auth/R6-S7 The check after a 403 finds no session
- **GIVEN** a teacher on `/teacher/students` whose action is answered with 403 `FORBIDDEN`
- **WHEN** the check of who is logged in answers 401
- **THEN** the login page is shown with the "your session has ended" message, and logging in again returns to `/teacher/students`

#### Scenario: web-auth/R6-S8 A late profile answer does not bring back the previous user
- **GIVEN** a teacher's profile save is held, the teacher logs out and another person signs in
- **WHEN** the held save answers 200 with the first teacher
- **THEN** the Profile menu head still shows the new person's name, and their cabinet is not left

#### Scenario: web-auth/R6-S9 A late 401 is ignored after signing in again without a Log out
- **GIVEN** two requests of a signed-in teacher are held
- **WHEN** the first answers 401, a person signs in (by a login, a set-password link or an email verification (R12), one run each), and only then the second answers 401
- **THEN** the new person stays on their page, with no "your session has ended" message
- **AND** the same holds when, with one request held, a password is set with another account's link while the teacher is still signed in

#### Scenario: web-auth/R6-S10 A late role-check answer does not sign anyone back in
- **GIVEN** a teacher's action is answered with 403 `FORBIDDEN` and the check of who is logged in is held
- **WHEN** the teacher logs out, in a second run another request gets 401, and in a third run another person then signs in, and only then the check answers with a teacher or an admin
- **THEN** the login page stays with nobody signed in, and in the third run the new person stays on their page
- **AND** a 403 `FORBIDDEN` that answers a request of the old session after the new sign-in sends no current-user request

#### Scenario: web-auth/R6-S11 A late Log out answer does not end a newer sign-in
- **GIVEN** a teacher's Log out request is held, another request gets 401, and a person signs in in the same tab (by a login, a set-password link or an email verification (R12), one run each)
- **WHEN** the held Log out request answers 204, and in separate runs 401, 500 or with a network error
- **THEN** the new person stays signed in on their page: no login page, no "Could not log out" banner and no "your session has ended" message

#### Scenario: web-auth/R6-S12 Log out still ends the session after a role switch
- **GIVEN** a teacher's action is answered with 403 `FORBIDDEN`, the check of who is logged in is held, and the teacher chooses "Log out", whose request is held too
- **WHEN** the check answers with an admin, and then the Log out request answers 204
- **THEN** `/admin` is shown after the check, and the login page without a "your session has ended" message after the Log out answer

### Requirement: R7 Join page for a visitor

`/join`, open to all in the public frame (web-client R43), SHALL keep the URL token in the address bar, await the session check and ask for the link's teacher (student-enrolment R9). A changed token SHALL start the page anew; a sent join holds that until it fails, is answered 202 or its load finds no session. A join answered 202 SHALL start no session and show the R11 notice; another successful join SHALL open `/student` with a one-time "You joined {teacher}." status.

#### Scenario: web-auth/R7-S1 A visitor joins and lands in the student cabinet
- **GIVEN** `/join#token=abc` is opened by a visitor, the preview answers 200 with the teacher name "Мария", and the join answers 200, because a student signed in meanwhile in another tab
- **WHEN** the visitor enters a name, an email, a time zone, the language "English" and the password "student-pass-1" twice, and submits
- **THEN** the join request carries the token "abc", the entered values (the email as typed) and the chosen language, and `/student` is shown for that student
- **AND** a neutral status "You joined Мария." (Russian «Вы присоединились к учителю: Мария.») is shown under the cabinet title, and it is gone after the page is reloaded
- **AND** exactly one preview request and one join request were sent, and the signed-in student view of R8-S1 (the "You are signed in as" line and the "Join" button) was never shown between the answer and `/student`

#### Scenario: web-auth/R7-S2 The token stays in the address bar
- **WHEN** `/join#token=abc` is opened, with the page rendered in React strict mode, and then reloaded
- **THEN** the address bar still shows `/join#token=abc`, and before and after the reload the preview request carries the token "abc"

#### Scenario: web-auth/R7-S3 A link without a token
- **WHEN** `/join` is opened without a token in the fragment, or with an empty one, by a visitor, and in a second run by a signed-in teacher
- **THEN** for the visitor the title and a translated message that the link is incomplete are shown, with a "Sign in" link, no form is shown and no request is sent
- **AND** for the signed-in teacher the title and the same message are shown with a "Go to your cabinet" link to `/teacher` and no "Sign in" link, the staff message of R8-S6 is not shown, and no request is sent (the token check comes before the role check, for every role)

#### Scenario: web-auth/R7-S4 The check waits for the session check
- **GIVEN** the first `/api/me` request is held
- **WHEN** `/join#token=abc` is opened
- **THEN** the title and "Loading…" are shown and no preview request is sent until the session check ends
- **AND** after it ends with no session, exactly one preview request is sent and the form follows

#### Scenario: web-auth/R7-S5 The form and its native-language hint
- **GIVEN** `/join#token=abc` with the preview answering 200, for a visitor, in `en` and in `ru`
- **WHEN** the form is shown
- **THEN** the title is "Join your teacher" (Russian «Присоединение к учителю») and a muted line names the teacher
- **AND** the fields are, in order, name, email, time zone (the browser's zone preselected), native language (the option "Choose a language" selected, none preselected), password and repeat, each with its label above it
- **AND** under the language select a hint reads "If your language is not listed, choose the one you understand best, usually English." (Russian text `join.languageHint`), the password fields carry the `new-password` autocomplete token, and the submit button reads "Create account and join" and is full width below `64rem` (web-client R27-S9)

#### Scenario: web-auth/R7-S6 No language chosen sends nothing
- **GIVEN** the form is filled except the native language
- **WHEN** the visitor submits
- **THEN** the translated `languages.required` message is shown under the language select, no request is sent, and focus goes to the language select

#### Scenario: web-auth/R7-S7 Password checks are those of set-password
- **GIVEN** the form is shown
- **WHEN** the visitor types "abc" in the password field and "abd" in the repeat, then submits, and in separate runs enters 40 Cyrillic letters
- **THEN** the hints and the submit refusal are those of web-client R14-S1, R14-S2, R14-S6 and R14-S7, the button stays enabled and no request is sent

#### Scenario: web-auth/R7-S8 A field the backend rejects is marked
- **GIVEN** the join answers 400 `VALIDATION_FAILED` with field errors for the email and the name
- **WHEN** the visitor submits
- **THEN** each message is shown under its field, focus goes to the topmost field with a message (web-client R17-S3), the entered values are kept and no summary is added

#### Scenario: web-auth/R7-S9 An email that has an account
- **GIVEN** the join for the teacher "Мария" answers 409 `EMAIL_TAKEN`, with the UI in `en` and in a second run in `ru`
- **WHEN** the visitor submits
- **THEN** a danger banner (`role="alert"`) above the submit reads "An account with this email already exists. Sign in to join Мария, or use another email." (Russian «Учётная запись с этой электронной почтой уже существует. Войдите, чтобы присоединиться к учителю: Мария, или укажите другую почту.», with a non-breaking space after «с» and «к») and holds a "Sign in" link to `/login` (R15)
- **AND** the entered values are kept and focus goes to the email field
- **AND** typing in the email field removes the banner, and removes `aria-invalid` and the banner's description from the field; focus stays in the field and the other values are kept
- **AND** in a second run, editing another field keeps the banner and the mark of the email field
- **AND** a later submit sends a new request

#### Scenario: web-auth/R7-S10 An invalid, used or replaced link
- **GIVEN** the preview answers 410 `LINK_INVALID`, and in a second run the preview answers 200 and the join answers 410
- **WHEN** the page shows the result
- **THEN** in both runs the title stays, a danger banner shows the translated message of `LINK_INVALID` (ask the teacher for a new link), a "Sign in" link follows it and no form is shown
- **AND** in the second run the form that was shown is replaced by the banner
- **AND** in the second run focus is on the page title, because the pressed submit is gone

#### Scenario: web-auth/R7-S11 A failed check can be retried
- **GIVEN** the preview fails with a network error, in a second run with 429 `RATE_LIMITED`, and in a third with 500
- **WHEN** the page shows the result
- **THEN** each run shows a danger alert with the translated message of the error (for 429 the new `errors.RATE_LIMITED` text, "Too many requests. Try again in a few minutes.") and a secondary "Try again", and no form
- **AND** pressing "Try again" asks again and, when the answer is 200, the form is shown
- **AND** after "Try again" focus is on the page title, both when the answer is a new failure and when the form is shown

#### Scenario: web-auth/R7-S12 A failed join keeps the entered values
- **GIVEN** the form is filled and the join request itself fails: it answers 429 `RATE_LIMITED`, in a second run 500, in a third it fails with a network error (a failure of the session load after a successful join is R7-S16)
- **WHEN** the visitor submits
- **THEN** a danger banner (`role="alert"`) above the submit shows the translated message, every entered value is kept, the form is enabled again and a second submit sends a new request
- **AND** after a submit by a click on the submit button focus is on that button, and after a submit by Enter in a field focus is on that field; it is never on `<body>`
- **AND** a control the person moved focus to while the request ran (for example the "Sign in" link) keeps it

#### Scenario: web-auth/R7-S13 While the join runs
- **GIVEN** the join request is held
- **WHEN** the visitor submits
- **THEN** the submit button shows its busy label ("Creating account…", Russian «Создание учётной записи…»), is disabled, has `aria-busy="true"` and keeps its minimum width, and one request is sent even when the form is submitted twice
- **AND** the name, email, time zone, native language, password and repeat fields and the "Show" buttons of the password fields are disabled, the entered values staying visible
- **AND** after the request fails they are enabled again

#### Scenario: web-auth/R7-S14 A visitor with an account is pointed to Sign in
- **GIVEN** the form is shown
- **WHEN** the page is read
- **THEN** a muted line under the form reads "Already have an account? Sign in", with "Sign in" a link to `/login`

#### Scenario: web-auth/R7-S15 The session check fails
- **GIVEN** the first `/api/me` request fails with a network error, and in a second run with a 500
- **WHEN** `/join#token=abc` is opened
- **THEN** the band, the title and the startup error with a "Try again" button (web-auth R2-S7) are shown, no form, no teacher name and no preview request
- **AND** after the backend recovers, pressing "Try again" shows the form for a visitor (one preview request)
- **AND** when "Try again" shows the form, focus is on the page title

#### Scenario: web-auth/R7-S16 A join that worked but the session load fails
- **GIVEN** the form is filled, the join answers 200, because a student signed in meanwhile in another tab, and the following `/api/me` fails
- **WHEN** the visitor submits
- **THEN** the title and the startup error with "Try again" are shown, the join form is never shown again and no second join request is sent
- **AND** when the startup error replaces the form, focus is on the page title
- **AND** after the backend recovers, pressing "Try again" loads that student and opens `/student` with the status "You joined Мария."

#### Scenario: web-auth/R7-S17 The language list fails or is slow
- **GIVEN** the form is shown and `/api/languages` is held, and in a second run it fails
- **WHEN** the form is read
- **THEN** while the list is held the language select shows only its first option and the other fields work
- **AND** when it fails the form shows the select's own error "The list of languages could not be loaded." with a secondary "Try again" (`languages.loadFailed`), submitting sends no request and shows `languages.required` under the select, and pressing "Try again" loads the list again and the select offers the languages

#### Scenario: web-auth/R7-S18 An empty join submit marks each empty field
- **GIVEN** `/join#token=abc` for a visitor, in `en` and in `ru`, with nothing entered or chosen (the time zone stays preselected)
- **WHEN** the visitor submits
- **THEN** the name, email, password and repeat fields are `aria-invalid="true"` with "Fill this in." (Russian «Заполните это поле.») and the language select shows "Choose a native language." (Russian «Выберите родной язык.»), each as the field's description, the language hint staying in the select's description
- **AND** focus is on the name field, no request is sent, the browser's own validation message is not shown, no banner is added and the submit button stays enabled
- **AND** after a join answered with status 429, whose banner is shown, a submit with an emptied field removes the banner and sends nothing
- **AND** editing a marked field removes its message, the repeat field included
- **AND** with a name of spaces only, a password and repeat of eight spaces each and the rest valid, only the name is marked: a name of spaces counts as empty, a password of spaces as filled
- **AND** with only the repeat field empty and the rest valid, only that field is marked and focused, with no mismatch hint
- **AND** with the password "abc" and an empty repeat field, the password field shows the length hint and the repeat field the required message

#### Scenario: web-auth/R7-S19 A malformed email is checked by the backend
- **GIVEN** the form is filled with the email "anna" (no "@"), and the join answers 400 `VALIDATION_FAILED` with `errors` `[{field: "email", code: "INVALID_FORMAT"}]`
- **WHEN** the visitor submits
- **THEN** one join request is sent with the email "anna"
- **AND** "This value is not valid. Check it." (Russian «Значение недопустимо. Проверьте его.») is shown under the email field, which takes focus, and the entered values are kept

#### Scenario: web-auth/R7-S20 Native language options follow the shown names
- **GIVEN** `/join#token=abc` for a visitor, and `/api/languages` lists "de", "en", "es", "fr" and "ru" in this order
- **WHEN** the form is read in `en`
- **THEN** after "Choose a language" the options are "English", "French", "German", "Russian", "Spanish", in this order
- **AND** after the visitor chooses "German" and switches the UI language to `ru`, the options are «Английский», «Испанский», «Немецкий», «Русский», «Французский», in this order, and «Немецкий» is still selected

#### Scenario: web-auth/R7-S21 A new link in the same tab drops the old one
- **GIVEN** a visitor on `/join#token=abc` sees the invalid-link banner, and in other runs has the form partly filled, sees the `EMAIL_TAKEN` banner after a submit, sees a 429 banner after a submit, or sees the "Try again" state of R7-S11
- **WHEN** the fragment changes to `#token=def`, whose preview answers 200 with another teacher's name
- **THEN** nothing of the old link is left: no banner, alert, "Try again" or typed value, and the new teacher's form is empty, as on a first opening
- **AND** exactly one preview request carries the token "def", in its request body only: no request URL holds it
- **AND** focus is on the page title

#### Scenario: web-auth/R7-S22 The same token, no token and Back
- **GIVEN** a visitor has partly filled the form of `/join#token=abc`
- **WHEN** the fragment changes and holds the same token "abc"
- **THEN** no request is sent and the form keeps its values
- **AND** when the fragment then changes to one without a token, the message and the "Sign in" link of R7-S3 are shown, with no form, no request and focus on the page title
- **AND** when the visitor then goes Back to `/join#token=abc`, the token "abc" is checked again with one preview request, the form is empty and focus is on the page title

#### Scenario: web-auth/R7-S23 A pending check of the old link is dropped
- **GIVEN** the preview of the token "abc" is held
- **WHEN** the fragment changes to `#token=def`, and the old preview later answers 200, in a second run 410
- **THEN** the old request is cancelled and one preview request is sent with "def"
- **AND** the late answer changes nothing: the page shows what the check of "def" answered

#### Scenario: web-auth/R7-S24 A new link waits for a join that works
- **GIVEN** the form of `/join#token=abc` for the teacher "Мария" is filled, submitted and the join request is held
- **WHEN** the fragment changes to `#token=def`
- **THEN** no preview of "def" is sent and the page stays as it is, with the busy button of R7-S13
- **AND** when the join then answers 200, because a student signed in meanwhile in another tab, `/student` is shown with the status "You joined Мария." and "def" is never checked
- **AND** in a second run, where the following `/api/me` fails, the startup error is shown, a further change of the fragment there sends no preview, and "Try again" opens `/student` with the same status, again with no preview of the new token
- **AND** in a third run, with the failed `/api/me` and no further change, where "Try again" finds no session (401), one preview request is sent with "def", the new teacher's form is empty and focus is on the page title

#### Scenario: web-auth/R7-S25 A new link is checked when the pending join fails
- **GIVEN** the form of `/join#token=abc` is filled, submitted and the join request is held
- **WHEN** the fragment changes to `#token=def`, and the join then answers 409 `EMAIL_TAKEN`, in other runs 410, 429 or 500
- **THEN** one preview request is sent with "def", the new teacher's form is empty, focus is on the page title and the failure of the old join is not shown
- **AND** in a run where the fragment changes to "def" and then to "ghi" before the answer, only "ghi" is checked
- **AND** in a run where the last change returns to "abc", no preview request is sent and the failure is shown as without a change

#### Scenario: web-auth/R7-S26 A join answered 202 starts no session
- **GIVEN** `/join#token=abc` for a visitor with the form filled, the preview answering 200 with the teacher name "Мария" and the join answering 202 `{mailedTo: "anna@example.com"}`
- **WHEN** the visitor submits
- **THEN** no `/api/me` request follows the join, `/student` is not opened, the visitor stays anonymous on `/join#token=abc` and the notice of R11 is shown
- **AND** no "You joined" status is shown on the page

#### Scenario: web-auth/R7-S27 A new link is checked when the pending join is answered 202
- **GIVEN** the form of `/join#token=abc` is filled, submitted and the join request is held
- **WHEN** the fragment changes to `#token=def`, and the join then answers 202 `{mailedTo}`
- **THEN** one preview request is sent with "def", the new teacher's form is empty, focus is on the page title and the notice of the old join is not shown

### Requirement: R11 Join page notice after a mailed link

A visitor's join on `/join` answered 202 `{mailedTo}` SHALL replace the form with a notice under the same heading, which takes focus. The notice names `mailedTo` and the teacher, shows a given `verifyLink` as plain text and offers "Send again", which repeats the join request with the entered values. A failed resend SHALL stay on the notice unless its answer calls for the form or another view. Nothing entered is kept in browser storage.

#### Scenario: web-auth/R11-S1 The notice replaces the form
- **GIVEN** `/join#token=abc` for a visitor, the teacher "Мария", the email typed as "Anna@Example.com" and the join answering 202 `{mailedTo: "anna@example.com"}`, in `en` and in a second run in `ru`
- **WHEN** the visitor submits
- **THEN** a neutral status reads "We sent a link to anna@example.com. Open it to finish joining Мария." (Russian «Мы отправили ссылку на anna@example.com. Откройте её, чтобы присоединиться к учителю: Мария.», with a non-breaking space after «к»)
- **AND** the title stays "Join your teacher" («Присоединение к учителю») and has focus, and the form, the line that names the teacher and "Already have an account?" are gone
- **AND** one secondary "Send again" («Отправить ещё раз») button is shown, and no `verifyLink` label or link

#### Scenario: web-auth/R11-S2 The notice is announced
- **GIVEN** the visitor form is shown, with the status region of the notice already rendered and empty
- **WHEN** the join is answered 202
- **THEN** the same region element holds the sentence of R11-S1

#### Scenario: web-auth/R11-S3 The development link is plain text
- **GIVEN** the join answers 202 with `mailedTo` and `verifyLink: "http://localhost:8081/verify-email#token=xyz"`, and in further runs `verifyLink` absent, empty or not a string
- **WHEN** the notice is shown
- **THEN** in the first run "Link for testing:" («Ссылка для проверки:») and then the link's full text are shown, with no anchor, no element with the link role and no request to it
- **AND** in the other runs neither the label nor any link text is shown

#### Scenario: web-auth/R11-S4 A 202 without a usable mailedTo is a failure
- **GIVEN** the join answers 202 with `mailedTo` absent, empty or not a string
- **WHEN** the visitor submits the form, and in a second run presses "Send again" on a notice already shown
- **THEN** from the form a danger alert "Something went wrong. Please try again." (`errors.generic`) is shown above the submit, with no notice and the entered values kept
- **AND** from the notice the same alert is shown above "Send again" and the notice keeps its address and link
- **AND** in neither run is a session load sent or `/student` opened

#### Scenario: web-auth/R11-S5 Send again repeats the request once
- **GIVEN** the notice is shown and the next join request is held
- **WHEN** the visitor presses "Send again", then presses it again
- **THEN** exactly one more join request is sent, with the token and every entered value of the first one
- **AND** while it runs the button reads "Sending…" («Отправка…»), is disabled, has `aria-busy="true"` and keeps its width, and the notice stays

#### Scenario: web-auth/R11-S6 A repeated success is said again
- **GIVEN** the notice is shown with focus on "Send again"
- **WHEN** the visitor presses it and the answer is 202, then presses it again with another 202 that carries a new `verifyLink`
- **THEN** after each answer a success status "The link was sent again." («Ссылка отправлена ещё раз.») is shown above the button, cleared at the second press and set again, so it is announced twice
- **AND** the notice shows the address and the link of the latest answer, and focus is on "Send again"

#### Scenario: web-auth/R11-S7 A resend that can be repeated
- **GIVEN** the notice is shown after one successful resend, and the next resend answers 429 `RATE_LIMITED`, in other runs 500 `INTERNAL_ERROR` or 403 `FORBIDDEN`, and in another fails with a network error
- **WHEN** the visitor presses "Send again"
- **THEN** a danger alert above the button shows the translated message (`errors.RATE_LIMITED`, `errors.INTERNAL_ERROR`, `errors.generic`; for 403 that of its code), the "sent again" status is gone, and the notice stays
- **AND** the button is enabled and has focus, and pressing it again removes the alert and sends a new request

#### Scenario: web-auth/R11-S8 A link that died before the resend
- **GIVEN** the notice is shown
- **WHEN** "Send again" is answered 410 `LINK_INVALID`
- **THEN** the invalid-link banner of R7-S10 with its "Sign in" link replaces the notice, and focus is on the page title

#### Scenario: web-auth/R11-S9 A resend that finds the email taken
- **GIVEN** the notice is shown
- **WHEN** "Send again" is answered 409 `EMAIL_TAKEN`
- **THEN** the form is shown again with every entered value, both passwords included, the banner of R7-S9 is shown and focus is on the email field
- **AND** a new submit answered 202 shows the notice again, with no "sent again" status

#### Scenario: web-auth/R11-S10 A resend refused as invalid input
- **GIVEN** the notice is shown
- **WHEN** "Send again" is answered 400 `VALIDATION_FAILED` with field errors for the name and the password
- **THEN** the form is shown with the entered values, each message under its field and focus on the topmost of those fields
- **AND** in a run where the 400 has no field errors, the notice stays with the translated message in a danger alert above "Send again"

#### Scenario: web-auth/R11-S11 A resend by someone who has a student account
- **GIVEN** the notice is shown
- **WHEN** "Send again" is answered 409 `ALREADY_ENROLLED`, and in a second run 409 `STUDENT_EXISTS`
- **THEN** the message of R8 for that code (`join.alreadyEnrolled` neutral, `join.studentExists` danger) replaces the notice, with a "Sign in" link to `/login`, and focus is on the page title

#### Scenario: web-auth/R11-S12 A resend answered 201
- **GIVEN** the notice is shown for the teacher "Мария"
- **WHEN** "Send again" is answered 200, because a student signed in meanwhile in another tab
- **THEN** the current user is loaded and `/student` is shown with the status "You joined Мария."
- **AND** in a run where that load fails, the startup error of R7-S16 is shown and its "Try again" opens `/student` with the same status, with no further join request

#### Scenario: web-auth/R11-S13 A changed fragment on the notice
- **GIVEN** the notice of `/join#token=abc` is shown
- **WHEN** the fragment changes to `#token=def`
- **THEN** the notice is gone, the link "def" is checked and its empty form is shown, with focus on the page title
- **AND** in a run where the fragment holds "abc" again, the notice stays and no request is sent
- **AND** in a run where it changes to one without a token, the message of R7-S3 is shown with no notice

#### Scenario: web-auth/R11-S14 A new link while a resend runs
- **GIVEN** "Send again" was pressed on the notice of "abc", its request is held and the fragment changes to `#token=def`
- **WHEN** the held request answers 202, in other runs 409 `EMAIL_TAKEN`, 410, 429 or 500
- **THEN** no preview of "def" is sent before the answer, then one is, the form of "def" is empty, focus is on the page title and neither the old notice nor the old failure is shown
- **AND** in a run where the answer is 200, because a student signed in meanwhile in another tab, `/student` is shown and "def" is never checked

#### Scenario: web-auth/R11-S15 A reload keeps nothing
- **GIVEN** the notice is shown
- **WHEN** `localStorage` and `sessionStorage` are read and the page is reloaded
- **THEN** neither storage holds the name, the email, the password or the `verifyLink`
- **AND** after the reload the link is checked again and the empty form is shown

#### Scenario: web-auth/R11-S16 The notice fits a phone
- **GIVEN** a 360 CSS pixel window, in `en` and in `ru`, a `mailedTo` of 100 characters, a long teacher name and a long `verifyLink`
- **WHEN** the notice is shown, then in the states resend busy, sent again and 429
- **THEN** the document has no horizontal scrolling, the address, name and link wrap with nothing cut, and the button fills the column without touching a banner
