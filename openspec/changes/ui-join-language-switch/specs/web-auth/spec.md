## MODIFIED Requirements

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
