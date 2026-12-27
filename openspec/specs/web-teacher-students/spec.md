# web-teacher-students Specification

## Purpose
The teacher's Students page in the web client: listing the teacher's students, adding a student,
handing out a one-time set-password link for a student, removing a student, and the link to a
student's dictionary, in English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 Student list

`/teacher/students`, opened from the Students item (web-client R36) by teachers only, SHALL show a Students heading with count, "Add student" and a named table of one page (R11) of the teacher's students in the backend's order: name (badge: R1-S11), email, native language, time zone, row actions (R3, R5), a "Dictionary" link (R7), no status column. It SHALL cover loading, empty and load-error states, fit a phone screen and send a 401 to the session-ended flow (web-auth R6).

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

### Requirement: R2 Add a student

"Add student" SHALL open a modal dialog with name, email, time zone (the browser's zone preselected) and a required native language select, empty at first, with a hint. Nothing SHALL be sent until a language is chosen. On success the dialog SHALL close, the new student SHALL be first with a "Just added" badge and the link (R3) or notice (R6) SHALL be shown. On failure it SHALL stay open with the values; 409 `EMAIL_TAKEN`, `ALREADY_ENROLLED` and `STUDENT_EXISTS` each show their own banner.

#### Scenario: web-teacher-students/R2-S1 The teacher adds a student
- **GIVEN** a logged-in teacher on `/teacher/students`
- **WHEN** the teacher presses "Add student", enters a name, a new email, a time zone and a native language, and submits
- **THEN** `POST /api/teacher/students` carries name, email, `timeZone` and `nativeLanguage` (for example "de" for "German"), the dialog closes and the new student is the first row with a "Just added" badge beside the name
- **AND** the set-password link is shown in a full-span row immediately after that student
- **AND** focus is on the "Add student" button, and Tab from there reaches the new student's "Password reset link" button, then its "Remove" button, then the link box's field and then its Copy

#### Scenario: web-teacher-students/R2-S2 The dialog's starting state
- **GIVEN** the browser's time zone is "Europe/Moscow" and the backend lists the languages "de", "en" and "ru"
- **WHEN** the teacher opens the "Add student" dialog
- **THEN** the fields are Name, Email, Time zone and Native language in that order, the time zone select shows "Europe/Moscow" and offers "UTC", and the language select has no language selected and offers exactly "German", "English" and "Russian"
- **AND** the hint is shown under the language select and is part of its accessible description
- **AND** the Name and Email inputs have no `autocomplete` attribute and keyboard focus is on Name

#### Scenario: web-teacher-students/R2-S3 No language, no request
- **GIVEN** the dialog with a name, an email and a time zone filled in and no language chosen
- **WHEN** the teacher submits
- **THEN** no request is sent, the translated `languages.required` message is shown at the language select, the hint stays in the select's `aria-describedby` next to the error, and focus is on the select

#### Scenario: web-teacher-students/R2-S4 The language list does not load
- **GIVEN** loading the languages fails with a server error, and then succeeds
- **WHEN** the teacher opens the dialog, fills in the other fields and submits, and then presses "Try again"
- **THEN** a translated error with a "Try again" button is shown and no request is sent on submit, and after "Try again" the error is gone, the other values stay and the select offers the languages

#### Scenario: web-teacher-students/R2-S5 The backend rejects fields
- **GIVEN** the backend answers the add request with 400 `VALIDATION_FAILED` and `errors` `[{field: "nativeLanguage", code: "INVALID_FORMAT"}, {field: "email", code: "INVALID_FORMAT"}]`
- **WHEN** the teacher submits
- **THEN** the dialog stays open with the translated message under each named field, the entered values stay and focus is on the topmost invalid field

#### Scenario: web-teacher-students/R2-S6 Enrolment conflicts
- **GIVEN** the backend answers the add request, in separate runs, with 409 `EMAIL_TAKEN`, 409 `ALREADY_ENROLLED` and 409 `STUDENT_EXISTS`
- **WHEN** the teacher submits
- **THEN** the dialog stays open with an alert banner holding the translated message of that code, the entered values stay and focus is on the Name field, the first field (the refocus after the disabled submit button lost focus, `useRefocusAfterError` given the Name input's ref)
- **AND** the `ALREADY_ENROLLED` message says the student is already in the teacher's list, the `STUDENT_EXISTS` message says the email already belongs to a student with a password or another teacher and that they cannot be added here, and neither mentions a join link

#### Scenario: web-teacher-students/R2-S7 The form is not sent twice
- **GIVEN** an add request is in progress
- **WHEN** the teacher presses the submit button again (found by its busy label, `students.create.submitting`, web-client R29)
- **THEN** no second request is sent, the submit button and "Cancel" are disabled, the submit button has `aria-busy="true"` and Escape does not close the dialog

#### Scenario: web-teacher-students/R2-S8 Network failure on add
- **GIVEN** the add request fails without reaching the backend
- **WHEN** the teacher submits
- **THEN** the dialog stays open with the translated generic error, the entered values stay and the submit button works again

#### Scenario: web-teacher-students/R2-S9 Cancelling the dialog
- **GIVEN** the teacher opened the dialog and typed a name
- **WHEN** the teacher presses "Cancel", or presses Escape
- **THEN** the dialog closes, no request is sent and focus returns to "Add student"
- **AND** opening the dialog again shows an empty form

#### Scenario: web-teacher-students/R2-S10 The new student stays first until a reload
- **GIVEN** the backend returns the list sorted by name, with the new student "Zoe Young" last
- **WHEN** the teacher adds "Zoe Young"
- **THEN** "Zoe Young" is the first row with a neutral "Just added" badge (decorative check icon, Russian «Только что добавлен») in the name cell
- **AND** after the page is reloaded the list is in the backend's order without the badge

#### Scenario: web-teacher-students/R2-S11 An existing student without a teacher is assigned
- **GIVEN** the backend answers the add request with 201 and a link for an existing account whose stored name differs from the entered one, and the refreshed list holds the stored name
- **WHEN** the teacher submits
- **THEN** the dialog closes, the row with the stored name is shown first with the "Just added" badge and the link row, and no other message is shown

### Requirement: R3 Password link

Rows SHALL have a quiet "Password reset link" action requesting a link once; with `hasPassword` `false`: "Send invite again" (R3-S9). A link SHALL show once, as text in a row after its student, with Copy, Close, a note; one link or notice (R6); Close SHALL focus its issuer or "Add student". A link error SHALL show in its row, else above. Its next link press, "Remove", "Change email", saved address, add, resend's link, search or page change clears it; above, any link press (R3-S17, R3-S18).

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
- **AND** where another scenario says "Password reset link" for a student without a password, it means "Send invite again", and Tab counts add "Change email"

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
- **AND** in the second run, on a list of one page, Tab from "Add student" stops at the search field (R11) and then at Zoe's "Dictionary"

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

#### Scenario: web-teacher-students/R3-S15 A refused link request's alert stands in the student's row
- **GIVEN** "Anna Smith" and "Boris Ivanov" listed, and her link request is answered, in separate runs, 403, 409 `TARGET_ACCOUNT_DEACTIVATED`, 409 `LINK_CONFLICT`, 422 `EMAIL_NOT_DELIVERABLE`, 429, 500 and a network failure, in `en` and `ru`
- **WHEN** the teacher presses Anna's row action
- **THEN** exactly one alert with the translated message is shown in the full-span row directly after her row
- **AND** no alert is shown above the list

#### Scenario: web-teacher-students/R3-S16 The pressed button does not move when its alert appears
- **GIVEN** the running app at 1280 CSS px and, in a further run, at 360 CSS px, with three students, the link request of the second failing with 500, first with no alert shown before and then while the first row already shows one
- **WHEN** the teacher presses the second row's link button and the failure arrives
- **THEN** the alert appears below the second row, and the pressed button is within 1 CSS px of where it was on screen before the press
- **AND** the first row's alert stays where it was
- **AND** the same holds for "Send invite again" of a student without a password

#### Scenario: web-teacher-students/R3-S17 Another row's alert stays
- **GIVEN** Anna's row shows the alert of a failed link request
- **WHEN** the teacher presses Boris's link button, in separate runs answered with a link, a notice and a failure
- **THEN** Anna's alert stays in her row, while the request runs and after it ends
- **AND** after a failure each of the two rows shows its own alert
- **AND** pressing Anna's link button then removes her alert and leaves Boris's
- **AND** "Remove", "Change email", a saved address in "Wrong address?" and adding one or several students remove the alerts of all rows, as before (R5-S12, R8-S16, R10-S11)
- **AND** "Close" of a link box or notice and the list's "Try again" keep every alert

#### Scenario: web-teacher-students/R3-S18 An alert without its row stands above the list
- **GIVEN** Anna's link request is answered, in separate runs, 404 `NOT_FOUND`, and 409 `TARGET_ACCOUNT_DEACTIVATED` with a reload that no longer lists her
- **WHEN** the answer and the reload arrive
- **THEN** the alert is shown above the list
- **AND** a 404 alert is above the list at once, also while her row is still shown and when the reload fails
- **AND** pressing another row's link button removes it
- **AND** in a further run where a reload drops two rows that show alerts, only the latest of the two is shown above the list; the older one stands in its row if that row is listed again, and a press that removes the latest does not bring the older one above the list

#### Scenario: web-teacher-students/R3-S19 The alert stands above the row's link box or notice
- **GIVEN** Anna's link box is shown after her row, and in a second run her notice (R6)
- **WHEN** her link button is pressed and fails with 500
- **THEN** the follow row after her row holds the alert first and the box or notice below it, both kept in that order for reading and Tab
- **AND** the box or notice is unchanged, and no second follow row is added

#### Scenario: web-teacher-students/R3-S20 Focus after a refused link request
- **GIVEN** a row action fails, in separate runs, with 403, 409, 422, 429, 500, a network failure and 404, and with 409 `TARGET_ACCOUNT_DEACTIVATED` and 500 whose reload no longer lists the student
- **WHEN** the answer arrives, with focus lost while the button was disabled
- **THEN** focus is on the pressed button while the row stays, and on "Add student" once a reload has dropped the row, after any of these failures, when focus was lost or still on the pressed button
- **AND** focus never ends on `<body>`, and in a 404 run where the reload fails and the row stays it is on the pressed button
- **AND** in a further run where the teacher moved focus to another control while the request ran, that control keeps it

#### Scenario: web-teacher-students/R3-S21 A row alert fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, a student with a long name and no password whose row shows the deactivated-account alert, and in a second run an alert above her link box
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the alert wraps and no text is cut
- **AND** the alert touches no button or box

#### Scenario: web-teacher-students/R3-S22 Send again keeps the row's alert
- **GIVEN** Anna's row shows the alert of a failed link request above her mailed-link notice (R3-S19), with no message above the list
- **WHEN** the teacher presses the notice's "Send again", and in further runs its "Try again", answered 202, 429 and 500
- **THEN** the alert stays in her row, while the request runs and after it ends, so the pressed button does not move
- **AND** in a run answered 201 `{link}`, the link box replaces the notice and the alert is gone
- **AND** in a run with a 404 alert above the list, the press removes that alert

### Requirement: R4 Join link

`/teacher/students` SHALL have a quiet "Join link" button in the page header that opens and closes an inline panel, closed on arrival, which loads the teacher's link (student-enrolment R8) at each opening. The panel SHALL show the link with its expiry, "Copy", "Replace link" and "Turn off", or "Create link" when there is no link (an expired link counts as none). "Replace link" SHALL need no confirmation, "Turn off" SHALL be confirmed in a dialog.

#### Scenario: web-teacher-students/R4-S1 The header button opens and closes the panel
- **GIVEN** a teacher opens `/teacher/students`, in `en` and in `ru`
- **WHEN** the page is rendered, then "Join link" is pressed twice
- **THEN** the header shows "Join link" (quiet, `link` icon), then "Add several" (quiet, R9) and then "Add student" (the only primary button), in this Tab order, and the panel is absent with `aria-expanded="false"` on "Join link"
- **AND** after the first press the panel is shown, `aria-expanded="true"` and `aria-controls` names the panel, and after the second press the panel is gone and focus is on "Join link"
- **AND** no request for the link was sent before the first press, and each opening sends one request
- **AND** while a request of the panel runs (load, create, replace or turn off) "Join link" is disabled (R4-S13)

#### Scenario: web-teacher-students/R4-S2 Loading, then no link
- **GIVEN** `GET /api/teacher/join-link` answers 200 with no link, and the answer is held
- **WHEN** the teacher presses "Join link"
- **THEN** the panel shows the text "Loading…" until the answer arrives, and then shows a muted text that there is no active link and what to do, with "Create link" as its only button, which is primary

#### Scenario: web-teacher-students/R4-S3 Creating the first link
- **GIVEN** the panel is open with no link, and `POST /api/teacher/join-link` answers 200 with a link and an expiry
- **WHEN** the teacher presses "Create link"
- **THEN** exactly one request is sent and, while it runs, the button shows its busy label ("Creating…", Russian «Создание…») with `aria-busy="true"`
- **AND** then the link is shown in the panel as in R4-S4, focus is on the link field (its label and value are read) and a success status "The join link is created." (Russian «Ссылка для присоединения создана.») is shown below the buttons

#### Scenario: web-teacher-students/R4-S4 An active link is shown as text with its expiry
- **GIVEN** the backend answers 200 with the link `https://teachdash.test/join#token=abc` and an expiry of 2026-12-17T14:05:00Z, and the browser zone is `Europe/Berlin`
- **WHEN** the teacher opens the panel in `en` and in `ru`
- **THEN** the link is in a labelled, selectable, read-only field and no element with role `link` holds it
- **AND** a note says that the link works until the expiry written with `Intl.DateTimeFormat` with `dateStyle: 'long'` and `timeStyle: 'short'` for the interface language in the browser's time zone, with no time zone option (for example "December 17, 2026 at 3:05 PM" in English and «17 декабря 2026 г. в 15:05» in Russian; a test compares the note with the formatter's own output, not with a typed string), that anyone with the link can sign up as the teacher's student and that a replacement stops this link
- **AND** the panel shows "Copy" as the primary button, then "Replace link" and "Turn off" as secondary buttons, no "Close" button and no text that the link is shown only once

#### Scenario: web-teacher-students/R4-S5 An expired or disabled link is shown as no link
- **GIVEN** the backend answers 200 with no link and no expiry (the link expired or was turned off elsewhere)
- **WHEN** the teacher opens the panel
- **THEN** the no-link state of R4-S2 is shown and no expiry or empty field is shown

#### Scenario: web-teacher-students/R4-S6 Copy puts the link on the clipboard
- **GIVEN** the panel shows a link
- **WHEN** the teacher presses "Copy"
- **THEN** the clipboard holds the full link and a translated "Copied." success status is shown below the buttons
- **AND** if the browser refuses clipboard access, a neutral status asks the teacher to copy by hand and the field has focus with the whole text selected

#### Scenario: web-teacher-students/R4-S7 Replacing the link needs no confirmation
- **GIVEN** the panel shows a link L1, and `POST /api/teacher/join-link` answers 200 with a link L2
- **WHEN** the teacher presses "Replace link"
- **THEN** no dialog opens, exactly one request is sent, and while it runs the button shows its busy label ("Replacing…", Russian «Замена…») with `aria-busy="true"` and every button in the panel is disabled
- **AND** then the field holds L2, a success status says that the link was replaced and the previous link no longer works, and focus stays on "Replace link"
- **AND** the note that a replacement stops the old link was visible next to the buttons before the press

#### Scenario: web-teacher-students/R4-S8 Turning off asks first and keeping is the safe choice
- **GIVEN** the panel shows a link
- **WHEN** the teacher presses "Turn off"
- **THEN** a dialog opens that says nobody can join with the link any more, students already in the list stay and a new link can be created, with "Keep link" first and a danger "Turn off link" second, and focus on "Keep link"
- **AND** pressing "Keep link" or Escape closes the dialog without a request, leaves the link as it was and returns focus to "Turn off"

#### Scenario: web-teacher-students/R4-S9 Turning off disables the link
- **GIVEN** the dialog of R4-S8 is open and `DELETE /api/teacher/join-link` answers 204
- **WHEN** the teacher presses "Turn off link"
- **THEN** exactly one request is sent and, while it runs, the button shows its busy label ("Turning off…", Russian «Отключение…») with `aria-busy="true"`, "Keep link" is disabled and Escape is ignored
- **AND** then the dialog closes, the panel shows the no-link state with a neutral status that the join link is turned off, and focus is on "Create link"

#### Scenario: web-teacher-students/R4-S10 Failures are reported where they happen
- **GIVEN** the panel is open
- **WHEN** loading the link fails, in a second run "Create link" or "Replace link" fails, and in a third run "Turn off link" fails
- **THEN** a failed load shows an alert with `students.joinLink.loadFailed` and a secondary "Try again" in the panel, and the retry loads again
- **AND** until the retry is answered the alert and the same "Try again" stay and "Loading…" is not shown; the button keeps focus, has `aria-disabled="true"` and no native `disabled`, and further presses send no request
- **AND** a failed create or replace shows the translated message of the error code as an alert in the panel, the buttons are enabled again, focus stays on the pressed button and the old link, if any, is still shown
- **AND** a failed turn off shows the translated message as an alert in the open dialog, the dialog stays open and "Turn off link" and "Keep link" are enabled again
- **AND** a 401 in any of these goes to the session-ended flow (web-auth R6)
- **AND** after "Try again" focus stays on the same "Try again" when the load fails again, unless the teacher moved focus to another control meanwhile, which then keeps it; when the teacher has not moved focus meanwhile, it moves to the link field when a link loads and to "Create link" when there is no link

#### Scenario: web-teacher-students/R4-S11 The panel and the password-link box do not disturb each other
- **GIVEN** the panel shows a link and a student's "Password reset link" action has issued a link row
- **WHEN** the teacher uses either of them, then closes the panel
- **THEN** each keeps its own content, "Close" on the password-link row (R3-S5) still returns focus to its issuing action, and the one-time note of R3-S3 is still shown there and never in the join-link panel

#### Scenario: web-teacher-students/R4-S12 The panel fits a phone and a long Russian text
- **GIVEN** `/teacher/students` at 360 CSS pixels, in `en` and in `ru`, with the panel open and a link shown
- **WHEN** the page is measured
- **THEN** the header buttons wrap under the title without overlap, the panel is as wide as the page minus `--space-group` on each side, the link field scrolls inside itself, the buttons wrap onto more lines and keep their full labels, and the document has no horizontal scrolling

#### Scenario: web-teacher-students/R4-S13 The header button is disabled while a request runs
- **GIVEN** the panel is open and a request of the panel is held, in separate runs for the load, "Create link", "Replace link" and "Turn off link"
- **WHEN** the request runs and the teacher tries to press "Join link"
- **THEN** "Join link" is disabled, the panel stays open with its busy button, and no second request (no GET while a POST runs) is sent
- **AND** when the answer arrives it is shown in the panel and "Join link" is enabled again

#### Scenario: web-teacher-students/R4-S14 The focused link field shows the start of the link
- **GIVEN** a link longer than its field, on desktop and phone widths, in one run with the panel open and no link, and in a second run after a failed load
- **WHEN** the teacher presses "Create link", or "Try again" and the link loads with focus not moved meanwhile
- **THEN** the link field has focus with a caret, and no selected text, at position 0
- **AND** the field is not scrolled sideways, so the link is read from its first character

#### Scenario: web-teacher-students/R4-S15 One status element holds the panel's messages
- **GIVEN** the panel is opened and the load is held
- **WHEN** the link loads as none, then the teacher presses "Create link", then "Replace link", then turns the link off
- **THEN** one empty status element is in the panel's box while it loads
- **AND** the same element, in the same box, then holds the "created", the "replaced" and the "off" message in turn, through the changes from no link to a link and back
- **AND** focus is as in R4-S3, R4-S7 and R4-S9

#### Scenario: web-teacher-students/R4-S16 A message after an error alert uses the same status element
- **GIVEN** the panel shows the error alert of a failed "Create link" in one run, and of a failed "Replace link" in a second run
- **WHEN** the teacher presses "Create link" again and it succeeds, or in the second run turns the link off
- **THEN** the alert is gone and the "created" or "off" message is in the status element that was in the panel's box before the press
- **AND** while the alert was shown, that status element was empty

#### Scenario: web-teacher-students/R4-S17 After a failed copy the link is selected and read from its start
- **GIVEN** the panel shows a link longer than its field and the browser refuses clipboard access
- **WHEN** the teacher presses "Copy"
- **THEN** the field has focus with the whole link selected, from its first to its last character
- **AND** the field is not scrolled sideways, so the start of the link is visible

#### Scenario: web-teacher-students/R4-S18 The panel keeps one height from loading to no link
- **GIVEN** `/teacher/students` with a student in the list, at 1280 and at 360 CSS pixels, in `en` and in `ru`, and the answer to the load of the link held
- **WHEN** the teacher presses "Join link", the load fails, the teacher presses "Try again" with the answer held, and the retry then answers with no link
- **THEN** the panel has the same height while loading, on the load error, during the retry and with no link
- **AND** this holds at every opening until a create, replace or turn off
- **AND** the students table below the panel is at the same place in all four states
- **AND** on the load error "Try again" can be pressed

#### Scenario: web-teacher-students/R4-S19 A retried load leaves focus where the teacher moved it
- **GIVEN** the load of the link failed and the answer to the retried load is held, answering with a link in one run and with no link in a second
- **WHEN** the teacher presses "Try again", moves focus to "Add student" in the page header while the request runs, and the answer then arrives
- **THEN** focus stays on "Add student"
- **AND** the panel shows the link in the first run and "Create link" in the second

### Requirement: R5 Remove a student

Each student row SHALL also have a quiet "Remove" action, after "Password reset link", whose accessible name includes the student's name. It SHALL open a confirmation dialog that says what is deleted. Only a confirmed removal SHALL send `DELETE /api/teacher/students/{id}`, then drop the row and the student's link box, report the result and keep keyboard focus on the page. A 404 SHALL count as already removed; any other failure except a 401 (web-auth R6) SHALL stay in the dialog.

#### Scenario: web-teacher-students/R5-S1 The row action names the student
- **GIVEN** "Anna Smith" (with a password) and "Boris Ivanov" (without one) in the list
- **WHEN** `/teacher/students` is rendered in English and in Russian
- **THEN** each row has, after "Password reset link", a button with the `trash` icon (decorative) and the visible text "Remove" (Russian «Удалить из списка»), in the same quiet look as "Password reset link"
- **AND** the accessible names are "Remove: Anna Smith" and "Remove: Boris Ivanov" (Russian «Удалить из списка: Anna Smith»)

#### Scenario: web-teacher-students/R5-S2 The dialog says what is deleted and keeping is the safe choice
- **GIVEN** "Anna Smith" in the list, in English and, in a second run, in Russian
- **WHEN** the teacher presses her "Remove"
- **THEN** a modal dialog opens with the title "Remove Anna Smith?" (Russian «Удалить из списка: Anna Smith?») and no request is sent
- **AND** its text is "The student is removed from your list. Their course assignments, lesson access and answers, with their answer files, are deleted. If the student joins you again, none of the deleted data comes back. The student's account is not deleted."
- **AND** in Russian it is «Ученик будет удалён из вашего списка. Его прикрепления к курсам, доступ к урокам и ответы вместе с файлами ответов будут удалены. Если ученик снова присоединится к вам, ничего из удалённого не вернётся. Учётная запись ученика не удаляется.»
- **AND** the footer has "Keep student" («Оставить ученика») first, with the focus, and then the danger button "Remove student" («Удалить из списка»), the only danger button

#### Scenario: web-teacher-students/R5-S3 Cancelling sends nothing
- **GIVEN** the dialog for "Anna Smith" is open
- **WHEN** the teacher presses "Keep student", in a second run Escape, and in a third run the dialog's "Close"
- **THEN** the dialog closes, no `DELETE` is sent, her row stays and focus is on her "Remove"

#### Scenario: web-teacher-students/R5-S4 Confirming removes the student
- **GIVEN** "Anna Smith" and "Boris Ivanov" are listed, the dialog for "Anna Smith" is open, `DELETE` answers 204 and the next list request is held
- **WHEN** the teacher presses "Remove student"
- **THEN** exactly one `DELETE /api/teacher/students/{id}` with her id is sent, the dialog closes and, before the list answers, her row is gone and the count is 1
- **AND** a success message says "Anna Smith is removed from your students." (Russian «Ученик удалён из списка: Anna Smith.»)
- **AND** the list is requested again

#### Scenario: web-teacher-students/R5-S5 Focus after a removal
- **GIVEN** the students "Anna Smith", "Boris Ivanov" and "Carol White", in this order, and `DELETE` answers 204
- **WHEN** the teacher removes "Boris Ivanov", then "Carol White" (now the last row), then "Anna Smith" (the only student)
- **THEN** after the first removal focus is on the "Remove" of "Carol White" (the next row as displayed), after the second on the "Remove" of "Anna Smith" (the previous row, there being no next one)
- **AND** after the third the count is 0, the "no students yet" message is shown under the success message, there is no table and focus is on "Add student"
- **AND** in a second run "Zoe Young", just added and therefore shown first although the backend lists her last, is removed: focus is on the "Remove" of the row shown second, "Anna Smith"
- **AND** focus is never left on the page body

#### Scenario: web-teacher-students/R5-S6 The list fails to reload after a removal
- **GIVEN** `DELETE` answers 204 and the list request after it fails
- **WHEN** the teacher confirms the removal of "Anna Smith"
- **THEN** her row stays gone and the success message is shown together with the "The students could not be loaded." alert and "Try again"
- **AND** pressing "Try again" with a working list shows the list without the alert

#### Scenario: web-teacher-students/R5-S7 Only the removed student's link box closes
- **GIVEN** a password link for "Anna Smith" is shown; in a second run it is a link for a student just added, shown with the "Just added" badge; in a third run it is a link for "Boris Ivanov"
- **WHEN** the teacher removes "Anna Smith" (in the second run, the added student)
- **THEN** in the first two runs the link box is gone, also above the table, and in the third run the link of "Boris Ivanov" stays after his row

#### Scenario: web-teacher-students/R5-S8 The student was already removed
- **GIVEN** the dialog for "Anna Smith" is open with her link box shown behind it, and `DELETE` answers 404 `NOT_FOUND`
- **WHEN** the teacher presses "Remove student"
- **THEN** the dialog closes, her row and link box are gone, focus moves as in R5-S5 and the list is requested again
- **AND** an alert on the page says "This student is no longer in your list. The list has been updated." (Russian «Этого ученика больше нет в списке. Список обновлён.») and no success message is shown

#### Scenario: web-teacher-students/R5-S9 A failure stays in the dialog and can be retried
- **GIVEN** the dialog for "Anna Smith" is open and `DELETE` fails: without reaching the backend, in a second run with 500, in a third with 403 `CSRF_INVALID`
- **WHEN** the teacher presses "Remove student"
- **THEN** the dialog stays open with the translated message of the failure as an alert inside it, focus is on "Remove student", all its buttons are enabled and her row stays
- **AND** pressing "Remove student" again sends one more `DELETE`: a 204 ends as R5-S4, and a 404 (the first request had removed her) as R5-S8
- **AND** in a fourth run, where the first `DELETE` answers 401, instead the login page is shown with the translated "your session has ended" message and no error is shown in the dialog

#### Scenario: web-teacher-students/R5-S10 The request is sent once and the dialog stays while it runs
- **GIVEN** the dialog is open, in English and in Russian, and the answer to `DELETE` is held
- **WHEN** the teacher presses "Remove student", then presses it again and presses Escape twice
- **THEN** the button shows its busy label "Removing…" (Russian «Удаление…») with `aria-busy="true"` and is disabled, "Keep student" and "Close" are disabled, the dialog stays open and only one `DELETE` was sent

#### Scenario: web-teacher-students/R5-S11 Remove is disabled while a link request runs
- **GIVEN** the answer to a "Password reset link" request is held
- **WHEN** the teacher tries to press any row's "Remove"
- **THEN** every "Remove" is disabled, none shows a busy label and no dialog opens
- **AND** after the answer every "Remove" is enabled again

#### Scenario: web-teacher-students/R5-S12 Old messages are cleared
- **GIVEN** a removal message, or the alert of a link request refused with 404 `NOT_FOUND`, is shown above the list
- **WHEN** the teacher, in separate runs, presses a "Remove", presses a "Password reset link", or adds a student
- **THEN** the old message is gone

#### Scenario: web-teacher-students/R5-S13 Removal fits a phone screen
- **GIVEN** a student with a name of more than 100 characters including one unbroken word of 40, a 40-character email and the time zone "America/Argentina/ComodRivadavia"
- **WHEN** `/teacher/students` is shown 360 CSS px wide in English and Russian, and that student's "Remove" is pressed
- **THEN** neither the page nor the dialog has horizontal scroll, both row actions and the "Dictionary" link are visible with icon and word, and the dialog's title and both buttons can be reached, scrolling inside the dialog if needed

### Requirement: R7 Dictionary link

Each student row SHALL have a "Dictionary" link to `/teacher/students/{studentId}/vocabulary`, first among its actions, with the `book` icon and a name that includes the student's name. It is navigation and SHALL stay enabled while the row's buttons are disabled. A scenario of this capability that counts a row's Tab stops SHALL include it before "Password reset link"; one that says "row actions" are disabled means the row's buttons.

#### Scenario: web-teacher-students/R7-S1 The link names the student
- **GIVEN** students "Anna Smith" and "Boris Ivanov"
- **WHEN** `/teacher/students` is shown in `en` and in `ru`
- **THEN** each row has, before "Password reset link", an element with role `link` with the decorative `book` icon and the visible text "Dictionary" (Russian «Словарь»), named "Dictionary: Anna Smith" and "Dictionary: Boris Ivanov" (Russian «Словарь: Anna Smith»), with the address `/teacher/students/{studentId}/vocabulary` of that student, in the look of the other row actions

#### Scenario: web-teacher-students/R7-S2 It opens the dictionary
- **GIVEN** the students page
- **WHEN** the teacher activates "Dictionary: Anna Smith", and in a second run clicks it with Ctrl or Meta
- **THEN** her dictionary opens without a reload, its h1 "Dictionary for Anna Smith" focused, and Back returns to the list
- **AND** in the second run the browser opens it in a new tab and the list stays

#### Scenario: web-teacher-students/R7-S3 Its place in the Tab order
- **GIVEN** the teacher has just added "Zoe Young", with focus on "Add student", and a student with homework on review
- **WHEN** the teacher presses Tab
- **THEN** on a list of one page the stops are the search field (R11), Zoe's "Dictionary", her "Password reset link", her "Remove", the link box's field and then its Copy
- **AND** in the other student's row the count links come first, then "Dictionary", "Password reset link" and "Remove"

#### Scenario: web-teacher-students/R7-S4 It stays enabled during a link request
- **GIVEN** the answer to "Anna Smith"'s "Password reset link" request is held
- **WHEN** the teacher looks at the rows
- **THEN** every "Password reset link" and "Remove" is disabled and every "Dictionary" link keeps its address, has no `aria-disabled` and can be reached by Tab

#### Scenario: web-teacher-students/R7-S5 The rows fit a phone screen
- **GIVEN** a student with a long name, homework count links and a 40-character email
- **WHEN** `/teacher/students` is shown 360 CSS px wide in `en` and `ru`
- **THEN** all three actions are visible with icon and word, wrapping when needed, and the page has no horizontal scroll

### Requirement: R6 Mailed-link notice

An answer with `mailedTo` and no usable link, to "Add student" or "Password reset link", SHALL show a notice in the place of the R3 link box: the link is on its way to the address and works once within 7 days, with "Send again", "Wrong address?" (R8) and "Close". Send again SHALL repeat the reset link and keep one notice, its failures inside it. Close SHALL restore focus as R3. A usable link SHALL win over `mailedTo`. 429 and 422 `EMAIL_NOT_DELIVERABLE` SHALL show their translated message.

#### Scenario: web-teacher-students/R6-S1 The notice says where the link went
- **GIVEN** a mail-mode answer `{mailedTo: "anna@example.com"}` to "Add student" and to a row's "Password reset link" (R6-S2, R6-S3), in `en` and in a second run in `ru`
- **WHEN** the notice is shown
- **THEN** it reads "A link is on its way to anna@example.com. It works once within 7 days and replaces any earlier link."; in `ru` «Ссылка отправляется на anna@example.com. Она действует один раз в течение 7 дней и заменяет любую предыдущую ссылку.», with a non-breaking space in «в течение 7 дней»
- **AND** it has the buttons "Send again" («Отправить ещё раз»), "Wrong address?" («Неверный адрес?», R8) and "Close" («Закрыть») in this order, all secondary and none primary, and no link text, no link field, no "Copy" and no note of R3-S3
- **AND** it is a box of the same look and width as the R3 link box, and its text comes from the translation resources

#### Scenario: web-teacher-students/R6-S2 The notice after Add student
- **GIVEN** `POST /api/teacher/students` is answered 201 `{id, mailedTo: "anna@example.com"}` and the list that follows holds the new student
- **WHEN** the teacher submits the "Add student" dialog
- **THEN** the dialog closes, the new student is the first row with the "Just added" badge and the notice is shown in a full-span row immediately after that row, with the "Just added" badge kept (R2-S10)
- **AND** focus is on the "Add student" button and the notice takes no focus
- **AND** Tab from "Add student" reaches the new student's "Password reset link", then its "Remove", then "Send again", then "Wrong address?", then "Close"
- **AND** while the list reload is still running the notice is shown above the list and moves into the row when the list answers (R6-S18)

#### Scenario: web-teacher-students/R6-S3 The notice after Password reset link
- **GIVEN** the list holds "Anna Smith", "Boris Ivanov" and "Carol White", and `POST /api/teacher/students/{id}/reset-link` is answered 202 `{mailedTo: "boris@example.com"}`
- **WHEN** the teacher presses the row action of "Boris Ivanov"
- **THEN** exactly one request is sent and the notice is shown in a full-span row immediately after his row, without a "Just added" badge
- **AND** while the request runs his button shows its busy label (`students.resetLink.busy`) with `aria-busy="true"` and every row action is disabled, as in R3-S2
- **AND** after the notice appears focus is still on his "Password reset link" button, and Tab reaches his "Remove", then "Send again", then "Wrong address?", then "Close"
- **AND** while any row action runs, the "Send again" and "Wrong address?" of a notice shown for another student (Anna) are natively disabled and become enabled when the request ends, and "Add student" and "Join link" stay enabled

#### Scenario: web-teacher-students/R6-S4 Closing the notice of a row action
- **GIVEN** the notice of a "Password reset link" press is shown and its row action is still available
- **WHEN** the teacher presses "Close"
- **THEN** the notice is gone and focus returns to the issuing "Password reset link" button
- **AND** when the issuing action is absent or disabled, focus goes to "Add student"
- **AND** the address and the text of the notice are on the page nowhere else and in neither `localStorage` nor `sessionStorage`, and the announcement of R6-S20 is cleared

#### Scenario: web-teacher-students/R6-S5 Closing the notice of Add student
- **GIVEN** the notice of an added student is shown
- **WHEN** the teacher presses "Close"
- **THEN** the notice is gone, the new student's row stays with its "Just added" badge and focus goes to "Add student"
- **AND** the address and the text of the notice are on the page nowhere else and in neither `localStorage` nor `sessionStorage`

#### Scenario: web-teacher-students/R6-S6 A new notice or link replaces the old one
- **GIVEN** the notice for "Anna Smith" is shown after her row
- **WHEN** the teacher presses the row action of "Boris Ivanov" and gets a notice, and in a second run gets a link
- **THEN** the notice or link for "Boris Ivanov" is shown after his row and nothing is left after "Anna Smith"
- **AND** only one box (notice or link) is on the page at any time
- **AND** a notice for the same student answered by her own row action is shown once, in the same place

#### Scenario: web-teacher-students/R6-S7 A notice replaces a link box
- **GIVEN** the link box of "Anna Smith" is shown after her row, and the row action of "Boris Ivanov" is answered 202 `{mailedTo}`
- **WHEN** the teacher presses it
- **THEN** the link box is gone, the notice for "Boris Ivanov" is shown after his row, and focus stays on the pressed "Password reset link" button
- **AND** the copy status of the old link box is not carried over

#### Scenario: web-teacher-students/R6-S8 A link box replaces a notice
- **GIVEN** the notice for "Anna Smith" is shown after her row, and the row action of "Boris Ivanov" is answered with a link, and in a second run her own row action is answered with a link
- **WHEN** the teacher presses that row action
- **THEN** the notice is gone and the R3 link box is shown after the pressed student's row, with its note, Copy and Close
- **AND** focus stays on the pressed "Password reset link" button, and the announcement of R6-S20 is cleared

#### Scenario: web-teacher-students/R6-S9 Send again repeats the reset-link request
- **GIVEN** the notice for "Anna Smith" is shown and the reset-link request is held
- **WHEN** the teacher presses "Send again", then presses it again
- **THEN** exactly one reset-link request for her is sent, the same call as her row action (R3), and no other endpoint
- **AND** while it runs "Send again" is natively disabled, has `aria-busy="true"` and reads "Sending…" («Отправка…»), its width does not change, it shows no spinner, "Close" stays enabled, and every row action, her "Password reset link" and every "Remove" included, is disabled and keeps its own label
- **AND** her "Password reset link" does not show its busy label, and the list's own `aria-busy` while it reloads is not affected
- **AND** after the answer the list loads again, as after any link press

#### Scenario: web-teacher-students/R6-S10 A successful resend keeps one notice and says so
- **GIVEN** the notice for "Anna Smith" is shown with focus on "Send again"
- **WHEN** the request is answered 202 `{mailedTo}`, and then, in a second press, again
- **THEN** one notice is shown, the same element, with the status "The link was sent again." («Ссылка отправлена ещё раз.») below the buttons, shown and announced again after the second press (the text is cleared and set again)
- **AND** "Send again" is enabled again and has focus, unless the teacher moved focus to another control while the request ran, which then keeps it
- **AND** an error banner from an earlier failure is gone

#### Scenario: web-teacher-students/R6-S11 A rate-limited resend
- **GIVEN** the notice is shown and the backend answers the resend request 429 `RATE_LIMITED`
- **WHEN** the teacher presses "Send again"
- **THEN** the translated rate-limit message ("Too many requests. Try again in a few minutes.") is shown as an alert inside the notice, below the buttons, with no "Try again" button, and the page's alert place above the list stays empty
- **AND** "Send again" and "Close" are enabled and focus is on "Send again"
- **AND** the notice is still shown, and pressing "Send again" again sends a new request and clears the alert

#### Scenario: web-teacher-students/R6-S12 Another resend error has Try again
- **GIVEN** the notice is shown and the resend request fails with 500 `INTERNAL_ERROR`, and in a second run with a network failure
- **WHEN** the teacher presses "Send again"
- **THEN** a translated error banner (an alert) with a "Try again" button is shown inside the notice, below the buttons, the notice stays and the page's alert place above the list stays empty
- **AND** pressing "Try again" repeats the resend; while it runs the button is `aria-disabled="true"`, not natively disabled, keeps focus and ignores presses
- **AND** after a successful retry the banner and "Try again" are gone, the success status of R6-S10 is shown and focus is on "Send again"

#### Scenario: web-teacher-students/R6-S13 A resend to a removed or deactivated student offers no retry
- **GIVEN** the notice for "Anna Smith" is shown and the resend request is answered 404 `NOT_FOUND`, and in a second run 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the teacher presses "Send again"
- **THEN** the translated error of that code is shown as an alert inside the notice, below the buttons, with no "Try again" button, and "Send again" and "Wrong address?" are removed (R6-S25), so only "Close" remains
- **AND** the list loads again, and focus is on "Close"
- **AND** when the reload no longer lists the student (and likewise when another session removed her and the reload of R6-S9 drops her row), the notice with its final error stays, above the list, with "Close" only, and focus stays on "Close"

#### Scenario: web-teacher-students/R6-S14 A resend answered with a link
- **GIVEN** the notice for "Anna Smith" is shown and the resend request is answered 201 `{link}` with a usable link
- **WHEN** the teacher presses "Send again"
- **THEN** the notice is replaced by the R3 link box for her (the link wins, R6-S22), with no "sent again" line
- **AND** the link field takes focus once, when the box first appears, if focus was in the notice or on `<body>` when the answer arrived, and when the teacher had moved focus to another control meanwhile, that control keeps it
- **AND** the announcement of R6-S20 is cleared

#### Scenario: web-teacher-students/R6-S15 A resend answer of another shape
- **GIVEN** the notice for "Anna Smith" is shown and the resend request is answered 202 with neither a usable link nor a usable `mailedTo`, and in a second run with a body that is not JSON
- **WHEN** the teacher presses "Send again"
- **THEN** the translated generic error is shown as an alert inside the notice with "Try again", and "Send again" and "Close" stay
- **AND** the page's alert place above the list stays empty

#### Scenario: web-teacher-students/R6-S16 A resend answered after the notice is gone is ignored
- **GIVEN** the teacher pressed "Send again" for Anna and the request is held, then in separate runs pressed "Close" (still enabled), or added a student whose answer brought a link or a notice of its own that replaced hers (the row actions are disabled meanwhile, R6-S9)
- **WHEN** the held request answers 202, in further runs 429, a failure, or 201 with a link
- **THEN** Anna's notice does not come back, no message and no alert is shown, nothing replaces what is shown now, and focus stays where it was
- **AND** after "Close" focus is on "Add student" (the issuer is disabled while the resend runs), and after the late answer it still is
- **AND** the list still loads again

#### Scenario: web-teacher-students/R6-S17 Removing the student closes the notice
- **GIVEN** the notice for "Anna Smith" is shown after her row, in a second run it is the notice of a student just added, and in a third run the notice is for "Boris Ivanov"
- **WHEN** the teacher removes "Anna Smith" (in the second run, the added student) and confirms
- **THEN** in the first two runs the notice is gone and its announcement is cleared, and in the third run the notice of "Boris Ivanov" stays after his row
- **AND** focus follows R5-S5 and never rests on `<body>`

#### Scenario: web-teacher-students/R6-S18 The notice stays when the list fails to reload
- **GIVEN** the add request succeeds with `{id, mailedTo}`, loading the list again fails, "Send again" is pressed and its request is held, and in further runs the notice shows an error with "Try again" or the "sent again" line, with focus on "Send again"
- **WHEN** loading the list again fails, and then the teacher presses the list's "Try again" and the list loads
- **THEN** the notice is shown above the list with the student's name still known, together with the list's error and its "Try again" (as R3-S8), and after the successful retry it moves into the new student's row
- **AND** the busy state, the error, the "sent again" line and focus on "Send again" are kept, the notice is not remounted, and the answer of the held request lands in the notice

#### Scenario: web-teacher-students/R6-S19 The join-link panel and the notice do not disturb each other
- **GIVEN** the join-link panel shows a link (R4) and the notice of a "Password reset link" press is shown
- **WHEN** the teacher uses either of them, then closes the panel, and in another run presses "Close" of the notice
- **THEN** each keeps its own content, "Close" of the notice returns focus to its issuing action (R6-S4) and not to "Join link", and the one-time note of R3-S3 is shown nowhere in the notice or the panel
- **AND** closing the panel does not close the notice

#### Scenario: web-teacher-students/R6-S20 The notice is announced once
- **GIVEN** the page has loaded, and a status region for the notice exists at page level, rendered with the page and outside the notice, before any notice is shown
- **WHEN** a mail-mode answer shows the notice
- **THEN** that region gains "A link is on its way to anna@example.com." («Ссылка отправляется на anna@example.com.»), once, and the visible sentence of the notice is not a live region
- **AND** the removal message of R5, a failed list load and the page's alert place do not clear or repeat it
- **AND** pressing "Close" clears the region's text, and a second notice with the same text (the same row action pressed again) is announced again, because the text is cleared and set again

#### Scenario: web-teacher-students/R6-S21 The notice fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the notice shown with an email of 200 characters, then in the states of Send again busy, sent again, 429, a generic error with "Try again" and the final error of R6-S13
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the box fits the row's width, the email wraps and no text is cut
- **AND** the buttons and the banners do not touch the box edge or each other, and wrap onto a second line when the label is long

#### Scenario: web-teacher-students/R6-S22 A link wins over mailedTo, and neither is still an error
- **GIVEN** an answer to "Add student" or a row action with both a usable link and `mailedTo`, and in a second run an answer with neither
- **WHEN** the teacher acts
- **THEN** with both, the link is shown as R3 and no notice appears
- **AND** with neither, the generic error is shown as before: in the dialog for "Add student" (R2-S8) and as the alert in the student's row for a row action (R3-S15), and no notice appears
- **AND** a usable link and a usable `mailedTo` are non-empty strings; in further runs the link or `mailedTo` is an empty string, a number, `null` or an object, and counts as absent, so with `mailedTo` usable and no usable link the notice is shown and with neither the generic error is shown

#### Scenario: web-teacher-students/R6-S23 Rate limit on the first action
- **GIVEN** `POST /api/teacher/students` is answered 429 `RATE_LIMITED`, and in a second run the reset-link request of a row action is
- **WHEN** the teacher submits the dialog, and presses the row action
- **THEN** the dialog stays open with the entered values and an alert banner "Too many requests. Try again in a few minutes." above its buttons, and in the second run the same message is shown as an alert in the student's row (R3-S15), the list is not hidden and no notice is shown
- **AND** the message is the translated `errors.RATE_LIMITED` in `en` and in `ru`

#### Scenario: web-teacher-students/R6-S24 An address that cannot receive mail
- **GIVEN** `POST /api/teacher/students`, the reset-link request of a row action and the resend request of a notice are answered, in separate runs, 422 `EMAIL_NOT_DELIVERABLE`
- **WHEN** the teacher submits the dialog, presses the row action, and presses "Send again"
- **THEN** the dialog stays open with the entered values and an alert banner above its buttons, the row action shows the alert in the student's row, and the resend shows the alert inside the notice with "Try again"
- **AND** the text in each is "A link cannot be sent to this email address. Check that the address is correct." and in `ru` «На этот адрес электронной почты нельзя отправить ссылку. Проверьте, что адрес указан верно.»
- **AND** the key `errors.EMAIL_NOT_DELIVERABLE` exists in `en.json` and `ru.json`

#### Scenario: web-teacher-students/R6-S25 The notice offers "Wrong address?"
- **GIVEN** the notice for "Anna Smith" is shown with her student id, after "Add student" and after a "Password reset link" press, in `en` and in a second run in `ru`
- **WHEN** the teacher presses Tab through the notice and presses "Wrong address?"
- **THEN** Tab reaches "Send again", then "Wrong address?", then "Close", and pressing it opens the dialog of R8-S1 for her and her current address, with no request sent
- **AND** the button is a native button and takes no key handler of its own
- **AND** it is removed with "Send again" in the final error of R6-S13, so there only "Close" remains, and it stays after a resend failure that is not final (R6-S11, R6-S12, R6-S15)

#### Scenario: web-teacher-students/R6-S26 The notice and the dialog do not run requests together
- **GIVEN** the notice for "Anna Smith" is shown, and in a second run its dialog (R8-S1) is open
- **WHEN** a request of the page runs (a resend or any row action, the guard is page-wide, R6-S9), and in the second run the dialog's save request runs
- **THEN** while the first runs "Wrong address?" is natively disabled with no loading state, and is enabled again when the request ends
- **AND** while the dialog's request runs "Send again" is natively disabled and keeps its label, and "Wrong address?" is not pressable because the dialog is modal
- **AND** no answer of the page can arrive while the dialog is open, so the opener is never removed by a late answer (R6-S16)
- **AND** after the first run ends focus is on the pressed control, unless the teacher moved focus to another control, which keeps it

#### Scenario: web-teacher-students/R6-S27 The notice with three buttons fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the notice shown with an email of 200 characters, idle and with "Wrong address?" natively disabled while a resend runs
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the three buttons wrap onto a second line when they do not fit, and no button touches another or the box edge
- **AND** no label is shortened or cut

#### Scenario: web-teacher-students/R6-S28 Try again waits for another request
- **GIVEN** Anna's notice shows a resend error with "Try again"
- **WHEN** the link request of Boris's row is held
- **THEN** "Try again" is natively disabled, has no busy state, and pressing it sends nothing
- **AND** when that request fails, "Try again" is enabled again
- **AND** during its own retry it stays `aria-disabled="true"`, not natively disabled, with focus on it (R6-S12)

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

### Requirement: R9 Add several students from a pasted list
`/teacher/students` SHALL have a quiet "Add several" button before "Add student", never disabled, opening a modal dialog "Add several students": a field for one student (name and email) per line, one time zone and required native language for all, "Cancel" and "Add students". Whitespace and `, ; < >` separate a line's parts. Nothing SHALL be sent before a language is chosen and there are 1 to 30 non-blank lines, each with one part with `@`, a name and an email not repeated.

#### Scenario: web-teacher-students/R9-S1 The header button
- **GIVEN** `/teacher/students` in `en` and in `ru`, in separate runs with the list loaded, loading, failed, with a row's link request held and with a request of the join-link panel held
- **WHEN** the teacher looks at the header
- **THEN** it has "Join link", then "Add several" («Добавить несколько») with a decorative `plus` icon and the quiet look, then "Add student", the only primary button
- **AND** "Add several" is enabled in every run, and pressing it opens the dialog without a request to the students endpoints

#### Scenario: web-teacher-students/R9-S2 The dialog's starting state
- **GIVEN** the browser's time zone is "Europe/Moscow" and the backend lists the languages "de", "en" and "ru"
- **WHEN** the teacher presses "Add several"
- **THEN** a modal dialog "Add several students" opens with, in order, the multi-line field "Students, one per line" with the hint "Name and email on each line, for example: Anna Smith, anna@example.com. You can paste from a spreadsheet." in its description, the time zone select showing "Europe/Moscow", the required native language select with nothing chosen and its hint, "Cancel" and the primary "Add students", which is enabled
- **AND** focus is on the field, Tab goes from it through the time zone search, the time zone select, the language select, "Cancel" and "Add students", and Enter in the field adds a new line and sends nothing

#### Scenario: web-teacher-students/R9-S3 Every separator form is read
- **GIVEN** the field holds the lines "Anna Smith, anna@example.com", "boris@example.com;Boris Ivanov", "Carol White <carol@example.com>", "Dina Roe", a tab and "dina@example.com" on one line, "eve@example.com Eve Black" and "Fred Fox<fred@example.com>", and a language is chosen
- **WHEN** the teacher presses "Add students"
- **THEN** the request's `students` are, in this order, "Anna Smith", "Boris Ivanov", "Carol White", "Dina Roe", "Eve Black" and "Fred Fox", each with its own email, and no name holds a separator or a bracket of its line's ends
- **AND** the same text with its lines ending in CR LF gives the same students

#### Scenario: web-teacher-students/R9-S4 The name is the rest of the line, cleaned
- **GIVEN** the field holds, as separate lines, a spreadsheet row "Anna", tab, "Smith", tab, "anna@example.com"; "Boris", a no-break space, two spaces, "Ivanov boris@example.com"; "Smith, Carol, carol@example.com"; "<dina@example.com>; Dina Roe;"; "Eve, eve@example.com, Berlin"; and `"Fox, Gina" <gina@example.com>`
- **WHEN** the teacher submits with a language chosen
- **THEN** the names sent are "Anna Smith", "Boris Ivanov", "Smith, Carol", "Dina Roe", "Eve, , Berlin" and "Fox, Gina"
- **AND** one surrounding pair of double quotes is not part of a name

#### Scenario: web-teacher-students/R9-S5 Blank lines are ignored and still numbered
- **GIVEN** the field holds an empty line, "Anna Smith, anna@example.com", a line of spaces and a tab, and "Boris Ivanov"
- **WHEN** the teacher submits, and then in a second run submits with the last line "Boris Ivanov, boris@example.com"
- **THEN** in the first run no request is sent and the one message names line 4
- **AND** in the second run the request has two students and none for the blank lines

#### Scenario: web-teacher-students/R9-S6 Address and name rules are left to the backend
- **GIVEN** the field holds "Anna anna@nowhere", "Boris @" and a line with a name of 300 characters and a valid email
- **WHEN** the teacher submits with a language chosen
- **THEN** no message is shown under the field and the request is sent with all three

#### Scenario: web-teacher-students/R9-S7 A line without an email, without a name or with two emails
- **GIVEN** the field holds "Anna Smith", "boris@example.com" and "Carol carol@example.com carl@example.com", in `en` and in `ru`
- **WHEN** the teacher presses "Add students" with a language chosen
- **THEN** under the field are, in order, "Line 1: no email address. “Anna Smith”", "Line 2: no name. “boris@example.com”" and "Line 3: more than one email address. “Carol carol@example.com carl@example.com”" (in `ru` «Строка 1: нет адреса электронной почты. «Anna Smith»», «Строка 2: нет имени. «boris@example.com»» and «Строка 3: больше одного адреса электронной почты. «…»» with the line)
- **AND** the field is marked invalid, has focus and has the messages in its description, no message has the role `alert`, no banner is shown and no request is sent

#### Scenario: web-teacher-students/R9-S8 The same email twice
- **GIVEN** the field holds "Anna anna@example.com", "Boris boris@example.com" and "Ann ANNA@Example.com"
- **WHEN** the teacher submits
- **THEN** the only message is "Line 3: the same email address as line 1. “Ann ANNA@Example.com”" («Строка 3: тот же адрес, что и в строке 1. «Ann ANNA@Example.com»»), with focus on the field and no request

#### Scenario: web-teacher-students/R9-S9 One message for one line
- **GIVEN** the field holds "," on line 1, "a@example.com b@example.com" on line 2, "Anna anna@example.com" on line 3 and "anna@example.com" on line 4
- **WHEN** the teacher submits
- **THEN** there is one message per failing line: line 1 "no email address", line 2 "more than one email address" and line 4 "no name"

#### Scenario: web-teacher-students/R9-S10 Thirty lines pass, thirty-one do not
- **GIVEN** a field with 30 valid lines and blank lines between them, and in a second run 31 valid lines
- **WHEN** the teacher submits with a language chosen
- **THEN** the first run sends one request with 30 students
- **AND** the second run sends none, shows "Add up to 30 students at once." («За один раз можно добавить не более 30 учеников.») under the field and focuses the field

#### Scenario: web-teacher-students/R9-S11 Only ten line messages are shown
- **GIVEN** 35 lines without an email address
- **WHEN** the teacher submits
- **THEN** under the field are "Add up to 30 students at once." first, then the messages of lines 1 to 10, then "More lines to fix: 25." («Ещё строк с ошибками: 25.»)
- **AND** with exactly 10 failing lines there is no "More lines to fix" text

#### Scenario: web-teacher-students/R9-S12 An empty field
- **GIVEN** the field is empty, in a second run holds only spaces and line breaks, and in a third run is empty with no language chosen
- **WHEN** the teacher presses "Add students"
- **THEN** "Fill this in." is shown under the field, the field has focus and no request is sent
- **AND** in the third run the `languages.required` message is also shown at the language select, and focus is on the field

#### Scenario: web-teacher-students/R9-S13 A missing language
- **GIVEN** valid lines and no language chosen, and in a second run one line without an email
- **WHEN** the teacher submits
- **THEN** the translated `languages.required` message is shown at the language select and no request is sent
- **AND** focus is on the select in the first run, and on the field, with both errors shown, in the second
- **AND** in a third run, while the language list is loading or after it failed, the select offers no language, so "Add students" shows `languages.required` and sends nothing to the students endpoints
- **AND** after the failure the message `languages.loadFailed` with "Try again" is in the dialog, and a successful retry offers the languages, with focus on the select and the typed lines kept

#### Scenario: web-teacher-students/R9-S14 Editing takes the messages away
- **GIVEN** the messages of R9-S7 and the language error are shown
- **WHEN** the teacher changes the text of the field, and then chooses a language
- **THEN** the field's messages and its invalid mark are gone after the first change and the language error after the second, with no request

#### Scenario: web-teacher-students/R9-S15 Cancel and Escape send nothing
- **GIVEN** the dialog with typed lines, in separate runs
- **WHEN** the teacher presses "Cancel", Escape, or the dialog's close button
- **THEN** the dialog closes, no request is sent and focus is on "Add several"
- **AND** opening it again shows an empty field, the browser's zone and no language

#### Scenario: web-teacher-students/R9-S16 The header and the form fit a phone screen
- **GIVEN** `/teacher/students` 360 CSS px wide, in `en` and in `ru`
- **WHEN** the dialog is opened from the header, a language is chosen and 12 lines without an email address, the first of 320 characters without a space, are submitted
- **THEN** the three header buttons wrap without touching or overlapping, and ten line messages and "More lines to fix: 2." are under the field
- **AND** neither the page nor the dialog has horizontal scroll, the messages wrap inside the dialog, and the field and both buttons can be reached by scrolling the dialog

#### Scenario: web-teacher-students/R9-S17 The texts exist in both languages
- **GIVEN** the translation resources
- **WHEN** the dialog, its messages and its result are shown in `en` and in `ru`
- **THEN** every string of R9 and R10 comes from keys that exist in `en.json` and `ru.json`, with the same set of keys in both, and the `ru` texts keep a non-breaking space after one-letter words

### Requirement: R10 Send the list and show what was added
A submit that passes R9 SHALL send one `POST /api/teacher/students/bulk`. A 200 answer SHALL replace the form with a result: both counts, how the added get their link, the lines not added with a reason, and retry or close. Failures SHALL keep the form and its values. The list SHALL load again after an answer that may have added students, the added first in paste order, badged "Just added". No link SHALL be kept or shown.

#### Scenario: web-teacher-students/R10-S1 One request with one zone and language
- **GIVEN** two valid lines, the time zone "Europe/Belgrade" and the native language "de" chosen
- **WHEN** the teacher presses "Add students"
- **THEN** exactly one `POST /api/teacher/students/bulk` carries `timeZone` "Europe/Belgrade", `nativeLanguage` "de" and `students` with the `name` and `email` of each line in order, and no other add request is sent

#### Scenario: web-teacher-students/R10-S2 Busy and not sent twice
- **GIVEN** the answer to the bulk request is held
- **WHEN** the teacher presses "Add students", then presses it again and presses Escape twice
- **THEN** the button reads "Adding…" (`students.create.submitting`) with `aria-busy="true"` and is disabled, the field, the time zone controls, the language select, "Cancel" and the close button are disabled, the dialog stays open and only one request was sent

#### Scenario: web-teacher-students/R10-S3 All added in mail mode
- **GIVEN** three lines, answered with three created entries that carry `mailedTo`
- **WHEN** the answer arrives
- **THEN** the form is replaced in the same dialog, whose title and accessible name is "3 added, 0 not added" (`ru` «Добавлено: 3, не добавлено: 0»), with focus on that heading
- **AND** the sentence "A link is on its way to each address that was added." («Ссылка отправляется на каждый добавленный адрес.») describes the heading, there is no table, and "Close" is the only button besides the head close button, and primary

#### Scenario: web-teacher-students/R10-S4 Response mode shows and keeps no link
- **GIVEN** two lines, answered with two created entries that each carry `setPasswordLink`
- **WHEN** the answer arrives
- **THEN** the sentence reads "Use “Send invite again” on a row to get the link." («Чтобы получить ссылку, нажмите «Отправить приглашение снова» в строке ученика.»)
- **AND** neither link is anywhere in the document, in `localStorage`, `sessionStorage` or the console, no link box and no link row is shown, also after "Close"

#### Scenario: web-teacher-students/R10-S5 Some lines were not added
- **GIVEN** the lines "Anna anna@example.com", an empty line, "Boris boris@example.com" and "Carol carol@example.com", sent and answered with the second student `failed` with `EMAIL_TAKEN` and the others created
- **WHEN** the answer arrives
- **THEN** the title is "2 added, 1 not added" and a table captioned "Not added" with the column headers "Line" and "Student" has one row: line 3, with "Boris", "boris@example.com" and "An account with this email already exists."
- **AND** the buttons are "Close" (secondary) and then "Add the failed lines again" (primary)

#### Scenario: web-teacher-students/R10-S6 Nothing was added
- **GIVEN** two lines, both answered `failed`
- **WHEN** the answer arrives
- **THEN** the title is "0 added, 2 not added", there is no mode sentence, both lines are in the table, and "Close" and "Add the failed lines again" are shown
- **AND** the list is loaded again, while the "Just added" students and an earlier removal message stay as they were
- **AND** in a second run, two entries are created with neither `setPasswordLink` nor `mailedTo`: the title is "2 added, 0 not added", with no mode sentence and no table

#### Scenario: web-teacher-students/R10-S7 Each code has its reason
- **GIVEN** failed entries with, in turn, `EMAIL_TAKEN`, `ALREADY_ENROLLED`, `STUDENT_EXISTS`, `EMAIL_NOT_DELIVERABLE`, `VALIDATION_FAILED` at `name`, at `email`, at both and with no usable `errors`, `RATE_LIMITED`, `STUDENT_LIMIT_REACHED`, `INTERNAL_ERROR` and an unknown code, in `en` and in `ru`
- **WHEN** the result is shown
- **THEN** the first four have the translated `errors.<code>` texts; the field cases read "The name is not valid." («Имя недопустимо.»), "The email address is not valid." («Адрес электронной почты недопустим.»), both sentences, and "Could not be added." («Не удалось добавить.»)
- **AND** `RATE_LIMITED` reads "The mail limit is reached. Try again in an hour." («Достигнут лимит писем. Попробуйте через час.») and the last three read "Could not be added."

#### Scenario: web-teacher-students/R10-S8 Add the failed lines again
- **GIVEN** a result with the lines 2 and 4 not added, sent with a chosen time zone and language
- **WHEN** the teacher presses "Add the failed lines again", and later "Add students"
- **THEN** the dialog is the form again, titled "Add several students", its field holding only the two failed lines in their order and original text, the time zone and language kept, with focus on the field and no request sent by the first press
- **AND** the second press sends only those two students, and a line that fails again is numbered by its line in the text now sent

#### Scenario: web-teacher-students/R10-S9 The added students are first in paste order
- **GIVEN** a list sorted by name, and the lines "Zoe zoe@example.com", "Mia mia@example.com" and "Bob bob@example.com", with Mia answered `failed`
- **WHEN** the answer arrives and the list loads again
- **THEN** the list is requested as soon as the answer arrives, and its first rows are Zoe's and then Bob's, each with the "Just added" badge, followed by the others in the backend's order without it
- **AND** the header count is the new one, no link row is shown, and after a page reload the list is in the backend's order without badges

#### Scenario: web-teacher-students/R10-S10 The latest add keeps the badge
- **GIVEN** a student added with "Add student" and badged
- **WHEN** a bulk add creates two others, then a bulk answer has 0 created, then "Add student" adds one more
- **THEN** after the first only the two are first and badged, after the second the same two still are, and after the third only the last one is
- **AND** in a second run, removing one of two bulk-added students leaves the other first and badged

#### Scenario: web-teacher-students/R10-S11 Earlier boxes stay and messages go
- **GIVEN** the link box of "Anna Smith" is shown, in a second run her notice, and a removal message or a refused-link alert is shown
- **WHEN** a bulk answer with at least one created entry arrives
- **THEN** the link box or notice is still after her row, and the removal message and the alert are gone

#### Scenario: web-teacher-students/R10-S12 The list fails to load after the answer
- **GIVEN** the bulk request is answered 200 and the list request after it fails
- **WHEN** the teacher presses "Close" and then the list's "Try again", which succeeds
- **THEN** the result was shown anyway, the earlier list stayed with the load-error alert, and after the retry the added students are first and badged

#### Scenario: web-teacher-students/R10-S13 A rejected time zone or language
- **GIVEN** the request is answered 400 `VALIDATION_FAILED` with `errors` at `timeZone`, in a second run at `nativeLanguage`, in a third at both
- **WHEN** the answer arrives
- **THEN** the dialog stays on the form with the translated message under each named field, the values stay, focus is on the topmost invalid field, no banner is shown and no list request is sent

#### Scenario: web-teacher-students/R10-S14 The backend says there are too many lines
- **GIVEN** the request is answered 400 `VALIDATION_FAILED` with `errors` `[{field: "students", code: "TOO_LONG"}]`
- **WHEN** the answer arrives
- **THEN** "Add up to 30 students at once." is under the field, the field has focus, its text stays and no list request is sent

#### Scenario: web-teacher-students/R10-S15 Another refusal is a banner
- **GIVEN** the request is answered, in separate runs, 400 `VALIDATION_FAILED` with `errors` at `students[1].name`, and 403 `CSRF_INVALID`
- **WHEN** the answer arrives
- **THEN** an alert banner in the form has the translated message of the code, the values stay, focus returns to "Add students" and no list request is sent

#### Scenario: web-teacher-students/R10-S16 A lost or broken answer reloads the list
- **GIVEN** the request fails, in separate runs, without reaching the backend, with 500 `INTERNAL_ERROR`, and with a 200 that is not JSON, has no `results`, has fewer entries than lines sent, or has an entry without a usable `index`, `status` or, when created, `id`, or with a repeated or out-of-range `index`
- **WHEN** the failure arrives
- **THEN** an alert banner in the form has the translated message of the failure (the generic error for the network failure and the broken 200), the values stay, focus returns to "Add students" and no result is shown
- **AND** the list is loaded again behind the dialog, with no new "Just added" badge

#### Scenario: web-teacher-students/R10-S17 The session has ended
- **GIVEN** the request is answered 401
- **WHEN** the answer arrives
- **THEN** the login page is shown with the translated "your session has ended" message, and after logging in again no dialog or result is shown

#### Scenario: web-teacher-students/R10-S18 Closing the result
- **GIVEN** a result is shown, in separate runs
- **WHEN** the teacher presses "Close", Escape or the head close button
- **THEN** the dialog closes, no request is sent by the press, focus is on "Add several" and never on `<body>`, and opening the dialog again shows an empty form

#### Scenario: web-teacher-students/R10-S19 A paste adds three students on the real stack
- **GIVEN** a teacher on the real stack in `response` mode
- **WHEN** the teacher pastes three lines in three separator forms with new emails, chooses a language and presses "Add students", then presses "Close"
- **THEN** the result says "3 added, 0 not added" with the "Send invite again" sentence
- **AND** the three students are the first rows in paste order, each with "Just added" and "Invite not used", and no link is shown

#### Scenario: web-teacher-students/R10-S20 The result fits a phone screen
- **GIVEN** a result with created and failed lines, a failed one with a long name and an email of more than 40 characters, 360 CSS px wide in `en` and `ru`
- **WHEN** the dialog is measured
- **THEN** there is no horizontal scroll, the name, email and reason wrap without being cut, and the buttons are stacked without touching each other or the table

### Requirement: R11 Search and pager on the Students page
`/teacher/students` SHALL have a labelled search field and, over 20 matches, a pager above and below the table, as web-admin-teachers R6, except the text "Nothing found." and h1 focus after a retry. The field and top pager precede the rows in Tab order. The count SHALL be the matching total. A just-added student off the shown page SHALL be first too. A search or page change ends every pin and badge and drops row alerts, late ones too, and the removal message. Focus stays on a named control.

#### Scenario: web-teacher-students/R11-S1 The search field is labelled
- **GIVEN** a teacher opens `/teacher/students`, in `en` and in `ru`
- **WHEN** the page is loaded
- **THEN** there is a landmark with role `search` holding a text field named "Search students by name or email" (in `ru` «Поиск учеников по имени или электронной почте»), with no placeholder and `maxLength` 200
- **AND** the label is visible above the field, the search icon is inside the field and decorative, and the list request carries `page=0`, `size=20` and no `q`

#### Scenario: web-teacher-students/R11-S2 Typing searches after a pause
- **GIVEN** the list is shown
- **WHEN** the teacher types "ann" faster than 300 ms apart and then pauses
- **THEN** exactly one request is sent to `GET /api/teacher/students`, with `q=ann`, `page=0` and `size=20`, once the pause passes 300 ms
- **AND** the URL is `?q=ann` and the browser history has no extra entry for it

#### Scenario: web-teacher-students/R11-S3 The search is kept in the URL
- **GIVEN** the teacher searched "ann", then reloaded `/teacher/students?q=ann`, and in another run returned to it with the browser's Back
- **WHEN** the page loads
- **THEN** the field holds "ann", the list request carries `q=ann` and the rows are those of that search

#### Scenario: web-teacher-students/R11-S4 The field stays in the loading, empty and error states
- **GIVEN** the list request is held, in a second run answered with no items and `total` 0, and in a third with a server error, in `en` and `ru`
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the search field is shown in all three states
- **AND** the empty state has count 0, no table and "No students yet. Use “Add student” above to add the first one." (in `ru` «Учеников пока нет. Добавьте первого с помощью кнопки «Добавить ученика» выше.»), and "Nothing found." is not shown

#### Scenario: web-teacher-students/R11-S5 A search with no match
- **GIVEN** the list is shown with a homework total in the header, and `q=zzz` is answered with no items and `total` 0, in `en` and `ru`
- **WHEN** the teacher types "zzz"
- **THEN** the list area shows "Nothing found." («Ничего не найдено.») and a secondary "Clear search" button («Сбросить поиск»), with no table, no pager and no "no students yet" message
- **AND** the heading's count is 0 and no homework total or count failure line is shown

#### Scenario: web-teacher-students/R11-S6 Clear search
- **GIVEN** the no-match state for `/teacher/students?q=zzz`
- **WHEN** the teacher presses "Clear search"
- **THEN** the field is empty and has focus, the URL is the bare path, and page 1 without a search is loaded
- **AND** the button is gone and the status region reads "N students found" for the whole list when the response arrives

#### Scenario: web-teacher-students/R11-S7 A search is announced once
- **GIVEN** the page is loaded and the list's status region is empty
- **WHEN** the teacher searches and the answer has 3 students, then searches with no result
- **THEN** the region reads "3 students found" and then "Nothing found" (in `ru` «Ничего не найдено»)
- **AND** for 1, 3 and 5 students it reads "1 student found", "3 students found" and "5 students found", in `ru` «Найден 1 ученик», «Найдено 3 ученика» and «Найдено 5 учеников»
- **AND** it stayed empty after the first load, a row action and "Try again", two equal results in a row are announced twice, a failed search leaves it empty, and it is not an ancestor of the visible count or the no-match text

#### Scenario: web-teacher-students/R11-S8 Old rows stay while a new search or page loads
- **GIVEN** the list is shown and the answer to a new search, and in a second run to a pager press, is held
- **WHEN** the request runs
- **THEN** the previous rows and count stay, the list area has `aria-busy="true"` and there is no spinner, loading text or dimming
- **AND** when the answer arrives rows and count are replaced and `aria-busy` is gone, and after a no-match state its text and "Clear search" stay while the next answer is held

#### Scenario: web-teacher-students/R11-S9 A failed search removes the stale rows
- **GIVEN** the list is shown and the next search request fails with a server error
- **WHEN** the teacher searches
- **THEN** the old rows and count are gone, "The students could not be loaded." with a secondary "Try again" is shown, the field keeps the typed text and "Add student" stays
- **AND** pressing "Try again" loads that search, and on success focus is on the h1 (not on the search field), unless the teacher moved focus to another control meanwhile, never on `<body>`

#### Scenario: web-teacher-students/R11-S10 The pager shows the page and is hidden for one page
- **GIVEN** the teacher has 45 students
- **WHEN** the teacher opens `/teacher/students`, and then searches for a text with 3 results
- **THEN** with 45 two pagers, above and below the table, read "Page 1 of 3", Previous is disabled, Next is enabled and the heading's count is 45
- **AND** with 3 results the count is 3, no pager is shown and no space is kept for it

#### Scenario: web-teacher-students/R11-S11 Next shows the next page
- **GIVEN** 45 students and page 1 shown
- **WHEN** the teacher presses Next in the top pager, and later the browser's Back
- **THEN** a request with `page=1` and `size=20` is sent, the URL is `?page=2`, the pager reads "Page 2 of 3" at once and the old rows stay with `aria-busy` until the answer
- **AND** Back shows page 1 with a URL without `page`

#### Scenario: web-teacher-students/R11-S12 A page past the end goes to the last page
- **GIVEN** 45 students and `page=8` answered with no items and `total` 45
- **WHEN** the teacher opens `/teacher/students?page=9`
- **THEN** "Loading…" is shown and neither "No students yet…" nor "Nothing found." is ever shown
- **AND** the URL is replaced with `?page=3`, `page=2` is requested and the last page is shown with no message

#### Scenario: web-teacher-students/R11-S13 A reload of the shown view is not marked busy
- **GIVEN** rows of a view are shown and the next list answer is held
- **WHEN** the request is, in separate runs, the reload after a row's link press, after an add, after a removal, or a "Try again" after a failed refresh
- **THEN** the rows and count stay and neither the list area nor anything around it has `aria-busy`

#### Scenario: web-teacher-students/R11-S14 Search and pager fit a phone
- **GIVEN** 45 students, at 360 CSS px wide in `en` and `ru`
- **WHEN** the page is loaded, and then a 200-character search has no result
- **THEN** the label sits above a full-width field and each pager is a full-width row with Previous at the start, the page text centred and Next at the end, each button at least as tall as the control height
- **AND** the page has no horizontal scroll, also in the no-match state

#### Scenario: web-teacher-students/R11-S15 Tab order with the field and the pagers
- **GIVEN** 45 students on page 2, with focus on "Add student" and no join panel or box above the list
- **WHEN** the teacher presses Tab through the page
- **THEN** the stops are the search field, the top pager's Previous and Next, the rows' controls and then the bottom pager's Previous and Next
- **AND** a disabled pager button is not a stop, and with one page there are no pager stops

#### Scenario: web-teacher-students/R11-S16 The search text is cleaned and may be Cyrillic
- **GIVEN** the teacher opens `/teacher/students?q=%20%20`, then `?q=` with 250 Cyrillic letters, then `?q=` with 199 Cyrillic letters and an emoji, and then types "Семен"
- **WHEN** each search is sent
- **THEN** the blank one sends no `q` and the URL loses it, and the long one is cut to 200 UTF-16 units with the URL replaced and no error, and the emoji one is cut to the 199 letters, never half of the emoji
- **AND** "Семен" is sent as typed (the backend matches it to "Семён", list-paging R1) and its rows are shown (the cut as web-admin-teachers R6-S5)

#### Scenario: web-teacher-students/R11-S17 Typing, Enter and the URL
- **GIVEN** the list is shown, with the search field in use
- **WHEN** the cases of web-admin-teachers R6-S3, S12, S26, S27 and S28 are run on this page
- **THEN** Enter searches at once and keeps focus in the field; a pager press, Back or the rail link during the typing pause cancels the pending search; the field follows the URL, and its own commit does not rewrite the typed text
- **AND** a search equal to the URL sends nothing and keeps the page, and no search moves focus to the h1

#### Scenario: web-teacher-students/R11-S18 Pager focus
- **GIVEN** 45 students and the pager used by keyboard
- **WHEN** the cases of web-admin-teachers R6-S16, S17, S25 and S30 are run on this page
- **THEN** a pressed or Back-disabled pager button passes focus to the other chevron, a mouse press that had no focus moves nothing, and a bottom press scrolls to the list top without animation
- **AND** when the pager that had focus goes, focus goes to the search field, never `<body>`, and each Back is announced once after its answer

#### Scenario: web-teacher-students/R11-S19 Page changes and the URL
- **GIVEN** 100 students
- **WHEN** the cases of web-admin-teachers R6-S18, S19, S20 and S21 are run on this page
- **THEN** a page change does not focus the h1 and is announced as "Page 2 of 5" («Страница 2 из 5»), a new search drops `page`, and an invalid `page` reads as page 1 with the URL replaced and no error
- **AND** a navigation to another path still focuses that page's h1

#### Scenario: web-teacher-students/R11-S20 Failed, empty-past-the-end and broken pages
- **GIVEN** the answers of web-admin-teachers R6-S23, S29 and S31
- **WHEN** those cases are run on this page
- **THEN** a failed pager press removes rows and count, shows "The students could not be loaded." with focus on "Try again", and a successful retry focuses the h1, not the search field
- **AND** a page past the end with `total` 0 is replaced by page 1 with "Nothing found." or "No students yet…"
- **AND** a page the total says exists that answers no rows is that same load error, never an empty state

#### Scenario: web-teacher-students/R11-S21 A new student who is not on the page is shown first
- **GIVEN** 45 students, `/teacher/students?page=2`, and the teacher adds "Zoe Young", answered with a link, who is not among the rows of the reload; the lookup `GET /api/teacher/students/{id}` is held
- **WHEN** the list answers, and then the lookup answers
- **THEN** while the lookup is held the page's rows are shown and the link box is above the list; after it her row is first with "Just added" and the box follows it
- **AND** exactly one lookup was sent, the URL, the search and the page are unchanged, and the count is the answer's `total`, 46, not 47

#### Scenario: web-teacher-students/R11-S22 A bulk add looks up only the missing students
- **GIVEN** a shown page of 20 rows, and a bulk add that creates three students, of whom the reload lists only the second
- **WHEN** the list and the lookups answer
- **THEN** two lookups are sent, for the first and the third, and the three are the first rows in paste order, each with "Just added", followed by the other rows of the page
- **AND** the page holds more than 20 rows and the count is the answer's `total`

#### Scenario: web-teacher-students/R11-S23 The lookups are repeated while the pin lasts
- **GIVEN** a looked-up pinned row is shown
- **WHEN** the teacher presses its "Password reset link" and the list reloads without the student, with the new lookup held
- **THEN** the row stays first meanwhile, with focus on the pressed button, and the new lookup's answer replaces its data
- **AND** a reload that lists the student sends no lookup for them

#### Scenario: web-teacher-students/R11-S24 A failed lookup only leaves out its own student
- **GIVEN** in one run a single add, its link box or notice shown, whose lookup fails with a server error, a 404 or a malformed body; in a second run a bulk add of two students missing from the page, one of whose lookups fails
- **WHEN** the list and the lookups answer
- **THEN** the list is shown without delay and with no alert, the failed student has no row, their box or notice stands above the list, and in the second run the other student is pinned
- **AND** when a repeated lookup fails and the pinned row that goes held the focus, focus is on "Add student", not on `<body>`
- **AND** in a run where a lookup answers 401 the session-ended flow follows (web-auth R6)

#### Scenario: web-teacher-students/R11-S25 A search or a page change ends the pin
- **GIVEN** a pinned student, shown, in a second run with the lookup still held, and in a third run a pinned student whom the new view lists too
- **WHEN** the teacher, in separate runs, searches, presses a pager button, goes Back or Forward to another view, or follows the rail's Students link from a search or a later page, and the held lookup then answers
- **THEN** the student is not pinned and has no "Just added" badge in the new view, also after returning to the earlier one; a student that view lists stands in its order
- **AND** the late answer changes nothing

#### Scenario: web-teacher-students/R11-S26 Removing the only row of the last page
- **GIVEN** 21 students, `/teacher/students?page=2` with one row, `DELETE` answering 204 and the reload answering no items with `total` 20
- **WHEN** the teacher confirms the removal
- **THEN** "Loading…" is shown, never "No students yet…", the URL is replaced with the bare path and page 1 is loaded
- **AND** the success message stays through the replace and focus is on "Add student"
- **AND** in a run with an added student pinned over that page, the replace keeps the pin
- **AND** in a run where the reload fails instead, "The students could not be loaded." and "Try again" are shown, with no "Loading…" and no "No students yet…"

#### Scenario: web-teacher-students/R11-S27 The count after a removal
- **GIVEN** the next list answer held, and in separate runs a search whose only match is removed, and a pinned student who is not among the page's results who is removed
- **WHEN** `DELETE` answers 204, and in further runs 404
- **THEN** before the reload answers the count is the last `total` minus 1 in the first run and the unchanged last `total` in the second, and then in both the reload's `total`
- **AND** in the first run with 204 the success message and "Nothing found." are shown with focus on "Add student"
- **AND** in a further first run where the reload fails instead, the alert and "Try again" are shown, with no "Loading…", no "Nothing found." and no "No students yet…"

#### Scenario: web-teacher-students/R11-S28 A search or page change drops messages, not the box
- **GIVEN** in separate runs a row's link alert, a 404 link alert above the list and a removal message, each with the link box of a listed student or their notice where the page can show both
- **WHEN** the teacher searches so that the student is not listed, and in further runs presses Next
- **THEN** the alert or removal message is gone, and the box or notice stands above the list
- **AND** when the student is listed again the box or notice is back after their row, and no dropped message returns

#### Scenario: web-teacher-students/R11-S29 A pinned row over a search without a match
- **GIVEN** `/teacher/students?q=zzz` showing "Nothing found."
- **WHEN** the teacher adds a student and the lookup answers
- **THEN** their row is shown with "Just added", "Nothing found." and "Clear search" are not shown, and the count stays 0
- **AND** when the teacher then removes that student, with the next list answer held, the count stays 0, "Nothing found." and "Clear search" are back and focus is on "Add student"

#### Scenario: web-teacher-students/R11-S30 A corrected address and a pinned or searched row
- **GIVEN** an added student pinned outside the page with their notice, and in a second run a student found by a search for their old address, with "Change email"
- **WHEN** the teacher saves a new address, answered `{mailedTo}`, and the list reloads
- **THEN** in the first run the pinned row shows the new address at once
- **AND** in the second run the reload no longer lists the student and the notice for the new address stands above the list, with focus on its "Wrong address?"

#### Scenario: web-teacher-students/R11-S31 Homework counts under a search
- **GIVEN** a count answer with `total` 5
- **WHEN** the teacher searches with results, and in a second run with none
- **THEN** each list request comes with a count request, the header shows "Homework waiting: 5" over the results, and no total or failure line with no rows

#### Scenario: web-teacher-students/R11-S32 Only the newest lookup of a still-pinned student counts
- **GIVEN** a looked-up pinned row without a password, with a repeated lookup held
- **WHEN** that lookup answers late, in separate runs after the student is removed, after a new address is saved (before the next lookup is sent, and after it has answered), after a newer reload's lookup has answered, and after a newer add
- **THEN** the late answer changes nothing: a removed or no longer pinned row does not come back, and the old address or older data does not return

#### Scenario: web-teacher-students/R11-S33 A row action that fails after the view changed is silent
- **GIVEN** a row's link press is held, and the teacher searches so that the new results do not list the student, in a second run so that they do, in further runs presses Next, and in further runs goes browser Back from page 2, with focus on `<body>` or on another row's control
- **WHEN** the request fails with a server error, and in further runs 404
- **THEN** no alert is shown, in a row or above the list, and the list loads again as after the same failure without a view change
- **AND** a focused control keeps focus, and focus on `<body>`, also once the new rows remove the focused row control, goes to the search field
- **AND** a later view that lists the student shows no alert and takes no focus, also after a success that answered late, which still shows its link box or notice, above the list while the row is not shown
- **AND** a failed "Send again" stays in its notice (R6), a failure in an open add or "Change email" dialog stays in that dialog, and a 401 goes to the session-ended flow (web-auth R6)
