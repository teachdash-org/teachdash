## ADDED Requirements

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
- **WHEN** "Send again" is answered 201
- **THEN** the current user is loaded and `/student` is shown with the status "You joined Мария."
- **AND** in a run where that load fails, the startup error of R7-S16 is shown and its "Try again" opens `/student` with the same status, with no further join request
- **AND** in a run answered 200 (the person signed in as a student in another tab), `/student` is shown with the same status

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
- **AND** in a run where the answer is 201, `/student` is shown and "def" is never checked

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

## MODIFIED Requirements

### Requirement: R7 Join page for a visitor

`/join`, open to all in the public frame (web-client R43), SHALL keep the URL token in the address bar, await the session check and ask for the link's teacher (student-enrolment R9). A changed token SHALL start the page anew; a sent join holds that until it fails, is answered 202 or its load finds no session. A join answered 202 SHALL start no session and show the R11 notice; another successful join SHALL open `/student` with a one-time "You joined {teacher}." status.

#### Scenario: web-auth/R7-S1 A visitor joins and lands in the student cabinet
- **GIVEN** `/join#token=abc` is opened by a visitor, the preview answers 200 with the teacher name "Мария", and the join answers 201
- **WHEN** the visitor enters a name, an email, a time zone, the language "English" and the password "student-pass-1" twice, and submits
- **THEN** the join request carries the token "abc", the entered values (the email as typed) and the chosen language, and `/student` is shown for the new student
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
- **GIVEN** the join answers 409 `EMAIL_TAKEN`
- **WHEN** the visitor submits
- **THEN** a danger banner (`role="alert"`) above the submit says that an account with this email exists, to sign in with it and then open this link again, or to use another email, and holds a "Sign in" link to `/login`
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
- **GIVEN** the form is filled, the join answers 201 and the following `/api/me` fails
- **WHEN** the visitor submits
- **THEN** the title and the startup error with "Try again" are shown, the join form is never shown again and no second join request is sent
- **AND** when the startup error replaces the form, focus is on the page title
- **AND** after the backend recovers, pressing "Try again" loads the new student and opens `/student` with the status "You joined Мария."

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
- **AND** when the join then answers 201, `/student` is shown with the status "You joined Мария." and "def" is never checked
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
