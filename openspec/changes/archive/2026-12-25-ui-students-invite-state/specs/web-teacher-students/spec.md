# Spec Delta

## MODIFIED Requirements

### Requirement: R1 Student list

`/teacher/students`, opened from the Students item (web-client R36) by teachers only, SHALL show a Students heading with count, "Add student" and a named table of the teacher's students in the backend's order: name (badge "Invite not used" if `hasPassword` is `false`), email, native language, time zone, row actions (R3, R5), a "Dictionary" link (R7), no status column. It SHALL cover loading, empty and load-error states, fit a phone screen and send a 401 to the session-ended flow (web-auth R6).

#### Scenario: web-teacher-students/R1-S1 Each student is shown
- **GIVEN** the backend returns the students "Anna Smith" (language "en", zone "Europe/Berlin") and "Boris Ivanov" (language "ru", zone "Europe/Moscow")
- **WHEN** a teacher opens `/teacher/students` from the Students item in the rail
- **THEN** there is one main heading, "Students", with count 2, and a table named "Students" with Name, Native language, Time zone and Actions column headers and no Status column
- **AND** each student has a row with the name, the email, the language name ("English", "Russian") and the time zone, in the backend's order
- **AND** the Students item has the `people` icon and `aria-current="page"`, and the Courses item does not

#### Scenario: web-teacher-students/R1-S2 No students yet
- **GIVEN** the backend returns an empty list
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the heading shows count 0 and the primary "Add student" button, and the list area shows a translated "no students yet" message without an empty table

#### Scenario: web-teacher-students/R1-S3 The list is loading
- **GIVEN** the first list response is held
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the list area shows plain localized loading text, no count appears yet, "Add student" remains available, and the empty message appears only if the response is an empty list

#### Scenario: web-teacher-students/R1-S4 The list fails to load
- **GIVEN** loading the list fails with a server error
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the heading has no count, "Add student" remains available, and the list area shows the translated "The students could not be loaded." alert with a separate secondary "Try again" button
- **AND** pressing it loads the list again and shows the students
- **AND** while that retry is pending the alert and the "Try again" button stay, and the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses
- **AND** a retry that fails too keeps the alert and the button, with focus still on "Try again"
- **AND** after a successful retry focus is on the h1, not on `<body>`, unless the teacher moved focus to another control meanwhile
- **AND** a first answer whose list holds a malformed student (a null entry, no usable id (a non-empty string or a number), or a name, email or time zone that is not a string) is the same load error: no student row and no count, never a partial list

#### Scenario: web-teacher-students/R1-S5 A failed refresh keeps the last list and count
- **GIVEN** the list and its count are shown and the teacher issues a link for a student, triggering a refresh
- **WHEN** the refresh fails
- **THEN** the last successful list and its count stay visible with an error alert and "Try again" in the list area, and the issued link row stays after its student and is not counted
- **AND** pressing that "Try again" keeps the alert, the button and focus on it while pending and after a repeated failure, and after success focus is on the h1, as in R1-S4
- **AND** when a student is added while that retry is pending, the old alert goes at once, and if the new load fails the alert returns with a "Try again" that is not marked `aria-disabled` and sends a request when pressed

#### Scenario: web-teacher-students/R1-S6 A student without a language
- **GIVEN** the backend returns a student without `nativeLanguage` and another with the code "sv", which the translation resources do not name
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the first student's language cell is empty and the second shows "sv"

#### Scenario: web-teacher-students/R1-S7 The page fits a phone screen
- **GIVEN** a student with a 40-character email and the time zone "America/Argentina/ComodRivadavia", and a link just issued for them
- **WHEN** `/teacher/students` is shown 360 CSS px wide in English and Russian, and then the "Add student" dialog is opened
- **THEN** the page has no horizontal scroll and every row's action is visible with its icon and word
- **AND** the dialog's fields and buttons fit the screen without horizontal scroll

#### Scenario: web-teacher-students/R1-S8 Only a teacher reaches the page
- **GIVEN** a logged-in student, a logged-in admin and a signed-out visitor, one at a time
- **WHEN** each opens `/teacher/students`
- **THEN** each goes where the guard sends their role or the login page, as for `/teacher`, and no student request is sent

#### Scenario: web-teacher-students/R1-S9 Session ends during an action
- **GIVEN** a link is shown on `/teacher/students`
- **WHEN** the teacher presses "Password reset link" on a row and the request gets 401
- **THEN** the login page is shown with the translated "your session has ended" message, and after logging in again the page is shown without the old link

#### Scenario: web-teacher-students/R1-S10 A failed refresh of an empty list shows no empty text
- **GIVEN** the list answered empty and is shown, and the teacher adds a student, answered with a link
- **WHEN** the list request that follows fails
- **THEN** the link is shown above the list with the "The students could not be loaded." alert and "Try again", with no "no students yet" message and no table, and the count stays 0
- **AND** in a control run where "Try again" is then answered with an empty list, the alert is gone and the "no students yet" message is shown

#### Scenario: web-teacher-students/R1-S11 Only a student without a password has the badge
- **GIVEN** the list holds "Anna Smith" with `hasPassword` `false`, "Boris Ivanov" with `true`, "Carol White" without the field, and three further students with `"false"`, `0` and `null`
- **WHEN** `/teacher/students` is shown in `en` and in a second run in `ru`
- **THEN** only Anna's name cell has, after her name, a neutral badge "Invite not used" («Приглашение не использовано») with a decorative `clock` icon, the table has the same column headers as in R1-S1 and no Status column
- **AND** every other row has no such badge, "Password reset link" and no "Change email", a value of another type is not a load error, and in a run where no student has `false` no row has the badge

#### Scenario: web-teacher-students/R1-S12 A just-added student gets the badge when the list reload lands
- **GIVEN** the teacher adds "Zoe Young", answered with a link, and the list that follows is held, answering with her `hasPassword` `false`
- **WHEN** the list answers
- **THEN** while it is held she has no row and no badge, and after it her row is first and its name cell shows "Just added" and then "Invite not used", both after her name

#### Scenario: web-teacher-students/R1-S13 A failed reload keeps the badge
- **GIVEN** the list is shown with "Anna Smith" without a password, and the list request that follows a press of her "Send invite again" fails
- **WHEN** the failure arrives
- **THEN** her row keeps the badge, "Send invite again" and "Change email", next to the "The students could not be loaded." alert and "Try again"

#### Scenario: web-teacher-students/R1-S14 The invited row against the real backend fits every width
- **GIVEN** a teacher with one student who has set a password, on the real stack
- **WHEN** `/teacher/students` is shown 1280 CSS px wide in `ru` and 1024 px wide in `en`
- **THEN** the row actions sit beside the name in both
- **WHEN** a second student is added who has not set a password, the page is loaded again at 360, 1024, 1280 and 1440 px in `en` and `ru`, and "Send invite again" is pressed
- **THEN** only the second student has the badge, "Send invite again" and "Change email", each action with icon and word, and pressing shows the link box of R3
- **AND** the actions of both rows are on their own line under the name in `ru` at 1024, 1280 and 1440 and in `en` at 1024, and beside the name in `en` at 1280 and 1440
- **AND** the badge overlaps no other column, no button touches another and no width has horizontal scroll

### Requirement: R3 Password link

Each row SHALL have a quiet "Password reset link" action, named for the student, requesting a link once. With `hasPassword` `false` it reads "Send invite again", then "Change email" (R8); a scenario's "Password reset link" then means it, and Tab counts add "Change email". A link, from it or an add, SHALL show once as plain text in a full-span row after its student, with Copy, Close and a role-neutral note. Only one link or notice (R6) SHALL show; Close SHALL refocus its issuer or "Add student".

#### Scenario: web-teacher-students/R3-S1 The row action names the student
- **GIVEN** students "Anna Smith" (`hasPassword` `true`) and "Boris Ivanov" (no `hasPassword`) in the list
- **WHEN** `/teacher/students` is rendered in English and in Russian
- **THEN** each row has a button with the `link` icon and the visible text "Password reset link" (Russian «Ссылка для сброса пароля»), with the accessible names "Password reset link: Anna Smith" and "Password reset link: Boris Ivanov", and the same label for a student with a password and one for whom it is unknown, neither row having "Change email"

#### Scenario: web-teacher-students/R3-S2 Issuing a link for an existing student
- **GIVEN** the backend answers `POST /api/teacher/students/{id}/reset-link` with 201 and a link
- **WHEN** the teacher presses the row action of "Anna Smith", whose `hasPassword` is not `false`
- **THEN** exactly one request is sent and the link is shown in a full-span row immediately after her row, without a "Just added" badge
- **AND** after the link appears focus is still on that row's "Password reset link" button, and the next Tabs reach that row's "Remove" button, then the link box's field and then its Copy
- **AND** while the request runs the button shows its busy label (`students.resetLink.busy`, web-client R29) with `aria-busy="true"` and every row action is disabled

#### Scenario: web-teacher-students/R3-S3 The link is text with a role-neutral note
- **GIVEN** a link for "Anna Smith" is shown, on this page and for a teacher on the admin page
- **WHEN** the link box is rendered
- **THEN** the link text is in a labelled, selectable read-only field, no element with role `link` holds it, Copy is the primary action and Close is secondary
- **AND** the note says that the link is shown only now, works once within 7 days, replaces any earlier unused link and that opening it in this browser ends "your session", with no mention of an admin session on either page

#### Scenario: web-teacher-students/R3-S4 Copy puts the link on the clipboard
- **GIVEN** a link is shown
- **WHEN** the teacher presses "Copy"
- **THEN** the clipboard holds the full link and a translated "Copied." success status is shown below the actions
- **AND** if the browser refuses clipboard access, a neutral status asks the teacher to copy by hand and the field has focus with the whole text selected

#### Scenario: web-teacher-students/R3-S5 Closing the link box
- **GIVEN** a link was issued from a row action that is still available
- **WHEN** the teacher presses "Close"
- **THEN** the link is gone and focus returns to the issuing action
- **AND** for a link issued by adding a student, or when the issuing action is absent or disabled, focus goes to "Add student"

#### Scenario: web-teacher-students/R3-S6 A new link replaces the old one
- **GIVEN** a link for "Anna Smith" is shown after her row
- **WHEN** the teacher presses the row action of "Boris Ivanov" and gets a link
- **THEN** the link for "Boris Ivanov" is shown after his row and nothing is left after "Anna Smith"

#### Scenario: web-teacher-students/R3-S7 A refused link request is reported
- **GIVEN** the backend answers the request with 404 `NOT_FOUND`, in a separate run with 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the teacher presses the row action
- **THEN** the translated message of that code is shown as an alert, no link is shown, the list loads again and the row's actions work again

#### Scenario: web-teacher-students/R3-S8 A just-added link stays when the list fails to reload
- **GIVEN** the add request succeeds with a link
- **WHEN** loading the list again fails
- **THEN** the link is still shown with the student's name above the list, together with the list's error and "Try again", and after a successful retry it moves to the new student's row

#### Scenario: web-teacher-students/R3-S9 A student without a password has the invite actions
- **GIVEN** "Anna Smith" with `hasPassword` `false` and "Boris Ivanov" with `true`
- **WHEN** `/teacher/students` is shown in `en` and in `ru`
- **THEN** Anna's row has, between "Dictionary" and "Remove", a button with the `link` icon, the text "Send invite again" («Отправить приглашение снова») and the name "Send invite again: Anna Smith", then a button with the `pencil` icon, the text "Change email" («Изменить email») and the name "Change email: Anna Smith", both in the quiet look of the row actions, and no "Password reset link"
- **AND** Boris's row has "Password reset link" and no "Change email", and the new strings come from keys present in `en.json` and `ru.json`

#### Scenario: web-teacher-students/R3-S10 Send invite again sends the same request and shows the link
- **GIVEN** "Anna Smith" without a password and the answer to `POST /api/teacher/students/{id}/reset-link` held, then 201 with a link
- **WHEN** the teacher presses "Send invite again" twice, and after the link is shown presses "Close"
- **THEN** exactly one request is sent, and while it runs the button has the busy label `students.resetLink.busy` ("Creating link…") and `aria-busy="true"` and every row button, "Change email" included, is disabled
- **AND** the link is shown in a full-span row after her row with focus still on "Send invite again", the list loads again, the row keeps its badge and both actions, and "Close" returns focus to "Send invite again"

#### Scenario: web-teacher-students/R3-S11 In mail mode Send invite again shows the notice
- **GIVEN** "Anna Smith" without a password and the reset-link request answered 202 `{mailedTo}`
- **WHEN** the teacher presses "Send invite again", and then "Close" of the notice
- **THEN** the notice of R6-S1 is shown after her row and no link box, focus stays on "Send invite again" until "Close", which returns focus to it

#### Scenario: web-teacher-students/R3-S12 Tab order of an invited row
- **GIVEN** "Anna Smith" without a password with her link box shown, and in a second run "Zoe Young", just added without a password, with focus on "Add student"
- **WHEN** the teacher presses Tab through her row
- **THEN** the stops are any homework count links, "Dictionary", "Send invite again", "Change email", "Remove", then the link box's field and its Copy
- **AND** in the second run the first stop from "Add student" is Zoe's "Dictionary"

#### Scenario: web-teacher-students/R3-S13 Change email is disabled while a request runs
- **GIVEN** two students without a password, the notice of the first shown, and in separate runs a row's link request and the notice's "Send again" held
- **WHEN** the teacher tries to press any "Change email"
- **THEN** every "Change email" is natively disabled with its own label and no busy label, and no dialog opens
- **AND** after the answer every "Change email" is enabled again

#### Scenario: web-teacher-students/R3-S14 A reload that finds a password relabels the row
- **GIVEN** "Anna Smith" without a password, her reset-link request answered with a link, and the list that follows held, answering with her `hasPassword` `true`
- **WHEN** the teacher presses "Send invite again", in a second run then moves focus to her "Change email", and the list then answers
- **THEN** her badge and "Change email" are gone and the same link button reads "Password reset link"
- **AND** focus is on that link button in both runs, never on `<body>`

### Requirement: R8 Correct the address of the mailed link

"Wrong address?" (R6) and a row's "Change email" (R3) SHALL open a dialog "Change email address" with the current address, one email field holding it, "Cancel" and "Save"; R8-S1 to S14 use the former. Save SHALL send `POST /api/teacher/students/{id}/email` with the trimmed address, disabled while empty, unchanged or sending (R8-S2). Success SHALL show the notice or link for the new address (R8-S4, S5); errors SHALL show in the dialog, value kept (R8-S6 to S10); 404 SHALL close it (R8-S11).

#### Scenario: web-teacher-students/R8-S1 The dialog opens with the current address
- **GIVEN** the notice for "Anna Smith" with the address "anna@exmple.com" is shown, in `en` and in a second run in `ru`
- **WHEN** the teacher presses "Wrong address?" (R6-S25)
- **THEN** a modal dialog titled "Change email address" («Изменение адреса электронной почты») opens, with the line "Current address: anna@exmple.com" («Текущий адрес: anna@exmple.com») above one labelled field "New email address" («Новый адрес электронной почты») holding "anna@exmple.com"
- **AND** the field is an email field with spellcheck, autocapitalize and autocorrect off, no autocomplete token and no placeholder, and the form does not use browser validation
- **AND** focus is on the field and nothing is selected (typing "x" right after the dialog opens gives "anna@exmple.comx"), "Cancel" («Отмена») comes first and "Save" («Сохранить») is the primary button after it, and "Save" is disabled
- **AND** an address of 200 characters wraps in the line and scrolls inside the field, and no request has been sent

#### Scenario: web-teacher-students/R8-S2 When Save is disabled
- **GIVEN** the dialog of R8-S1 is open
- **WHEN** the field is cleared, then holds only spaces, then holds the current address with spaces around it, then holds the current address in another case ("Anna@exmple.com"), then a new address
- **THEN** "Save" is natively disabled for the empty, the spaces-only and the trimmed-unchanged value, and enabled for the case-only change and for the new address (the comparison is trimmed and case-sensitive)
- **AND** pressing Enter in the field while "Save" is disabled sends no request

#### Scenario: web-teacher-students/R8-S3 Save sends one request and is busy
- **GIVEN** the dialog is open with " anna@example.com " typed and the request held, in two runs
- **WHEN** in run (a) the teacher presses "Save" twice, and in run (b) presses Enter in the field and then Enter again
- **THEN** in each run exactly one `POST /api/teacher/students/{id}/email` with `{"email": "anna@example.com"}` is sent, for her id, and no other endpoint
- **AND** while it runs "Save" is natively disabled, has `aria-busy="true"` and reads "Saving…" («Сохранение…»), its width does not change, "Cancel" is disabled and Escape does not close the dialog
- **AND** in run (a) focus is not on `<body>`; in run (b) the field is read-only and still focused
- **AND** "Send again" of the notice behind it is natively disabled (R6-S26)

#### Scenario: web-teacher-students/R8-S4 A mailed answer shows the notice for the new address
- **GIVEN** the dialog is open with "anna@example.com" typed and the request is answered 200 `{mailedTo: "anna@example.com"}`
- **WHEN** the teacher presses "Save"
- **THEN** the dialog closes and the old notice is replaced by the notice of R6-S1 for "anna@example.com" in the full-span row after her row (above the list while her row is not listed, R6-S18), with the old address nowhere on the page and in neither `localStorage` nor `sessionStorage`
- **AND** the page's status region says "A link is on its way to anna@example.com." once (R6-S20), and her row shows "anna@example.com" at once and after the list loads again
- **AND** focus is on "Wrong address?" of the new notice, set once when the notice appears, and never on `<body>`; this holds in a further run where the notice that opened the dialog is already gone when the answer arrives (a notice answer replacing a notice), checked by `document.activeElement`
- **AND** "Close" of the new notice restores focus to the control that issued the old notice, or to "Add student" when it is absent or disabled (R6-S4, R6-S5)

#### Scenario: web-teacher-students/R8-S5 A link answer shows the link box
- **GIVEN** the dialog is open and the request is answered 200 `{setPasswordLink: "https://example.com/set/abc"}`, and in a second run with `mailedTo` as well
- **WHEN** the teacher presses "Save"
- **THEN** the dialog closes and the R3 link box for her is shown with that link, its one-time note and "Copy", in the place of the old notice, and her row shows the new address
- **AND** the link field takes focus once, when the box first appears, also in a further run where the opener is already gone when the answer arrives, checked by `document.activeElement`; in the second run a usable link wins over `mailedTo` (R6-S22)
- **AND** the page's status region of R6-S20 is cleared

#### Scenario: web-teacher-students/R8-S6 An address that is taken is a field error
- **GIVEN** the dialog is open with "bob@example.com" typed and the request is answered 409 `EMAIL_TAKEN` with the error at `email`
- **WHEN** the teacher presses "Save"
- **THEN** the dialog stays open, the field keeps "bob@example.com" and shows "An account with this email already exists." (in `ru` the text of `errors.EMAIL_TAKEN`) below it, marked invalid and described by the message, and no banner is shown
- **AND** focus is on the field once; the old notice stays behind the dialog, and "Save" is enabled when the value differs from the current address, and no list request is sent
- **AND** typing in the field clears the field error

#### Scenario: web-teacher-students/R8-S7 A broken value or an undeliverable address is a field error
- **GIVEN** the request is answered, in separate runs, 400 with the code `REQUIRED`, `TOO_LONG`, `INVALID_FORMAT` and `INVALID_TYPE` at `email`, and 422 `EMAIL_NOT_DELIVERABLE`
- **WHEN** the teacher presses "Save"
- **THEN** the message of that code ("Fill this in.", "This value is too long.", "This value is not valid. Check it.", and for 422 "A link cannot be sent to this email address. Check that the address is correct.") shows below the field, in `en` and in `ru` from the translation resources
- **AND** the dialog stays open with the typed value, focus is on the field once, no banner is shown and no list request is sent
- **AND** a 400 with no field error (`MALFORMED_REQUEST`, `VALIDATION_FAILED`) is the banner of R8-S10

#### Scenario: web-teacher-students/R8-S8 An account that cannot change its address is a banner
- **GIVEN** the request is answered 409 `EMAIL_LOCKED` (the student has set a password), and in a second run 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner (an alert) above the buttons reads "This account already has a password; the address cannot be changed here." («У этой учётной записи уже есть пароль; адрес здесь изменить нельзя.»), and in the second run "This account is deactivated, so its address cannot be changed." («Эта учётная запись деактивирована, поэтому изменить её адрес нельзя.»), and no field error is shown
- **AND** the dialog stays open with the typed value, "Save" and "Cancel" are enabled, and the list loads again (a final answer: something may have changed)
- **AND** focus is as in two runs: the request sent by Enter in the field, the field is focused; sent by pressing "Save", "Save" is focused, also where the browser gave the click no focus; in no run does focus end on `<body>`, and a control the teacher moved focus to meanwhile keeps it
- **AND** after Cancel the notice is unchanged, and "Send again" answers as R6-S13 does for a deactivated or removed student

#### Scenario: web-teacher-students/R8-S9 A rate-limited correction
- **GIVEN** the request is answered 429 `RATE_LIMITED` (the address throttle, and in a second run the teacher's mail budget)
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner above the buttons reads "Too many requests. Try again in a few minutes." (in `ru` the text of `errors.RATE_LIMITED`) with no retry button
- **AND** the dialog stays open with the typed value, "Save" is enabled, and no list request is sent (nothing changed)
- **AND** focus is as in R8-S8: the field after Enter, "Save" after pressing it, never `<body>`

#### Scenario: web-teacher-students/R8-S10 Any other failure is a banner
- **GIVEN** the request fails, in separate runs, with 403 `FORBIDDEN`, 403 `CSRF_INVALID`, 500 `INTERNAL_ERROR`, a 400 with no field error, a network failure, and 200 with neither a usable `mailedTo` nor a usable `setPasswordLink` (empty, number, `null`, object or not JSON)
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner above the buttons shows the translated message of that code, and "Something went wrong. Please try again." for the network failure and the malformed 200
- **AND** the dialog stays open with the typed value, "Save" is enabled, and focus is as in R8-S8 (both runs, never `<body>`)
- **AND** the old notice is not replaced; the list loads again after the 500, the 400, the network failure and the malformed 200, and no list request is sent after a 403 (nothing changed)
- **AND** in the network and malformed-200 runs the row shows whatever the reload returns, and the notice and the dialog still show the old address

#### Scenario: web-teacher-students/R8-S11 The student is gone
- **GIVEN** the request is answered 404 `NOT_FOUND` (another session removed her, or she is no longer this teacher's student)
- **WHEN** the teacher presses "Save"
- **THEN** the dialog and the notice close, her row leaves the list, the alert "This student is no longer in your list. The list has been updated." is shown as for a removal of a student who is already gone (R5-S8), and the list loads again
- **AND** focus follows R5-S5 (the next row's "Remove", else the previous row's, else "Add student") and never rests on `<body>`
- **AND** the typed address is on the page nowhere

#### Scenario: web-teacher-students/R8-S12 Cancel and Escape close the dialog
- **GIVEN** the dialog is open and idle, with a value typed, in separate runs for "Cancel", for Escape and for a second Escape pressed right after the first (as Chrome reports it)
- **WHEN** the teacher presses "Cancel" or Escape
- **THEN** the dialog closes, no request is sent, the notice behind it is unchanged, and the typed value is gone
- **AND** focus returns to "Wrong address?" of the notice; in a further run where that button is no longer on the page when the dialog closes, focus goes to "Add student"
- **AND** the second Escape does nothing further and focus is not lost

#### Scenario: web-teacher-students/R8-S13 The dialog fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the dialog open with an address of 200 characters, with the field error of R8-S6, with the 429 banner and with the locked banner
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the dialog keeps a margin on both sides and fits the screen width, and the address wraps in the line and scrolls inside the field
- **AND** "Cancel" and "Save" are stacked at full width, the banner sits above them, and no button touches the field, the banner or another button
- **AND** no text is cut

#### Scenario: web-teacher-students/R8-S14 The texts exist in both languages
- **GIVEN** the translation resources
- **WHEN** the dialog is shown in `en` and in `ru`
- **THEN** every string of R8-S1 to R8-S11 comes from keys that exist in `en.json` and `ru.json`, with the same set of keys in both
- **AND** the `ru` texts address the person formally, use no «пожалуйста», and keep a non-breaking space after one-letter words

#### Scenario: web-teacher-students/R8-S15 Change email of a row opens the dialog
- **GIVEN** "Anna Smith" without a password with the address "anna@exmple.com", no notice for her, and a link box of "Boris Ivanov" shown, in `en` and in `ru`
- **WHEN** the teacher presses "Change email" in her row
- **THEN** the dialog of R8-S1 opens with "anna@exmple.com" as the current address and in the field, no request is sent and the link box of Boris stays behind it

#### Scenario: web-teacher-students/R8-S16 Opening from a row clears an old message
- **GIVEN** a removal message is shown, and in a second run the alert of a refused link request
- **WHEN** the teacher presses a row's "Change email"
- **THEN** the old message is gone

#### Scenario: web-teacher-students/R8-S17 Cancel and Escape return to the row
- **GIVEN** the dialog opened from Anna's row, a value typed and a notice of another student shown, in separate runs for "Cancel", Escape and a second Escape right after the first
- **WHEN** the teacher presses it
- **THEN** the dialog closes, no request is sent, the other notice stays, the typed value is gone and focus is on Anna's "Change email"

#### Scenario: web-teacher-students/R8-S18 A mailed answer to a change from a row
- **GIVEN** the dialog opened from Anna's row with a new address typed, a link box of "Boris Ivanov" shown, and the answer held, then 200 `{mailedTo}` with that address
- **WHEN** the teacher presses "Save", and later "Close" of the new notice
- **THEN** the request of R8-S3 is sent once for her, Boris's link box stays until the answer and is then replaced by the notice of R6-S1 after Anna's row, her row shows the new address at once and keeps the badge, and the list loads again
- **AND** focus is on "Wrong address?" of the new notice, and "Close" returns it to her "Change email", or to "Add student" when that is absent or disabled, never to `<body>`

#### Scenario: web-teacher-students/R8-S19 A link answer to a change from a row
- **GIVEN** the dialog opened from Anna's row with a new address typed, answered 200 `{setPasswordLink}`
- **WHEN** the teacher presses "Save", and later "Close" of the link box
- **THEN** the R3 link box is shown after her row with the link field focused and her row shows the new address
- **AND** "Close" returns focus to her "Change email", or to "Add student" when that is absent or disabled

#### Scenario: web-teacher-students/R8-S20 The student set a password meanwhile
- **GIVEN** the dialog opened from Anna's row, the request answered 409 `EMAIL_LOCKED` and the list that follows answering with her `hasPassword` `true`
- **WHEN** the teacher presses "Save", the list reload lands and then the teacher presses "Cancel"
- **THEN** the dialog shows the banner of R8-S8 and stays open while her badge and "Change email" go from the row behind it
- **AND** after "Cancel" her link action reads "Password reset link" and has focus; in a run where the reloaded list no longer holds her, focus is on "Add student"; never on `<body>`

#### Scenario: web-teacher-students/R8-S21 Cancel before the reload after a locked address
- **GIVEN** the dialog opened from Anna's row, the request answered 409 `EMAIL_LOCKED` and the list that follows held
- **WHEN** the teacher presses "Cancel" and then the list answers with her `hasPassword` `true`
- **THEN** focus returns to her "Change email" and, when the answer removes that button, moves to her link button, now "Password reset link"
- **AND** when the teacher moved focus to another control meanwhile it stays there, when the answer no longer holds her focus moves to "Add student", when the reload fails the button and the focus stay, and focus is never on `<body>`

#### Scenario: web-teacher-students/R8-S22 The student is gone, from a row
- **GIVEN** the dialog opened from the row of "Boris Ivanov", between "Anna Smith" and "Carol White", and the request answered 404 `NOT_FOUND`
- **WHEN** the teacher presses "Save"
- **THEN** the dialog closes, his row leaves the list, the alert of R8-S11 is shown and focus is on the "Remove" of "Carol White"
- **AND** a box of another student stays

#### Scenario: web-teacher-students/R8-S23 Other failures from a row
- **GIVEN** the dialog opened from Anna's row, the request answered, in separate runs, 409 `EMAIL_TAKEN`, 409 `TARGET_ACCOUNT_DEACTIVATED` and 429 `RATE_LIMITED`
- **WHEN** the teacher presses "Save" and then "Cancel"
- **THEN** the field error of R8-S6 or the banner of R8-S8 or R8-S9 is shown in the dialog with the typed value kept, and no notice or link box appears
- **AND** after "Cancel" focus is on her "Change email"
