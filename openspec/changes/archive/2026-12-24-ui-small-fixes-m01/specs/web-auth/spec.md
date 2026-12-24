## MODIFIED Requirements

### Requirement: R1 Login page

The web client SHALL show a login page at `/login` with email and password fields. On
success it SHALL open the user's cabinet. On failure it SHALL show the translated
message for the problem code, or the generic message, and keep the entered email. The
page SHALL always show a short text telling users without a working password to ask
their teacher or administrator for a link.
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
- **THEN** it shows the translated text telling the user to ask their teacher or administrator for a link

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
