# web-auth Specification

## Purpose
How a person gets into the web client and out of it: login, logout, setting a password
from a link, the current user, and routing each role to its own cabinet.

## Requirements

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

### Requirement: R2 Routing by login state and role

On start the web client SHALL load the current user.
A failure other than 401, or no answer in 10 seconds, SHALL show a retryable error, not
anonymity; except on `/set-password` and `/join`, a retry keeps it until the answer. From
`/` and cabinet paths an anonymous user SHALL go to `/login`; from `/`, `/login` and
another role's cabinet a logged-in one to their own. After a 403 `FORBIDDEN` it SHALL
recheck the user: another role is routed likewise, else one message shows.

#### Scenario: web-auth/R2-S1 Anonymous user opening a cabinet goes to login
- **GIVEN** the current-user request returns 401
- **WHEN** the user opens `/teacher`
- **THEN** the login page is shown

#### Scenario: web-auth/R2-S2 Root path sends each role to its cabinet
- **GIVEN** the current user is an admin, a teacher or a student
- **WHEN** the user opens `/`
- **THEN** `/admin`, `/teacher` or `/student` is shown, respectively

#### Scenario: web-auth/R2-S3 Root path sends an anonymous user to login
- **GIVEN** the current-user request returns 401
- **WHEN** the user opens `/`
- **THEN** the login page is shown

#### Scenario: web-auth/R2-S4 Another role's cabinet sends the user to their own
- **GIVEN** the current user is a teacher
- **WHEN** the user opens `/admin`
- **THEN** `/teacher` is shown

#### Scenario: web-auth/R2-S5 Logged-in user opening login goes to the cabinet
- **GIVEN** the current user is a student
- **WHEN** the user opens `/login`
- **THEN** `/student` is shown

#### Scenario: web-auth/R2-S6 Nothing is shown before the user is known
- **GIVEN** the current-user request has not answered yet
- **WHEN** the user opens `/teacher`
- **THEN** a loading state is shown, and neither the cabinet nor the login page

#### Scenario: web-auth/R2-S7 Failure to load the user is not a logout
- **GIVEN** the current-user request fails with a network error or a 500 with code `INTERNAL_ERROR`, or answers 200 with a body that is not a user: it has no usable `id` (a non-empty string or a number), its `role` is none of `ADMIN`, `TEACHER` and `STUDENT`, or its `name` is not a string
- **WHEN** the user opens `/teacher`
- **THEN** a translated error with a "Try again" button is shown, and not the login page
- **AND** after the backend recovers, pressing "Try again" shows `/teacher` for a logged-in teacher
- **AND** while that retry is pending on `/teacher`, `/`, `/login` or another guarded page, the error and the secondary "Try again" button stay with no loading text, and the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses; `/set-password` and `/join` behave as R5-S12 and R7-S15 say
- **AND** a retry that fails too keeps the error and the button, with focus still on "Try again"
- **AND** after a successful retry focus is on the h1 of the page that opens, also when `/` or `/login` redirects to it, unless the person moved focus to another control meanwhile
- **AND** a successful retry answered 401, pressed on `/login`, `/` or a cabinet path, opens the login page with focus on its h1

#### Scenario: web-auth/R2-S8 A current-user request that never answers ends in the error
- **GIVEN** the current-user request gets no answer, or answers with headers and a body that never completes
- **WHEN** the user opens `/teacher`, and in separate runs `/`, `/login` and `/join#token=abc`, and 10 seconds pass
- **THEN** the loading state shown until then is replaced by the translated startup error with a "Try again" button (R2-S7), and not by the login page or form
- **AND** an answer that arrives later changes nothing, and after the backend recovers "Try again" loads the user

#### Scenario: web-auth/R2-S9 A 403 after the session became another role's opens that role's cabinet
- **GIVEN** an admin is on `/admin`, the session has meanwhile become a teacher's (another tab used a set-password link), and the check of who is logged in is held
- **WHEN** the admin presses "New invite link" and the answer is 403 `FORBIDDEN`
- **THEN** while the check is held the pressed button stays busy and no error message appears
- **AND** when it answers with the teacher, `/teacher` is shown without any error message or "session ended" notice, and focus is on its h1
- **AND** a 401 that later answers a request sent before the switch changes nothing

#### Scenario: web-auth/R2-S10 A 403 with an unchanged role shows one message
- **GIVEN** a teacher's action is answered with 403 `FORBIDDEN`: a student's reset link, and in separate runs a move of a lesson, part or item
- **WHEN** the check of who is logged in answers with a teacher, and in separate runs fails with a network error, a 500, answers 200 with a body that is not a user (R2-S7), or gets no answer in 10 seconds
- **THEN** the teacher stays on the page, exactly one alert is shown at the action (the translated `FORBIDDEN` message for the link, the move's error for a move), focus is on the pressed control and the controls work again
- **AND** for the link the list keeps its rows and is not reloaded
- **AND** for a move the list is requested again, as web-content-structure/R7-S5 and R11-S11 and web-content-items/R3-S11 say, and when that succeeds no second alert appears

#### Scenario: web-auth/R2-S11 One check for several refusals, and none for other errors
- **GIVEN** a signed-in teacher whose page sends two requests that are both answered with 403 `FORBIDDEN` while the check of who is logged in is held
- **WHEN** the two answers arrive
- **THEN** exactly one current-user request is sent for both
- **AND** a 403 `CSRF_INVALID`, and a 403 `FORBIDDEN` received by a visitor who is not signed in, send no current-user request and show their message as before

#### Scenario: web-auth/R2-S12 The "Add teacher" dialog after a 403
- **GIVEN** an admin has the "Add teacher" dialog filled in, and the create request is answered with 403 `FORBIDDEN`
- **WHEN** the check answers with a teacher, and in a second run with an admin
- **THEN** in the first run `/teacher` is shown with no dialog and no error, and focus is on its h1
- **AND** in the second run the dialog stays open with the entered values, exactly one alert with the translated message and focus on its submit button

#### Scenario: web-auth/R2-S13 A join page whose signed-in student became staff
- **GIVEN** a signed-in student on `/join#token=abc`, and the session has meanwhile become a teacher's
- **WHEN** the student presses "Join" and the answer is 403 `FORBIDDEN`
- **THEN** the page stays on `/join` and shows the teacher or admin message with the "Go to your cabinet" link (R8-S6), with no error alert and focus on the page title

#### Scenario: web-auth/R2-S14 A role switch drops an unsaved draft
- **GIVEN** a teacher with unsaved changes in a lesson, and the session has meanwhile become a student's
- **WHEN** the teacher saves and the answer is 403 `FORBIDDEN`
- **THEN** `/student` is shown without a "Discard changes?" question, and the draft is gone

### Requirement: R3 Role cabinets

Each role SHALL have a cabinet page: `/admin`, `/teacher` and `/student`. The student
cabinet is empty; the teacher cabinet shows the Courses page
(web-content-structure) and the admin cabinet shows the teachers page
(web-admin-teachers). Every cabinet page SHALL give the user's name, a "Profile" entry
that opens the profile page (web-profile) and a "Log out" entry in the Profile menu
at every width (web-client R36). All text SHALL come
from the translation resources.

#### Scenario: web-auth/R3-S1 Cabinet shows the role and the user's name
- **GIVEN** the current user is a teacher named "Anna Smith"
- **WHEN** `/teacher` is rendered and the Profile menu is opened, in separate runs below 64rem and at 64rem and wider
- **THEN** the page shows the translated Courses title as its h1
- **AND** the open Profile menu shows "Anna Smith" in its head and has a "Profile" item and a "Log out" item

#### Scenario: web-auth/R3-S2 Profile button opens the profile
- **GIVEN** a logged-in admin on `/admin`
- **WHEN** the admin chooses "Profile" in the Profile menu, in separate runs below 64rem and at 64rem and wider
- **THEN** `/profile` is shown

### Requirement: R4 Logout

The "Log out" item in the Profile menu SHALL end the session and show the login page
at every width. If the logout request fails
because the session has already ended, the result SHALL be the same. If it fails for
another reason, the page SHALL stay and show a translated error.

#### Scenario: web-auth/R4-S1 Logout ends the session
- **GIVEN** a logged-in student on `/student`
- **WHEN** the student chooses "Log out" in the Profile menu, in separate runs below 64rem and at 64rem and wider
- **THEN** the login page is shown
- **AND** opening `/student` afterwards shows the login page

#### Scenario: web-auth/R4-S2 Logout with an already ended session
- **GIVEN** the logout request returns 401 with code `UNAUTHENTICATED`
- **WHEN** the user chooses "Log out" in the Profile menu, in separate runs below 64rem and at 64rem and wider
- **THEN** the login page is shown without an error message
- **AND** at either width focus is on the login page's h1, because the person pressed Log out

#### Scenario: web-auth/R4-S3 Logout that fails for another reason
- **GIVEN** the logout request fails with a network error or a 500
- **WHEN** the user chooses "Log out" in the Profile menu, in separate runs below 64rem and at 64rem and wider
- **THEN** the cabinet stays and a translated error is shown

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

#### Scenario: web-auth/R7-S28 A language switch keeps the form
- **GIVEN** `/join#token=abc` for a visitor in `en`, the first preview answering 200 with the teacher name "Мария" and any further preview answering 429, and the form filled but not submitted
- **WHEN** the UI language is switched to `ru`
- **THEN** no further preview request is sent, the form reads in Russian («Создайте учётную запись, чтобы присоединиться к учителю: Мария.», with a non-breaking space after «к») and every field keeps its value
- **AND** in a run where the only preview is held during the switch, it is neither cancelled nor repeated, and its 200 answer shows the Russian form
- **AND** in a run for a signed-in student, the button «Присоединиться к учителю: Мария» (a non-breaking space after «к») is shown and no further preview request is sent

#### Scenario: web-auth/R7-S29 The failed check follows the language
- **GIVEN** `/join#token=abc` for a visitor in `en`, the preview answering 429 `RATE_LIMITED`, so that "Too many requests. Try again in a few minutes." and "Try again" are shown
- **WHEN** the UI language is switched to `ru`
- **THEN** no further preview request is sent, the alert reads «Слишком много запросов. Попробуйте через несколько минут.» and its button «Повторить попытку»
- **AND** in a run where the preview failed with a network error, "Something went wrong. Please try again." becomes «Что-то пошло не так. Попробуйте ещё раз.», with no further request
- **AND** in a run where the preview answered 410 `LINK_INVALID`, the banner reads «Эта ссылка недействительна или устарела. Запросите новую.», with no further preview request

### Requirement: R8 Join page for a signed-in person

A signed-in student SHALL see a "Join {teacher}" button on `/join` and join only by pressing it. A student who already has a teacher SHALL get a message and a cabinet link after the press, and a teacher or admin SHALL get a message and a cabinet link and no form. No signed-in person gets the visitor form.

#### Scenario: web-auth/R8-S1 A signed-in student joins only by pressing the button
- **GIVEN** a student with no teacher, named "Anna", is signed in, `/join#token=abc` is opened, the preview answers 200 with "Мария", and the join answers 200
- **WHEN** the page is shown, and later "Join Мария" (Russian «Присоединиться к учителю: Мария») is pressed
- **THEN** the page shows the title, "You are signed in as Anna." and the button, no visitor form, and no join request is sent until the press
- **AND** after the press exactly one join request carries only the token, `/student` is shown for the same student and the status "You joined Мария." appears under the cabinet title
- **AND** while the request runs the button shows "Joining…" (Russian «Присоединение…») with `aria-busy="true"` and is disabled
- **AND** in a run where the following `/api/me` fails, the startup error replaces the button, focus is on the page title, and "Try again" opens `/student` with the same status and no second join request

#### Scenario: web-auth/R8-S2 A student already with this teacher
- **GIVEN** a signed-in student is on `/join#token=abc` and the join answers 409 `ALREADY_ENROLLED`
- **WHEN** the student presses the button
- **THEN** the button is gone and a neutral status (`role="status"`) says that the student is already a student of the teacher, followed by a "Go to your cabinet" link to `/student`
- **AND** focus is on the page title

#### Scenario: web-auth/R8-S3 A student with another teacher
- **GIVEN** a signed-in student is on `/join#token=abc` and the join answers 409 `STUDENT_EXISTS`
- **WHEN** the student presses the button
- **THEN** the button is gone and a danger alert (`role="alert"`) says that the student already has a teacher and a student can have only one, followed by the "Go to your cabinet" link
- **AND** focus is on the page title, and the texts are those of the join page, not the teacher-oriented `errors.ALREADY_ENROLLED` and `errors.STUDENT_EXISTS`

#### Scenario: web-auth/R8-S4 A link that does not work for a student
- **GIVEN** a signed-in student with no teacher
- **WHEN** the preview answers 410 `LINK_INVALID`, and in a second run the preview answers 200 and the join answers 410
- **THEN** the page shows the invalid-link banner of R7-S10, with no button and no "Sign in" link, and a "Go to your cabinet" link

#### Scenario: web-auth/R8-S5 A failed join of a signed-in student can be repeated
- **GIVEN** a signed-in student with no teacher, and the join answers 429 `RATE_LIMITED`, in a second run 500
- **WHEN** the student presses the button
- **THEN** a danger alert shows the translated message above the button, the button is enabled again and a second press sends a new request
- **AND** after the failure focus is on the "Join {teacher}" button, also after a click in a browser that does not focus a clicked button; it is never on `<body>`
- **AND** a failed preview shows the alert and "Try again" of R7-S11
- **AND** when "Try again" after a failed preview shows the button, focus is on the page title

#### Scenario: web-auth/R8-S6 A teacher or admin on the join page
- **GIVEN** a signed-in teacher, and in a second run an admin, open `/join#token=abc`
- **WHEN** the page is shown, in `en` and in `ru`
- **THEN** the title, a neutral status that teacher and administrator accounts cannot join a teacher and a link to the person's own cabinet (`/teacher` or `/admin`) are shown
- **AND** no form, no "Log out" button and no preview or join request are present
- **AND** with no token the incomplete-link message of R7-S3 is shown instead

#### Scenario: web-auth/R8-S7 The status shows once
- **GIVEN** a student has just joined and `/student` shows "You joined Мария."
- **WHEN** the student goes to the profile page and back to `/student`, and then reloads
- **THEN** the status is not shown again

#### Scenario: web-auth/R8-S8 A new link while a signed-in student is on the page
- **GIVEN** a signed-in student on `/join#token=abc` sees the message of R8-S2 after a join answered 409
- **WHEN** the fragment changes to `#token=def`, whose preview answers 200 with another teacher's name
- **THEN** the message is gone, one preview request is sent with "def", the button "Join {new teacher}" is shown, focus is on the page title and no join request is sent until the press
- **AND** in a run where the join request of "abc" is held while the fragment changes, no preview of "def" is sent and the page stays as it is
- **AND** when that join works, `/student` is shown with the old link's teacher in the status and "def" is never checked; when it fails with 409 or 500, "def" is checked and the old failure is not shown
- **AND** when it works but the following `/api/me` fails and "Try again" then finds no session, "def" is checked for a visitor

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

#### Scenario: web-auth/R11-S12 A resend answered 200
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

### Requirement: R17 Focus on arrival at the login page
The login page SHALL focus its h1 once when the person arrives at `/login` inside the running app, Back and Forward included. It SHALL NOT do so on a first load, a reload, a redirect from `/` or a guarded route, or a session end, apart from a successful startup retry (web-auth R2-S7). After a Log out, focus is as web-client R36 says. On such an arrival the h1 SHALL take focus even if the person moved focus while the page loaded; this wins over R2-S7's "unless the person moved focus" clause.

#### Scenario: web-auth/R17-S1 A "Sign in" link focuses the title
- **GIVEN** a visitor, in separate runs on `/forgot-password`, on `/join` with a live link and on `/verify-email` with an incomplete link
- **WHEN** the visitor activates the page's "Sign in" link
- **THEN** `/login` is shown with focus on its h1

#### Scenario: web-auth/R17-S2 Back and Forward focus the title
- **GIVEN** a visitor, in a first run who went from `/login` to `/forgot-password`, and in a second who went from `/forgot-password` to `/login` by "Sign in" and then Back
- **WHEN** the visitor presses Back in the first run, and Forward in the second
- **THEN** `/login` is shown with focus on its h1

#### Scenario: web-auth/R17-S3 A first load and a reload move no focus
- **GIVEN** a visitor, in separate runs
- **WHEN** `/login` is opened by its URL, and in a second run `/login`, first reached by "Sign in" on `/forgot-password`, is reloaded
- **THEN** the login page is shown and the app moves focus nowhere

#### Scenario: web-auth/R17-S4 Back after a reload elsewhere focuses the title
- **GIVEN** a visitor who went from `/login` to `/forgot-password` and then reloaded the page
- **WHEN** the visitor presses Back
- **THEN** `/login` is shown with focus on its h1

#### Scenario: web-auth/R17-S5 A redirect to the login page moves no focus
- **GIVEN** a visitor, in separate runs
- **WHEN** `/teacher` or `/` is opened by its URL, the visitor activates the link to `/` on the not-found page, or, after a Log out and with focus moved off the login title, presses Back onto a cabinet entry
- **THEN** the login page is shown and the app moves focus nowhere

#### Scenario: web-auth/R17-S6 A session end moves no focus
- **GIVEN** a signed-in person on a page of their cabinet
- **WHEN** a request of that page is answered 401
- **THEN** the login page is shown with the "your session has ended" message and its h1 does not have focus

#### Scenario: web-auth/R17-S7 An arrival after a session end focuses the title
- **GIVEN** the login page shown by a session end, with its "your session has ended" message
- **WHEN** the person activates "Forgot password?" and then, in separate runs, activates "Sign in" or presses Back
- **THEN** `/login` is shown with focus on its h1
- **AND** the "your session has ended" message is still shown

#### Scenario: web-auth/R17-S8 A later return after a Log out focuses the title
- **GIVEN** the login page shown by a Log out, after which focus has left its h1
- **WHEN** the person activates "Forgot password?" and then "Sign in"
- **THEN** `/login` is shown with focus on its h1

#### Scenario: web-auth/R17-S9 The title is focused once the startup check answers
- **GIVEN** a visitor who reloaded `/forgot-password`, reached from `/login`, with the current-user request held
- **WHEN** the visitor presses Back, moves focus to the interface language select, and the request then answers 401
- **THEN** the login page appears with focus on its h1

#### Scenario: web-auth/R17-S10 Focus is not taken back after the arrival
- **GIVEN** a visitor who arrived at `/login` by "Sign in" and then moved focus to the email field
- **WHEN** the visitor types in the field, so the page renders again
- **THEN** focus stays on the email field
